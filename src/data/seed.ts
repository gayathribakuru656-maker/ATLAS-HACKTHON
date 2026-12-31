import compactRows from './asrDistrictSeed.compact.json';
import type { DepartmentId, EngineeringWork, LayerType, MandalId, WorkStatus } from '../types/atlas';
import type { GeoJSONGeometry } from '../types/atlas';

const departments: DepartmentId[] = ['TW Engg', 'R&B', 'Panchayat Raj', 'RWS / JJM', 'APEWIDC'];
const statuses: WorkStatus[] = ['Completed', 'In Progress', 'Delayed / Bottleneck', 'Not Started'];
const layers: LayerType[] = ['road', 'pipeline', 'bridge', 'building', 'ashram_school', 'phc', 'oht', 'doli_habitation', 'boundary'];

type CompactWork = [string, string, MandalId, number, number, number, number, unknown, number, string, number];

export const INITIAL_ATLAS_WORKS: EngineeringWork[] = (compactRows as CompactWork[]).map((row) => {
  const [id, name, mandal, departmentIndex, statusIndex, layerIndex, geometryIndex, coordinates, lengthKm, remarks, sourceIndex] = row;
  const geometryType = geometryIndex === 0 ? 'Point' : geometryIndex === 1 ? 'LineString' : 'Polygon';
  const geometry = { type: geometryType, coordinates } as GeoJSONGeometry;
  const status = statuses[statusIndex] ?? 'In Progress';

  return {
    id,
    name,
    mandal,
    department: departments[departmentIndex] ?? 'Panchayat Raj',
    status,
    layerType: layers[layerIndex] ?? 'building',
    geometry,
    centroid: geometryType === 'Point'
      ? [(coordinates as [number, number])[1], (coordinates as [number, number])[0]]
      : [(coordinates as Array<[number, number]>)[0][1], (coordinates as Array<[number, number]>)[0][0]],
    sanctionedCostLakhs: 0,
    expenditureLakhs: 0,
    physicalPct: status === 'Completed' ? 100 : status === 'Not Started' ? 0 : 25,
    stages: { earthwork: 0, wbmGsb: 0, btCc: 0, finishing: 0 },
    contractorName: '',
    contractorLicense: '',
    contractorContact: '',
    deeName: '',
    aeName: '',
    agreementDate: '',
    targetDate: '',
    bottlenecks: status === 'Delayed / Bottleneck' ? ['Monsoon Damage'] : [],
    lengthKm: lengthKm || undefined,
    remarks: remarks || undefined,
    sourceFile: sourceIndex ? 'ITDA Paderu Atlas (12) (1) (2).kml' : 'ASR_Mandal_GP_Habitation_Assets_Roads (1).xlsx',
    sourceFormat: sourceIndex ? 'KML' : 'XLSX',
  };
});
