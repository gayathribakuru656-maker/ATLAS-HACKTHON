import { SCHEMA_FIELDS } from '../constants/district';
import type { EngineeringWork } from '../types/atlas';
import { computeDelayDays, safePct } from './geo';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function downloadBlankCsvTemplate() {
  const headers = SCHEMA_FIELDS.map((f) => f.csvHeader);
  const csv = headers.join(',') + '\n';
  triggerDownload(csv, 'ASR_ATLAS_Schema_Template_Empty.csv', 'text/csv;charset=utf-8;');
}

export function downloadBlankGeoJsonTemplate() {
  const fc = {
    type: 'FeatureCollection',
    name: 'ASR_ATLAS_Schema_Template_Empty',
    metadata: {
      district: 'Alluri Sitharama Raju (ASR)',
      state: 'Andhra Pradesh',
      schemaFields: SCHEMA_FIELDS.map((f) => f.csvHeader),
      note: 'Blank template with zero dummy works. Populate with authentic district engineering features.',
    },
    features: [],
  };
  triggerDownload(JSON.stringify(fc, null, 2), 'ASR_ATLAS_Schema_Template_Empty.geojson', 'application/geo+json');
}

function buildWorkProperties(w: EngineeringWork) {
  const financialPct = safePct(w.expenditureLakhs, w.sanctionedCostLakhs);
  return {
    work_id: w.id,
    work_name: w.name,
    mandal: w.mandal,
    department: w.department,
    status: w.status,
    layer_type: w.layerType,
    latitude: Number(w.centroid[0].toFixed(6)),
    longitude: Number(w.centroid[1].toFixed(6)),
    sanctioned_cost_lakhs: w.sanctionedCostLakhs,
    expenditure_lakhs: w.expenditureLakhs,
    financial_pct: financialPct,
    physical_pct: w.physicalPct,
    earthwork_pct: w.stages.earthwork,
    wbm_gsb_pct: w.stages.wbmGsb,
    bt_cc_pct: w.stages.btCc,
    finishing_pct: w.stages.finishing,
    contractor_name: w.contractorName,
    contractor_license: w.contractorLicense,
    contractor_contact: w.contractorContact,
    dee_name: w.deeName,
    ae_name: w.aeName,
    agreement_date: w.agreementDate,
    target_date: w.targetDate,
    delay_days: computeDelayDays(w),
    bottlenecks: w.bottlenecks.join('; '),
    length_km: w.lengthKm ?? '',
    population: w.population ?? '',
    remarks: w.remarks ?? '',
    prev_photo_captured_ist: w.previousPhoto?.capturedAtIst ?? '',
    prev_photo_lat: w.previousPhoto?.latitude ?? '',
    prev_photo_lng: w.previousPhoto?.longitude ?? '',
    prev_photo_accuracy_m: w.previousPhoto?.accuracyMeters ?? '',
    prev_photo_engineer: w.previousPhoto?.engineerName ?? '',
    prev_photo_hash: w.previousPhoto?.integrityHash ?? '',
    curr_photo_captured_ist: w.currentPhoto?.capturedAtIst ?? '',
    curr_photo_lat: w.currentPhoto?.latitude ?? '',
    curr_photo_lng: w.currentPhoto?.longitude ?? '',
    curr_photo_accuracy_m: w.currentPhoto?.accuracyMeters ?? '',
    curr_photo_engineer: w.currentPhoto?.engineerName ?? '',
    curr_photo_hash: w.currentPhoto?.integrityHash ?? '',
    ai_structural_change_pct: w.aiReport?.structuralChangeScore ?? '',
    ai_edge_delta_pct: w.aiReport?.edgeDensityDelta ?? '',
    ai_material_shift_pct: w.aiReport?.colorMaterialShiftScore ?? '',
    ai_detected_transition: w.aiReport?.detectedTransitionEn ?? '',
    ai_gps_proximity_verified: w.aiReport ? (w.aiReport.gpsProximityVerified ? 'YES' : 'NO') : '',
    ai_gps_photo_delta_m: w.aiReport?.gpsDistanceBetweenPhotosM ?? '',
    ai_anomaly_stalled: w.aiReport ? (w.aiReport.isAnomalyStalled ? 'FLAGGED' : 'OK') : '',
    ai_analyzed_ist: w.aiReport?.analyzedAtIst ?? '',
  };
}

