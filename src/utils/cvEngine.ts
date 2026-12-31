import type {
  AIVerificationReport,
  GeotaggedPhoto,
  MaterialBreakdown,
} from '../types/atlas';
import { formatIstTimestamp, haversineMeters } from './geo';

const PROC_W = 320;
const PROC_H = 240;
const GRID_COLS = 16;
const GRID_ROWS = 12;

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load captured photo for CV analysis.'));
    img.src = dataUrl;
  });
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function computeGrayAndEdges(data: Uint8ClampedArray, w: number, h: number) {
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    gray[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  }

  // Sobel edge magnitudes
  const edges = new Float32Array(w * h);
  let strongEdgeCount = 0;
  // Ignore bottom 16% watermark banner in edge & material calculations
  const activeH = Math.floor(h * 0.84);
  for (let y = 1; y < activeH - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        -gray[idx - w - 1] +
        gray[idx - w + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + w - 1] +
        gray[idx + w + 1];
      const gy =
        -gray[idx - w - 1] -
        2 * gray[idx - w] -
        gray[idx - w + 1] +
        gray[idx + w - 1] +
        2 * gray[idx + w] +
        gray[idx + w + 1];
      const mag = Math.hypot(gx, gy);
      edges[idx] = mag;
      if (mag > 95) strongEdgeCount++;
    }
  }
  const totalPixels = Math.max(1, (activeH - 2) * (w - 2));
  const edgeDensity = (strongEdgeCount / totalPixels) * 100;
  return { gray, edges, edgeDensity, activeH };
}

function classifyMaterials(data: Uint8ClampedArray, w: number, h: number): MaterialBreakdown {
  // Focus on lower-center engineering work ROI (35% to 83% height, skipping watermark banner)
  const yStart = Math.floor(h * 0.35);
  const yEnd = Math.floor(h * 0.83);
  const xStart = Math.floor(w * 0.08);
  const xEnd = Math.floor(w * 0.92);

  let laterite = 0;
  let wbm = 0;
  let concrete = 0;
  let bituminous = 0;
  let vegetation = 0;
  let total = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const o = (y * w + x) * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const [hue, sat, val] = rgbToHsv(r, g, b);
      total++;

      if (hue >= 68 && hue <= 165 && sat > 0.18 && val > 0.15) {
        vegetation++;
      } else if (val < 0.28 && sat < 0.28) {
        bituminous++; // dark asphalt / BT tar
      } else if ((hue <= 42 || hue >= 340) && sat > 0.22 && val > 0.22 && val < 0.82) {
        laterite++; // reddish/ochre laterite earthwork
      } else if (sat < 0.16 && val >= 0.48) {
        concrete++; // pale/neutral grey concrete / CC
      } else {
        wbm++; // neutral tan/grey gravel / WBM / GSB
      }
    }
  }

  const pct = (n: number) => (total > 0 ? Number(((n / total) * 100).toFixed(1)) : 0);
  return {
    lateriteEarthPct: pct(laterite),
    granularWbmPct: pct(wbm),
    concreteCcPct: pct(concrete),
    bituminousBtPct: pct(bituminous),
    vegetationPct: pct(vegetation),
  };
}

function dominantMaterial(m: MaterialBreakdown): { key: string; en: string; te: string } {
  const entries = [
    { key: 'laterite', val: m.lateriteEarthPct, en: 'Laterite / Earthwork', te: 'లాటరైట్ / మట్టి పని' },
    { key: 'wbm', val: m.granularWbmPct, en: 'Granular / WBM-GSB', te: 'గ్రాన్యులర్ / WBM-GSB' },
    { key: 'concrete', val: m.concreteCcPct, en: 'Concrete / CC Pavement', te: 'కాంక్రీట్ / CC రోడ్డు' },
    { key: 'bituminous', val: m.bituminousBtPct, en: 'Bituminous / BT Surface', te: 'బిటుమినస్ / BT రోడ్డు' },
    { key: 'vegetation', val: m.vegetationPct, en: 'Vegetation / Natural Cover', te: 'పచ్చదనం / సహజ భూమి' },
  ];
  entries.sort((a, b) => b.val - a.val);
  return entries[0];
}

