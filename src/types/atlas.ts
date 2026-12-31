export type Language = 'en' | 'te';

export type ModuleId =
  | 'atlas'
  | 'analytics'
  | 'compare'
  | 'registry';

export type MandalId =
  | 'Paderu'
  | 'Hukumpeta'
  | 'Araku Valley'
  | 'Dumbriguda'
  | 'Ananthagiri'
  | 'G. Madugula'
  | 'Chintapalli'
  | 'G.K. Veedhi'
  | 'Koyyuru'
  | 'Munchingiputtu'
  | 'Pedabayalu';

export type DepartmentId =
  | 'TW Engg'
  | 'R&B'
  | 'Panchayat Raj'
  | 'RWS / JJM'
  | 'APEWIDC';

export type WorkStatus =
  | 'Completed'
  | 'In Progress'
  | 'Delayed / Bottleneck'
  | 'Not Started';

export type LayerType =
  | 'road'
  | 'pipeline'
  | 'bridge'
  | 'building'
  | 'ashram_school'
  | 'phc'
  | 'oht'
  | 'doli_habitation'
  | 'boundary';

export type BottleneckTag =
  | 'Forest Clearance'
  | 'RoFR Dispute'
  | 'Land Acquisition'
  | 'Monsoon Damage'
  | 'Material Transit';

export interface GeoJSONGeometry {
  type: 'Point' | 'LineString' | 'MultiLineString' | 'Polygon' | 'MultiPolygon';
  coordinates: any;
}

export interface StageProgress {
  earthwork: number;
  wbmGsb: number;
  btCc: number;
  finishing: number;
}

export interface GeotaggedPhoto {
  id: string;
  slot: 'previous' | 'current' | 'evidence';
  dataUrl: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAtIso: string;
  capturedAtIst: string;
  engineerName: string;
  workId: string;
  mandal: string;
  integrityHash: string;
}

export interface MaterialBreakdown {
  lateriteEarthPct: number;
  granularWbmPct: number;
  concreteCcPct: number;
  bituminousBtPct: number;
  vegetationPct: number;
}

export interface AIVerificationReport {
  analyzedAtIso: string;
  analyzedAtIst: string;
  structuralChangeScore: number; // 0-100
  edgeDensityDelta: number; // 0-100
  colorMaterialShiftScore: number; // 0-100
  pixelDiffScore: number; // 0-100
  detectedTransitionEn: string;
  detectedTransitionTe: string;
  prevMaterial: string;
  currMaterial: string;
  prevMaterials: MaterialBreakdown;
  currMaterials: MaterialBreakdown;
  gpsDistanceBetweenPhotosM: number | null;
  gpsDistanceFromWorkM: number | null;
  gpsProximityVerified: boolean;
  isAnomalyStalled: boolean;
  heatmapDataUrl: string;
  gridRows: number;
  gridCols: number;
  hotCellsCount: number;
}

export interface EngineeringWork {
  id: string;
  name: string;
  mandal: MandalId;
  department: DepartmentId;
  status: WorkStatus;
  layerType: LayerType;
  geometry: GeoJSONGeometry;
  centroid: [number, number]; // [lat, lng]
  sanctionedCostLakhs: number;
  expenditureLakhs: number;
  physicalPct: number;
  stages: StageProgress;
  contractorName: string;
  contractorLicense: string;
  contractorContact: string;
  deeName: string;
  deeContact?: string;
  aeName: string;
  aeContact?: string;
  agreementDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  bottlenecks: BottleneckTag[];
  lengthKm?: number;
  population?: number;
  remarks?: string;
  sourceFile?: string;
  sourceFormat?: string;
  previousPhoto?: GeotaggedPhoto;
  currentPhoto?: GeotaggedPhoto;
  evidencePhotos?: GeotaggedPhoto[];
  aiReport?: AIVerificationReport;
  rawProperties?: Record<string, unknown>;
}

export type SchemaFieldKey =
  | 'id'
  | 'name'
  | 'mandal'
  | 'department'
  | 'status'
  | 'layerType'
  | 'latitude'
  | 'longitude'
  | 'sanctionedCostLakhs'
  | 'expenditureLakhs'
  | 'physicalPct'
  | 'earthworkPct'
  | 'wbmGsbPct'
  | 'btCcPct'
  | 'finishingPct'
  | 'contractorName'
  | 'contractorLicense'
  | 'contractorContact'
  | 'deeName'
  | 'aeName'
  | 'agreementDate'
  | 'targetDate'
  | 'bottlenecks'
  | 'lengthKm'
  | 'population'
  | 'remarks';

export type SchemaMapping = Record<SchemaFieldKey, string>;

export interface RawParsedRecord {
  index: number;
  properties: Record<string, unknown>;
  geometry: GeoJSONGeometry | null;
}

export interface ParsedDatasetFile {
  fileName: string;
  format: 'KML' | 'KMZ' | 'GeoJSON' | 'CSV' | 'JSON';
  records: RawParsedRecord[];
  columns: string[];
  hasGeometriesCount: number;
}
