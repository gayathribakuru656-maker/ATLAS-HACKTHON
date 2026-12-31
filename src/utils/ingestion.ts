import JSZip from 'jszip';
import {
  ASR_DEPARTMENTS,
  ASR_MANDALS,
  BOTTLENECK_TAGS,
  MANDAL_MAP,
  SCHEMA_FIELDS,
  WORK_STATUSES,
} from '../constants/district';
import type {
  BottleneckTag,
  DepartmentId,
  EngineeringWork,
  GeoJSONGeometry,
  LayerType,
  MandalId,
  ParsedDatasetFile,
  RawParsedRecord,
  SchemaFieldKey,
  SchemaMapping,
  WorkStatus,
} from '../types/atlas';
import { computeCentroid, computeLineLengthKm } from './geo';

/** Robust RFC-4180 CSV parser supporting quoted commas and multiline cells */
function parseCsvText(text: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const clean = text.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) matrix.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) matrix.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) matrix.push(row);

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h, idx) => h || `column_${idx + 1}`);
  const rows = matrix.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });
  return { headers, rows };
}

function parseKmlCoords(coordText: string): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const tokens = coordText.trim().split(/\s+/);
  for (const tok of tokens) {
    const parts = tok.split(',').map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      pts.push([parts[0], parts[1]]); // [lng, lat]
    }
  }
  return pts;
}

function extractKmlGeometry(pm: Element): GeoJSONGeometry | null {
  const point = pm.getElementsByTagName('Point')[0];
  if (point) {
    const c = point.getElementsByTagName('coordinates')[0]?.textContent;
    if (c) {
      const pts = parseKmlCoords(c);
      if (pts.length > 0) return { type: 'Point', coordinates: pts[0] };
    }
  }

  const lineStrings = Array.from(pm.getElementsByTagName('LineString'));
  if (lineStrings.length === 1) {
    const c = lineStrings[0].getElementsByTagName('coordinates')[0]?.textContent;
    if (c) {
      const pts = parseKmlCoords(c);
      if (pts.length >= 2) return { type: 'LineString', coordinates: pts };
    }
  } else if (lineStrings.length > 1) {
    const lines = lineStrings
      .map((ls) => {
        const c = ls.getElementsByTagName('coordinates')[0]?.textContent ?? '';
        return parseKmlCoords(c);
      })
      .filter((pts) => pts.length >= 2);
    if (lines.length > 0) return { type: 'MultiLineString', coordinates: lines };
  }

  const polygons = Array.from(pm.getElementsByTagName('Polygon'));
  if (polygons.length >= 1) {
    const ringsList = polygons
      .map((poly) => {
        const outer = poly.getElementsByTagName('outerBoundaryIs')[0];
        const coordsEl = outer?.getElementsByTagName('coordinates')[0] ?? poly.getElementsByTagName('coordinates')[0];
        const pts = coordsEl?.textContent ? parseKmlCoords(coordsEl.textContent) : [];
        return pts.length >= 3 ? [pts] : null;
      })
      .filter((r): r is Array<Array<[number, number]>> => r !== null);
    if (ringsList.length === 1) return { type: 'Polygon', coordinates: ringsList[0] };
    if (ringsList.length > 1) return { type: 'MultiPolygon', coordinates: ringsList };
  }

  return null;
}

function parseHtmlDescriptionTable(desc: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!desc || !desc.includes('<td')) return out;
  try {
    const doc = new DOMParser().parseFromString(desc, 'text/html');
    const rows = Array.from(doc.querySelectorAll('tr'));
    for (const tr of rows) {
      const cells = Array.from(tr.querySelectorAll('th, td'));
      if (cells.length >= 2) {
        const key = (cells[0].textContent ?? '').trim();
        const val = (cells[1].textContent ?? '').trim();
        if (key && key.length < 60 && val) {
          out[key] = val;
        }
      }
    }
  } catch {
    // ignore HTML table parse failures
  }
  return out;
}