export async function analyzePhotoPair(
  prevPhoto: GeotaggedPhoto,
  currPhoto: GeotaggedPhoto,
  workCentroid: [number, number]
): Promise<AIVerificationReport> {
  const [imgPrev, imgCurr] = await Promise.all([
    loadImage(prevPhoto.dataUrl),
    loadImage(currPhoto.dataUrl),
  ]);

  const c1 = document.createElement('canvas');
  c1.width = PROC_W;
  c1.height = PROC_H;
  const ctx1 = c1.getContext('2d', { willReadFrequently: true });

  const c2 = document.createElement('canvas');
  c2.width = PROC_W;
  c2.height = PROC_H;
  const ctx2 = c2.getContext('2d', { willReadFrequently: true });

  if (!ctx1 || !ctx2) {
    throw new Error('HTML5 Canvas 2D context unavailable.');
  }

  ctx1.drawImage(imgPrev, 0, 0, PROC_W, PROC_H);
  ctx2.drawImage(imgCurr, 0, 0, PROC_W, PROC_H);

  const d1 = ctx1.getImageData(0, 0, PROC_W, PROC_H).data;
  const d2 = ctx2.getImageData(0, 0, PROC_W, PROC_H).data;

  const prevFeat = computeGrayAndEdges(d1, PROC_W, PROC_H);
  const currFeat = computeGrayAndEdges(d2, PROC_W, PROC_H);
  const activeH = Math.min(prevFeat.activeH, currFeat.activeH);

  // Pixel & edge differences across ROI (excluding bottom watermark banner)
  let sumLumDiff = 0;
  let sumEdgeDiff = 0;
  let sumRgbDiff = 0;
  let count = 0;

  for (let y = 0; y < activeH; y++) {
    for (let x = 0; x < PROC_W; x++) {
      const idx = y * PROC_W + x;
      const o = idx * 4;
      sumLumDiff += Math.abs(currFeat.gray[idx] - prevFeat.gray[idx]) / 255;
      sumEdgeDiff += Math.abs(currFeat.edges[idx] - prevFeat.edges[idx]) / 512;
      sumRgbDiff +=
        (Math.abs(d2[o] - d1[o]) +
          Math.abs(d2[o + 1] - d1[o + 1]) +
          Math.abs(d2[o + 2] - d1[o + 2])) /
        (255 * 3);
      count++;
    }
  }

  const pixelDiffScore = Math.min(100, Number(((sumLumDiff / Math.max(1, count)) * 100 * 1.35).toFixed(1)));
  const edgeDensityDelta = Math.min(
    100,
    Number(
      (
        Math.abs(currFeat.edgeDensity - prevFeat.edgeDensity) * 2.2 +
        (sumEdgeDiff / Math.max(1, count)) * 100 * 1.5
      ).toFixed(1)
    )
  );

  const prevMaterials = classifyMaterials(d1, PROC_W, PROC_H);
  const currMaterials = classifyMaterials(d2, PROC_W, PROC_H);

  // L1 distance across material composition classes
  const matShiftL1 =
    Math.abs(currMaterials.lateriteEarthPct - prevMaterials.lateriteEarthPct) +
    Math.abs(currMaterials.granularWbmPct - prevMaterials.granularWbmPct) +
    Math.abs(currMaterials.concreteCcPct - prevMaterials.concreteCcPct) +
    Math.abs(currMaterials.bituminousBtPct - prevMaterials.bituminousBtPct) +
    Math.abs(currMaterials.vegetationPct - prevMaterials.vegetationPct);

  const colorMaterialShiftScore = Math.min(
    100,
    Number((matShiftL1 * 0.5 + (sumRgbDiff / Math.max(1, count)) * 100 * 0.9).toFixed(1))
  );

  // Weighted Visible Structural Change Score
  const structuralChangeScore = Math.min(
    100,
    Number(
      (pixelDiffScore * 0.35 + edgeDensityDelta * 0.35 + colorMaterialShiftScore * 0.3).toFixed(1)
    )
  );

  // Build heatmap overlay canvas
  const hmCanvas = document.createElement('canvas');
  hmCanvas.width = PROC_W;
  hmCanvas.height = PROC_H;
  const hmCtx = hmCanvas.getContext('2d');
  let hotCellsCount = 0;

  if (hmCtx) {
    const cellW = PROC_W / GRID_COLS;
    const cellH = activeH / GRID_ROWS;

    for (let gy = 0; gy < GRID_ROWS; gy++) {
      for (let gx = 0; gx < GRID_COLS; gx++) {
        let cellDiff = 0;
        let cellPixels = 0;
        const x0 = Math.floor(gx * cellW);
        const x1 = Math.floor((gx + 1) * cellW);
        const y0 = Math.floor(gy * cellH);
        const y1 = Math.floor((gy + 1) * cellH);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = y * PROC_W + x;
            const lumD = Math.abs(currFeat.gray[idx] - prevFeat.gray[idx]) / 255;
            const edgeD = Math.abs(currFeat.edges[idx] - prevFeat.edges[idx]) / 512;
            cellDiff += lumD * 0.55 + edgeD * 0.45;
            cellPixels++;
          }
        }
        const score = cellDiff / Math.max(1, cellPixels);
        if (score > 0.08) hotCellsCount++;

        // Color ramp: emerald (low) -> amber (moderate) -> red/crimson (high structural change)
        let color = 'rgba(16, 185, 129, 0.08)';
        if (score > 0.28) {
          color = `rgba(220, 38, 38, ${Math.min(0.75, 0.38 + score * 0.8).toFixed(2)})`;
        } else if (score > 0.14) {
          color = `rgba(245, 158, 11, ${Math.min(0.65, 0.25 + score * 0.9).toFixed(2)})`;
        } else if (score > 0.06) {
          color = `rgba(52, 211, 153, ${Math.min(0.45, 0.16 + score * 0.8).toFixed(2)})`;
        }
        hmCtx.fillStyle = color;
        hmCtx.fillRect(x0, y0, x1 - x0, y1 - y0);
        hmCtx.strokeStyle = 'rgba(255,255,255,0.18)';
        hmCtx.lineWidth = 0.75;
        hmCtx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }

  // Detected material / stage transition narrative
  const domPrev = dominantMaterial(prevMaterials);
  const domCurr = dominantMaterial(currMaterials);
  const isAnomalyStalled = structuralChangeScore < 3;

  let detectedTransitionEn = '';
  let detectedTransitionTe = '';

  if (isAnomalyStalled) {
    detectedTransitionEn = 'Minimal / No Visible Structural Change — Possible Stalled Work or Duplicate Frame';
    detectedTransitionTe = 'కనిపించే నిర్మాణ మార్పు లేదు — పని ఆగిపోయి ఉండవచ్చు లేదా ఒకే ఫ్రేమ్ కావచ్చు';
  } else if (domPrev.key !== domCurr.key) {
    detectedTransitionEn = `Stage Transition Detected: ${domPrev.en} → ${domCurr.en}`;
    detectedTransitionTe = `దశ మార్పు గుర్తించబడింది: ${domPrev.te} → ${domCurr.te}`;
  } else if (currMaterials.bituminousBtPct - prevMaterials.bituminousBtPct >= 8) {
    detectedTransitionEn = 'Surface Darkening Shift: Progression toward Bituminous (BT) Layer';
    detectedTransitionTe = 'ఉపరితల నలుపు మార్పు: బిటుమినస్ (BT) లేయర్ వైపు పురోగతి';
  } else if (currMaterials.concreteCcPct - prevMaterials.concreteCcPct >= 8) {
    detectedTransitionEn = 'Surface Brightening Shift: Progression toward Concrete (CC) Curing / Laying';
    detectedTransitionTe = 'ఉపరితల మార్పు: కాంక్రీట్ (CC) పని వైపు పురోగతి';
  } else {
    detectedTransitionEn = `Structural Texture Shift within ${domCurr.en} Stage (${structuralChangeScore}% delta)`;
    detectedTransitionTe = `${domCurr.te} దశలోనే నిర్మాణ ఆకృతి మార్పు (${structuralChangeScore}% మార్పు)`;
  }

  // GPS Proximity verification (≤ 15m)
  const validPrevGps = Number.isFinite(prevPhoto.latitude) && Number.isFinite(prevPhoto.longitude) && prevPhoto.latitude !== 0;
  const validCurrGps = Number.isFinite(currPhoto.latitude) && Number.isFinite(currPhoto.longitude) && currPhoto.latitude !== 0;
  const gpsDistanceBetweenPhotosM =
    validPrevGps && validCurrGps
      ? Number(haversineMeters(prevPhoto.latitude, prevPhoto.longitude, currPhoto.latitude, currPhoto.longitude).toFixed(1))
      : null;

  const validWorkGps = Number.isFinite(workCentroid[0]) && Number.isFinite(workCentroid[1]);
  const gpsDistanceFromWorkM =
    validCurrGps && validWorkGps
      ? Number(haversineMeters(currPhoto.latitude, currPhoto.longitude, workCentroid[0], workCentroid[1]).toFixed(1))
      : null;

  const gpsProximityVerified =
    gpsDistanceBetweenPhotosM !== null
      ? gpsDistanceBetweenPhotosM <= 15
      : gpsDistanceFromWorkM !== null && gpsDistanceFromWorkM <= 15;

  const now = new Date();
  return {
    analyzedAtIso: now.toISOString(),
    analyzedAtIst: formatIstTimestamp(now),
    structuralChangeScore,
    edgeDensityDelta,
    colorMaterialShiftScore,
    pixelDiffScore,
    detectedTransitionEn,
    detectedTransitionTe,
    prevMaterial: domPrev.en,
    currMaterial: domCurr.en,
    prevMaterials,
    currMaterials,
    gpsDistanceBetweenPhotosM,
    gpsDistanceFromWorkM,
    gpsProximityVerified,
    isAnomalyStalled,
    heatmapDataUrl: hmCanvas.toDataURL('image/png'),
    gridRows: GRID_ROWS,
    gridCols: GRID_COLS,
    hotCellsCount,
  };
}