export function exportWorksToGeoJson(works: EngineeringWork[]) {
  const fc = {
    type: 'FeatureCollection',
    name: 'ASR_ATLAS_Updated_Engineering_Works',
    exportedAt: new Date().toISOString(),
    district: 'Alluri Sitharama Raju (ASR), Andhra Pradesh',
    totalWorks: works.length,
    features: works.map((w) => ({
      type: 'Feature',
      id: w.id,
      properties: buildWorkProperties(w),
      geometry: w.geometry,
    })),
  };
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(JSON.stringify(fc, null, 2), `ASR_ATLAS_Updated_${stamp}.geojson`, 'application/geo+json');
}

export function exportWorksToCsv(works: EngineeringWork[]) {
  if (works.length === 0) {
    downloadBlankCsvTemplate();
    return;
  }
  const rows = works.map(buildWorkProperties);
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => headers.map((h) => escapeCsv((r as Record<string, unknown>)[h])).join(',')),
  ];
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload('\uFEFF' + lines.join('\r\n'), `ASR_ATLAS_Updated_${stamp}.csv`, 'text/csv;charset=utf-8;');
}

function coordsToKmlString(coords: Array<[number, number]>): string {
  return coords.map(([lng, lat]) => `${lng},${lat},0`).join(' ');
}

function geometryToKml(w: EngineeringWork): string {
  const g = w.geometry;
  if (g.type === 'Point') {
    const [lng, lat] = g.coordinates as [number, number];
    return `<Point><coordinates>${lng},${lat},0</coordinates></Point>`;
  }
  if (g.type === 'LineString') {
    return `<LineString><tessellate>1</tessellate><coordinates>${coordsToKmlString(g.coordinates)}</coordinates></LineString>`;
  }
  if (g.type === 'MultiLineString') {
    const inner = (g.coordinates as Array<Array<[number, number]>>)
      .map((line) => `<LineString><tessellate>1</tessellate><coordinates>${coordsToKmlString(line)}</coordinates></LineString>`)
      .join('');
    return `<MultiGeometry>${inner}</MultiGeometry>`;
  }
  if (g.type === 'Polygon') {
    const rings = g.coordinates as Array<Array<[number, number]>>;
    const outer = rings[0] ?? [];
    return `<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${coordsToKmlString(outer)}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
  }
  if (g.type === 'MultiPolygon') {
    const polys = g.coordinates as Array<Array<Array<[number, number]>>>;
    const inner = polys
      .map((rings) => {
        const outer = rings[0] ?? [];
        return `<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${coordsToKmlString(outer)}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
      })
      .join('');
    return `<MultiGeometry>${inner}</MultiGeometry>`;
  }
  return `<Point><coordinates>${w.centroid[1]},${w.centroid[0]},0</coordinates></Point>`;
}

export function exportWorksToKml(works: EngineeringWork[]) {
  const placemarks = works
    .map((w) => {
      const props = buildWorkProperties(w);
      const extendedData = Object.entries(props)
        .map(([k, v]) => `<Data name="${escapeXml(k)}"><value>${escapeXml(v)}</value></Data>`)
        .join('');
      return `
    <Placemark id="${escapeXml(w.id)}">
      <name>${escapeXml(`${w.id} — ${w.name}`)}</name>
      <description><![CDATA[<b>Mandal:</b> ${escapeXml(w.mandal)} | <b>Dept:</b> ${escapeXml(w.department)} | <b>Status:</b> ${escapeXml(w.status)} | <b>Physical:</b> ${w.physicalPct}% | <b>Financial:</b> ${props.financial_pct}%${w.aiReport ? ` | <b>AI Change:</b> ${w.aiReport.structuralChangeScore}%` : ''}]]></description>
      <ExtendedData>${extendedData}</ExtendedData>
      ${geometryToKml(w)}
    </Placemark>`;
    })
    .join('\n');

  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>ASR ATLAS — Alluri Sitharama Raju District Engineering Works</name>
    <description>Updated GIS Export with Weekly Geotagged Photo Metadata and AI Verification Scores</description>
    ${placemarks}
  </Document>
</kml>`;
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(kml, `ASR_ATLAS_Updated_${stamp}.kml`, 'application/vnd.google-earth.kml+xml');
}