function parseKmlText(kmlText: string): { records: RawParsedRecord[]; columns: string[] } {
  const xml = new DOMParser().parseFromString(kmlText, 'application/xml');
  const placemarks = Array.from(xml.getElementsByTagName('Placemark'));
  const colSet = new Set<string>();
  const records: RawParsedRecord[] = [];

  placemarks.forEach((pm, idx) => {
    const props: Record<string, unknown> = {};
    const nameEl = pm.getElementsByTagName('name')[0];
    const descEl = pm.getElementsByTagName('description')[0];

    if (nameEl?.textContent?.trim()) props['name'] = nameEl.textContent.trim();
    const descText = descEl?.textContent?.trim() ?? '';
    if (descText) {
      const tableData = parseHtmlDescriptionTable(descText);
      Object.assign(props, tableData);
      if (Object.keys(tableData).length === 0) {
        props['description'] = descText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      }
    }

    // ExtendedData <Data name="..."><value>...</value></Data>
    const dataEls = Array.from(pm.getElementsByTagName('Data'));
    for (const d of dataEls) {
      const k = d.getAttribute('name')?.trim();
      const v = d.getElementsByTagName('value')[0]?.textContent?.trim() ?? '';
      if (k) props[k] = v;
    }

    // ExtendedData <SimpleData name="...">...</SimpleData>
    const simpleEls = Array.from(pm.getElementsByTagName('SimpleData'));
    for (const s of simpleEls) {
      const k = s.getAttribute('name')?.trim();
      const v = s.textContent?.trim() ?? '';
      if (k) props[k] = v;
    }

    const geometry = extractKmlGeometry(pm);
    if (geometry?.type === 'Point') {
      const [lng, lat] = geometry.coordinates as [number, number];
      if (!('latitude' in props)) props['latitude'] = lat;
      if (!('longitude' in props)) props['longitude'] = lng;
    }

    Object.keys(props).forEach((k) => colSet.add(k));
    records.push({ index: idx, properties: props, geometry });
  });

  return { records, columns: Array.from(colSet) };
}

function normalizeGeoJsonGeometry(g: any): GeoJSONGeometry | null {
  if (!g || typeof g !== 'object' || !g.type || !g.coordinates) return null;
  const allowed = ['Point', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'];
  if (!allowed.includes(g.type)) return null;
  return { type: g.type, coordinates: g.coordinates };
}

function parseJsonOrGeoJson(jsonText: string): {
  records: RawParsedRecord[];
  columns: string[];
  format: 'GeoJSON' | 'JSON';
} {
  const data = JSON.parse(jsonText);
  const colSet = new Set<string>();
  const records: RawParsedRecord[] = [];
  let isGeoJson = false;

  if (data && data.type === 'FeatureCollection' && Array.isArray(data.features)) {
    isGeoJson = true;
    data.features.forEach((f: any, idx: number) => {
      const props: Record<string, unknown> = { ...(f?.properties ?? {}) };
      if (f?.id !== undefined && props['id'] === undefined && props['work_id'] === undefined) {
        props['id'] = f.id;
      }
      const geometry = normalizeGeoJsonGeometry(f?.geometry);
      Object.keys(props).forEach((k) => colSet.add(k));
      records.push({ index: idx, properties: props, geometry });
    });
  } else if (data && data.type === 'Feature') {
    isGeoJson = true;
    const props: Record<string, unknown> = { ...(data.properties ?? {}) };
    const geometry = normalizeGeoJsonGeometry(data.geometry);
    Object.keys(props).forEach((k) => colSet.add(k));
    records.push({ index: 0, properties: props, geometry });
  } else {
    const arr: any[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.works)
        ? data.works
        : Array.isArray(data?.records)
          ? data.records
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.features)
              ? data.features
              : [];

    arr.forEach((item: any, idx: number) => {
      if (!item || typeof item !== 'object') return;
      const isFeat = item.type === 'Feature' && item.properties;
      const props: Record<string, unknown> = isFeat ? { ...item.properties } : { ...item };
      const geometry = normalizeGeoJsonGeometry(item.geometry);
      if (!isFeat && 'geometry' in props) delete props.geometry;
      Object.keys(props).forEach((k) => colSet.add(k));
      records.push({ index: idx, properties: props, geometry });
    });
  }

  return { records, columns: Array.from(colSet), format: isGeoJson ? 'GeoJSON' : 'JSON' };
}

