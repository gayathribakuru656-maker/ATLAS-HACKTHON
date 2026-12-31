import type { EngineeringWork, GeoJSONGeometry } from '../types/atlas';

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Haversine distance in meters between two WGS84 coordinates */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/** Approximate distance from point P to segment AB in meters (local equirectangular projection) */
export function pointToSegmentMeters(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const meanLat = toRad((pLat + aLat + bLat) / 3);
  const mPerDegLat = 111132.92;
  const mPerDegLng = 111412.84 * Math.cos(meanLat);

  const px = (pLng - aLng) * mPerDegLng;
  const py = (pLat - aLat) * mPerDegLat;
  const bx = (bLng - aLng) * mPerDegLng;
  const by = (bLat - aLat) * mPerDegLat;

  const lenSq = bx * bx + by * by;
  if (lenSq === 0) return Math.hypot(px, py);
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
  return Math.hypot(px - t * bx, py - t * by);
}

/** Shortest distance in km from a point to a road/line or point GeoJSON geometry */
export function distanceToGeometryKm(
  lat: number,
  lng: number,
  geom: GeoJSONGeometry
): number {
  if (geom.type === 'Point') {
    const [gLng, gLat] = geom.coordinates as [number, number];
    return haversineMeters(lat, lng, gLat, gLng) / 1000;
  }
  const lineArrays: Array<Array<[number, number]>> = [];
  if (geom.type === 'LineString') {
    lineArrays.push(geom.coordinates);
  } else if (geom.type === 'MultiLineString') {
    lineArrays.push(...geom.coordinates);
  } else if (geom.type === 'Polygon') {
    lineArrays.push(...geom.coordinates);
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) lineArrays.push(...poly);
  }

  let minMeters = Infinity;
  for (const ring of lineArrays) {
    if (!Array.isArray(ring) || ring.length === 0) continue;
    if (ring.length === 1) {
      const [rLng, rLat] = ring[0];
      minMeters = Math.min(minMeters, haversineMeters(lat, lng, rLat, rLng));
    } else {
      for (let i = 0; i < ring.length - 1; i++) {
        const [aLng, aLat] = ring[i];
        const [bLng, bLat] = ring[i + 1];
        minMeters = Math.min(minMeters, pointToSegmentMeters(lat, lng, aLat, aLng, bLat, bLng));
      }
    }
  }
  return minMeters === Infinity ? Infinity : minMeters / 1000;
}

export interface GapMetrics {
  nearestRoadKm: number | null;
  nearestRoadName: string | null;
  nearestPhcKm: number | null;
  nearestPhcName: string | null;
  isWithin5kmRoad: boolean;
  isWithin5kmPhc: boolean;
}

export function computeDoliGapMetrics(
  target: EngineeringWork,
  allWorks: EngineeringWork[]
): GapMetrics {
  const [lat, lng] = target.centroid;
  const roads = allWorks.filter((w) => w.id !== target.id && w.layerType === 'road');
  const phcs = allWorks.filter((w) => w.id !== target.id && w.layerType === 'phc');

  let nearestRoadKm: number | null = null;
  let nearestRoadName: string | null = null;
  for (const r of roads) {
    const d = distanceToGeometryKm(lat, lng, r.geometry);
    if (Number.isFinite(d) && (nearestRoadKm === null || d < nearestRoadKm)) {
      nearestRoadKm = d;
      nearestRoadName = r.name;
    }
  }

  let nearestPhcKm: number | null = null;
  let nearestPhcName: string | null = null;
  for (const p of phcs) {
    const d = distanceToGeometryKm(lat, lng, p.geometry);
    if (Number.isFinite(d) && (nearestPhcKm === null || d < nearestPhcKm)) {
      nearestPhcKm = d;
      nearestPhcName = p.name;
    }
  }

  return {
    nearestRoadKm,
    nearestRoadName,
    nearestPhcKm,
    nearestPhcName,
    isWithin5kmRoad: nearestRoadKm !== null && nearestRoadKm <= 5,
    isWithin5kmPhc: nearestPhcKm !== null && nearestPhcKm <= 5,
  };
}

/** Extract all [lng, lat] pairs from a GeoJSON geometry */
export function extractCoords(geom: GeoJSONGeometry): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (
      node.length >= 2 &&
      typeof node[0] === 'number' &&
      typeof node[1] === 'number'
    ) {
      out.push([node[0], node[1]]);
    } else {
      for (const child of node) walk(child);
    }
  };
  walk(geom.coordinates);
  return out;
}

/** Compute centroid [lat, lng] from a GeoJSON geometry */
export function computeCentroid(geom: GeoJSONGeometry): [number, number] {
  const pts = extractCoords(geom);
  if (pts.length === 0) return [18.0833, 82.6667];
  let sumLat = 0;
  let sumLng = 0;
  for (const [lng, lat] of pts) {
    sumLat += lat;
    sumLng += lng;
  }
  return [sumLat / pts.length, sumLng / pts.length];
}

/** Compute length of LineString in km */
export function computeLineLengthKm(geom: GeoJSONGeometry): number | undefined {
  if (geom.type !== 'LineString' && geom.type !== 'MultiLineString') return undefined;
  const lines: Array<Array<[number, number]>> =
    geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
  let totalM = 0;
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const [lng1, lat1] = line[i];
      const [lng2, lat2] = line[i + 1];
      totalM += haversineMeters(lat1, lng1, lat2, lng2);
    }
  }
  return totalM > 0 ? Number((totalM / 1000).toFixed(2)) : undefined;
}

/** Delay days relative to target completion date (0 if Completed or on track) */
export function computeDelayDays(work: Pick<EngineeringWork, 'targetDate' | 'status'>): number {
  if (work.status === 'Completed' || !work.targetDate) return 0;
  const target = new Date(work.targetDate + 'T23:59:59+05:30').getTime();
  if (Number.isNaN(target)) return 0;
  const now = Date.now();
  if (now <= target) return 0;
  return Math.floor((now - target) / (1000 * 60 * 60 * 24));
}

export function formatIstTimestamp(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date) + ' IST';
  } catch {
    return date.toISOString();
  }
}

/** Lightweight deterministic FNV-1a 32-bit integrity hash for photo watermark verification */
export function computeIntegrityHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return ('00000000' + (hash >>> 0).toString(16)).slice(-8).toUpperCase();
}

export function formatLakhs(val: number): string {
  if (!Number.isFinite(val)) return '₹0.00 L';
  return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
}

export function formatCroresOrLakhs(lakhs: number): string {
  if (!Number.isFinite(lakhs)) return '₹0 L';
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
  }
  return `₹${lakhs.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} L`;
}

export function safePct(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  return Math.max(0, Math.min(100, Number(((num / den) * 100).toFixed(1))));
}