export async function parseDatasetFile(file: File): Promise<ParsedDatasetFile> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.kmz')) {
    const buf = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);
    const kmlEntries = Object.keys(zip.files).filter((k) => k.toLowerCase().endsWith('.kml'));
    if (kmlEntries.length === 0) {
      throw new Error('KMZ archive does not contain any .kml document.');
    }
    const targetEntry = kmlEntries.find((k) => k.toLowerCase().endsWith('doc.kml')) ?? kmlEntries[0];
    const kmlText = await zip.files[targetEntry].async('string');
    const { records, columns } = parseKmlText(kmlText);
    return {
      fileName: file.name,
      format: 'KMZ',
      records,
      columns,
      hasGeometriesCount: records.filter((r) => r.geometry !== null).length,
    };
  }

  if (lower.endsWith('.kml')) {
    const text = await file.text();
    const { records, columns } = parseKmlText(text);
    return {
      fileName: file.name,
      format: 'KML',
      records,
      columns,
      hasGeometriesCount: records.filter((r) => r.geometry !== null).length,
    };
  }

  if (lower.endsWith('.csv')) {
    const text = await file.text();
    const { headers, rows } = parseCsvText(text);
    const records: RawParsedRecord[] = rows.map((r, idx) => ({
      index: idx,
      properties: r,
      geometry: null,
    }));
    return {
      fileName: file.name,
      format: 'CSV',
      records,
      columns: headers,
      hasGeometriesCount: 0,
    };
  }

  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    const text = await file.text();
    const { records, columns, format } = parseJsonOrGeoJson(text);
    return {
      fileName: file.name,
      format: lower.endsWith('.geojson') ? 'GeoJSON' : format,
      records,
      columns,
      hasGeometriesCount: records.filter((r) => r.geometry !== null).length,
    };
  }

  throw new Error(`Unsupported file type: ${file.name}. Use .kml, .kmz, .geojson, .csv, or .json.`);
}

export function buildAutoSchemaMapping(columns: string[]): SchemaMapping {
  const mapping = {} as SchemaMapping;
  const normalizedCols = columns.map((col) => ({
    raw: col,
    norm: col.toLowerCase().replace(/[^a-z0-9]/g, ''),
  }));

  for (const field of SCHEMA_FIELDS) {
    mapping[field.key] = '';
    const normAliases = [field.csvHeader, ...field.aliases].map((a) =>
      a.toLowerCase().replace(/[^a-z0-9]/g, '')
    );

    // Exact match first
    const exact = normalizedCols.find((c) => normAliases.includes(c.norm));
    if (exact) {
      mapping[field.key] = exact.raw;
      continue;
    }

    // Substring match
    const partial = normalizedCols.find((c) =>
      normAliases.some((a) => a.length >= 4 && (c.norm.includes(a) || a.includes(c.norm)))
    );
    if (partial) {
      mapping[field.key] = partial.raw;
    }
  }
  return mapping;
}

function toNumber(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[₹,%Ll,\s]/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function clampPct(v: unknown, fallback = 0): number {
  const n = toNumber(v, fallback);
  return Math.max(0, Math.min(100, Number(n.toFixed(1))));
}

function matchMandal(raw: unknown, fallback: MandalId): MandalId {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return fallback;
  const found = ASR_MANDALS.find(
    (m) =>
      m.id.toLowerCase() === s ||
      m.nameEn.toLowerCase() === s ||
      m.nameTe === s ||
      s.includes(m.nameEn.toLowerCase().replace(/\./g, '').trim()) ||
      s.includes(m.id.toLowerCase().slice(0, 5))
  );
  if (found) return found.id;
  if (s.includes('madugula')) return 'G. Madugula';
  if (s.includes('veedhi') || s.includes('gkv') || s.includes('gk')) return 'G.K. Veedhi';
  if (s.includes('munching')) return 'Munchingiputtu';
  if (s.includes('araku')) return 'Araku Valley';
  if (s.includes('peda')) return 'Pedabayalu';
  return fallback;
}

function matchDepartment(raw: unknown, fallback: DepartmentId): DepartmentId {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return fallback;
  if (s.includes('tribal') || s.includes('tw') || s.includes('itda')) return 'TW Engg';
  if (s.includes('r&b') || s.includes('rnb') || s.includes('roads & buildings') || s.includes('roads and buildings')) return 'R&B';
  if (s.includes('panchayat') || s === 'pr' || s.includes('pred') || s.includes('mgnregs')) return 'Panchayat Raj';
  if (s.includes('rws') || s.includes('jjm') || s.includes('water') || s.includes('pipeline')) return 'RWS / JJM';
  if (s.includes('apewidc') || s.includes('education') || s.includes('ashram') || s.includes('welfare infra')) return 'APEWIDC';
  const exact = ASR_DEPARTMENTS.find((d) => d.id.toLowerCase() === s);
  return exact ? exact.id : fallback;
}

function matchStatus(raw: unknown, fallback: WorkStatus = 'In Progress'): WorkStatus {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return fallback;
  if (s.includes('complete') || s.includes('finish') || s.includes('done') || s.includes('closed')) return 'Completed';
  if (s.includes('delay') || s.includes('bottleneck') || s.includes('stall') || s.includes('stuck') || s.includes('hold')) return 'Delayed / Bottleneck';
  if (s.includes('not start') || s.includes('pending') || s.includes('proposed') || s.includes('sanctioned') || s.includes('unconnected')) return 'Not Started';
  if (s.includes('progress') || s.includes('ongoing') || s.includes('active')) return 'In Progress';
  const exact = WORK_STATUSES.find((w) => w.id.toLowerCase() === s);
  return exact ? exact.id : fallback;
}

function matchLayerType(
  raw: unknown,
  geometry: GeoJSONGeometry | null,
  fallback: LayerType
): LayerType {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s.includes('doli') || s.includes('unconnect') || s.includes('no road')) return 'doli_habitation';
  if (s.includes('pipe') || s.includes('jjm line') || s.includes('fhtc')) return 'pipeline';
  if (s.includes('oht') || s.includes('overhead') || s.includes('tank') || s.includes('glsr')) return 'oht';
  if (s.includes('phc') || s.includes('health') || s.includes('hospital') || s.includes('sub-centre') || s.includes('chc')) return 'phc';
  if (s.includes('ashram') || s.includes('school') || s.includes('hostel') || s.includes('gurukul')) return 'ashram_school';
  if (s.includes('bridge') || s.includes('culvert') || s.includes('causeway') || s.includes('cd work')) return 'bridge';
  if (s.includes('bound') || s.includes('catchment') || s.includes('mandal')) return 'boundary';
  if (s.includes('road') || s.includes('bt') || s.includes('cc') || s.includes('highway') || s.includes('pmgsy')) return 'road';
  if (s.includes('build') || s.includes('secretariat') || s.includes('anganwadi') || s.includes('rbk') || s.includes('hall')) return 'building';

  // Infer from geometry if raw type text didn't match
  if (geometry?.type === 'LineString' || geometry?.type === 'MultiLineString') return 'road';
  if (geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon') return 'boundary';
  return fallback;
}

function parseBottlenecks(raw: unknown): BottleneckTag[] {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return [];
  const tags: BottleneckTag[] = [];
  if (s.includes('forest') || s.includes('clearance') || s.includes('fc')) tags.push('Forest Clearance');
  if (s.includes('rofr') || s.includes('fra') || s.includes('tribal right')) tags.push('RoFR Dispute');
  if (s.includes('land') || s.includes('acquisition') || s.includes('la ')) tags.push('Land Acquisition');
  if (s.includes('monsoon') || s.includes('rain') || s.includes('flood') || s.includes('cyclone') || s.includes('landslide')) tags.push('Monsoon Damage');
  if (s.includes('material') || s.includes('transit') || s.includes('transport') || s.includes('approach')) tags.push('Material Transit');

  for (const tag of BOTTLENECK_TAGS) {
    if (s.includes(tag.id.toLowerCase()) && !tags.includes(tag.id)) {
      tags.push(tag.id);
    }
  }
  return Array.from(new Set(tags));
}

function normalizeDate(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return '';
}

export interface ConvertOptions {
  fallbackMandal: MandalId;
  fallbackDepartment: DepartmentId;
  fallbackLayer: LayerType;
  sourceFile: string;
  sourceFormat: string;
}

export function convertRecordsToWorks(
  records: RawParsedRecord[],
  mapping: SchemaMapping,
  opts: ConvertOptions
): EngineeringWork[] {
  const get = (props: Record<string, unknown>, key: SchemaFieldKey): unknown => {
    const col = mapping[key];
    return col ? props[col] : undefined;
  };

  return records.map((rec, i) => {
    const p = rec.properties;
    const rawId = String(get(p, 'id') ?? '').trim();
    const id = rawId || `${opts.sourceFormat}-${String(i + 1).padStart(4, '0')}`;
    const rawName = String(get(p, 'name') ?? '').trim();
    const name = rawName || `Engineering Record ${id}`;
    const mandal = matchMandal(get(p, 'mandal'), opts.fallbackMandal);
    const department = matchDepartment(get(p, 'department'), opts.fallbackDepartment);
    const layerType = matchLayerType(get(p, 'layerType'), rec.geometry, opts.fallbackLayer);

    // Geometry resolution
    let geometry: GeoJSONGeometry;
    if (rec.geometry) {
      geometry = rec.geometry;
    } else {
      const lat = toNumber(get(p, 'latitude'), NaN);
      const lng = toNumber(get(p, 'longitude'), NaN);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        geometry = { type: 'Point', coordinates: [lng, lat] };
      } else {
        const hq = MANDAL_MAP[mandal];
        geometry = { type: 'Point', coordinates: [hq.hqLng, hq.hqLat] };
      }
    }

    const centroid = computeCentroid(geometry);
    const sanctionedCostLakhs = Math.max(0, Number(toNumber(get(p, 'sanctionedCostLakhs'), 0).toFixed(2)));
    const expenditureLakhs = Math.max(0, Number(toNumber(get(p, 'expenditureLakhs'), 0).toFixed(2)));

    const rawPhy = get(p, 'physicalPct');
    const ew = clampPct(get(p, 'earthworkPct'), 0);
    const wbm = clampPct(get(p, 'wbmGsbPct'), 0);
    const bt = clampPct(get(p, 'btCcPct'), 0);
    const fin = clampPct(get(p, 'finishingPct'), 0);

    const hasStages =
      mapping.earthworkPct || mapping.wbmGsbPct || mapping.btCcPct || mapping.finishingPct;
    const avgStages = Number(((ew + wbm + bt + fin) / 4).toFixed(1));
    const physicalPct =
      rawPhy !== undefined && rawPhy !== ''
        ? clampPct(rawPhy, 0)
        : hasStages
          ? avgStages
          : 0;

    const inferredStatus: WorkStatus =
      physicalPct >= 100
        ? 'Completed'
        : physicalPct > 0
          ? 'In Progress'
          : 'Not Started';
    const status = matchStatus(get(p, 'status'), inferredStatus);

    const stages = {
      earthwork: mapping.earthworkPct ? ew : Math.min(100, Math.round(physicalPct * 1.15)),
      wbmGsb: mapping.wbmGsbPct ? wbm : Math.max(0, Math.min(100, Math.round((physicalPct - 15) * 1.2))),
      btCc: mapping.btCcPct ? bt : Math.max(0, Math.min(100, Math.round((physicalPct - 40) * 1.5))),
      finishing: mapping.finishingPct ? fin : Math.max(0, Math.min(100, Math.round((physicalPct - 75) * 4))),
    };

    const rawLength = get(p, 'lengthKm');
    const lengthKm =
      rawLength !== undefined && rawLength !== ''
        ? Number(toNumber(rawLength, 0).toFixed(2)) || undefined
        : computeLineLengthKm(geometry);

    const rawPop = get(p, 'population');
    const population =
      rawPop !== undefined && rawPop !== '' ? Math.round(toNumber(rawPop, 0)) || undefined : undefined;

    return {
      id,
      name,
      mandal,
      department,
      status,
      layerType,
      geometry,
      centroid,
      sanctionedCostLakhs,
      expenditureLakhs,
      physicalPct,
      stages,
      contractorName: String(get(p, 'contractorName') ?? '').trim(),
      contractorLicense: String(get(p, 'contractorLicense') ?? '').trim(),
      contractorContact: String(get(p, 'contractorContact') ?? '').trim(),
      deeName: String(get(p, 'deeName') ?? '').trim(),
      aeName: String(get(p, 'aeName') ?? '').trim(),
      agreementDate: normalizeDate(get(p, 'agreementDate')),
      targetDate: normalizeDate(get(p, 'targetDate')),
      bottlenecks: parseBottlenecks(get(p, 'bottlenecks')),
      lengthKm,
      population,
      remarks: String(get(p, 'remarks') ?? '').trim() || undefined,
      sourceFile: opts.sourceFile,
      sourceFormat: opts.sourceFormat,
      rawProperties: p,
    };
  });
}
