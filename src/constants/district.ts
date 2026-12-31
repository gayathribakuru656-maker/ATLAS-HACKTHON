import type {
  BottleneckTag,
  DepartmentId,
  LayerType,
  MandalId,
  SchemaFieldKey,
  WorkStatus,
} from '../types/atlas';

/**
 * Official administrative reference constants for Alluri Sitharama Raju (ASR) District,
 * Government of Andhra Pradesh.
 *
 * NOTE: Strictly ZERO engineering works or fabricated project records are hardcoded here.
 */
export const ASR_DISTRICT_CENTER: [number, number] = [18.0833, 82.6667];
export const ASR_DEFAULT_ZOOM = 9;

export interface MandalInfo {
  id: MandalId;
  nameEn: string;
  nameTe: string;
  hqLat: number;
  hqLng: number;
}

export const ASR_MANDALS: MandalInfo[] = [
  { id: 'Paderu', nameEn: 'Paderu', nameTe: 'పాడేరు', hqLat: 18.0806, hqLng: 82.6606 },
  { id: 'Hukumpeta', nameEn: 'Hukumpeta', nameTe: 'హుకుంపేట', hqLat: 18.1225, hqLng: 82.7731 },
  { id: 'Araku Valley', nameEn: 'Araku Valley', nameTe: 'అరకు లోయ', hqLat: 18.3273, hqLng: 82.8775 },
  { id: 'Dumbriguda', nameEn: 'Dumbriguda', nameTe: 'డుంబ్రిగుడ', hqLat: 18.2738, hqLng: 82.7858 },
  { id: 'Ananthagiri', nameEn: 'Ananthagiri', nameTe: 'అనంతగిరి', hqLat: 18.2428, hqLng: 83.0056 },
  { id: 'G. Madugula', nameEn: 'G. Madugula', nameTe: 'జి. మాడుగుల', hqLat: 18.0156, hqLng: 82.5214 },
  { id: 'Chintapalli', nameEn: 'Chintapalli', nameTe: 'చింతపల్లి', hqLat: 17.8719, hqLng: 82.3536 },
  { id: 'G.K. Veedhi', nameEn: 'G.K. Veedhi', nameTe: 'జి.కె. వీధి', hqLat: 17.8936, hqLng: 82.1997 },
  { id: 'Koyyuru', nameEn: 'Koyyuru', nameTe: 'కొయ్యూరు', hqLat: 17.6694, hqLng: 82.2264 },
  { id: 'Munchingiputtu', nameEn: 'Munchingiputtu', nameTe: 'ముంచింగిపుట్టు', hqLat: 18.3622, hqLng: 82.5172 },
  { id: 'Pedabayalu', nameEn: 'Pedabayalu', nameTe: 'పెదబయలు', hqLat: 18.2108, hqLng: 82.5597 },
];

export interface DepartmentInfo {
  id: DepartmentId;
  shortEn: string;
  nameEn: string;
  nameTe: string;
  color: string;
}

export const ASR_DEPARTMENTS: DepartmentInfo[] = [
  {
    id: 'TW Engg',
    shortEn: 'TW Engg',
    nameEn: 'Tribal Welfare Engineering',
    nameTe: 'గిరిజన సంక్షేమ ఇంజినీరింగ్',
    color: '#047857',
  },
  {
    id: 'R&B',
    shortEn: 'R&B',
    nameEn: 'Roads & Buildings (R&B)',
    nameTe: 'రోడ్లు & భవనాలు (R&B)',
    color: '#d97706',
  },
  {
    id: 'Panchayat Raj',
    shortEn: 'PR',
    nameEn: 'Panchayat Raj Engineering',
    nameTe: 'పంచాయతీ రాజ్ ఇంజినీరింగ్',
    color: '#0284c7',
  },
  {
    id: 'RWS / JJM',
    shortEn: 'RWS / JJM',
    nameEn: 'Rural Water Supply / JJM',
    nameTe: 'గ్రామీణ నీటి సరఫరా / JJM',
    color: '#0891b2',
  },
  {
    id: 'APEWIDC',
    shortEn: 'APEWIDC',
    nameEn: 'AP Education & Welfare Infra (APEWIDC)',
    nameTe: 'APEWIDC (ఆశ్రమ పాఠశాలలు & వసతి)',
    color: '#7c3aed',
  },
];

export interface StatusInfo {
  id: WorkStatus;
  labelEn: string;
  labelTe: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const WORK_STATUSES: StatusInfo[] = [
  {
    id: 'Completed',
    labelEn: 'Completed',
    labelTe: 'పూర్తయింది',
    color: '#10b981',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
  },
  {
    id: 'In Progress',
    labelEn: 'In Progress',
    labelTe: 'పురోగతిలో ఉంది',
    color: '#f59e0b',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
  },
  {
    id: 'Delayed / Bottleneck',
    labelEn: 'Delayed / Bottleneck',
    labelTe: 'ఆలస్యం / అడ్డంకులు',
    color: '#dc2626',
    bgClass: 'bg-red-50',
    textClass: 'text-red-800',
    borderClass: 'border-red-200',
  },
  {
    id: 'Not Started',
    labelEn: 'Not Started',
    labelTe: 'ప్రారంభం కాలేదు',
    color: '#64748b',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300',
  },
];

export interface BottleneckInfo {
  id: BottleneckTag;
  labelEn: string;
  labelTe: string;
  color: string;
}

export const BOTTLENECK_TAGS: BottleneckInfo[] = [
  { id: 'Forest Clearance', labelEn: 'Forest Clearance', labelTe: 'అటవీ అనుమతులు', color: '#166534' },
  { id: 'RoFR Dispute', labelEn: 'RoFR Dispute', labelTe: 'RoFR వివాదం', color: '#b45309' },
  { id: 'Land Acquisition', labelEn: 'Land Acquisition', labelTe: 'భూ సేకరణ', color: '#7c2d12' },
  { id: 'Monsoon Damage', labelEn: 'Monsoon Damage', labelTe: 'వర్షాకాల నష్టం', color: '#0369a1' },
  { id: 'Material Transit', labelEn: 'Material Transit', labelTe: 'సామాగ్రి రవాణా', color: '#6b21a8' },
];

export interface LayerMeta {
  id: LayerType;
  labelEn: string;
  labelTe: string;
  geometryGroup: 'LineString' | 'Point' | 'Polygon';
  color: string;
  shortCode: string;
}

export const LAYER_META: LayerMeta[] = [
  { id: 'road', labelEn: 'BT / CC Roads', labelTe: 'BT / CC రహదారులు', geometryGroup: 'LineString', color: '#d97706', shortCode: 'RD' },
  { id: 'pipeline', labelEn: 'JJM Pipelines', labelTe: 'JJM పైప్‌లైన్లు', geometryGroup: 'LineString', color: '#06b6d4', shortCode: 'PL' },
  { id: 'bridge', labelEn: 'Bridges / Culverts', labelTe: 'వంతెనలు / కల్వర్టులు', geometryGroup: 'Point', color: '#475569', shortCode: 'BR' },
  { id: 'building', labelEn: 'Public Buildings', labelTe: 'ప్రభుత్వ భవనాలు', geometryGroup: 'Point', color: '#047857', shortCode: 'BL' },
  { id: 'ashram_school', labelEn: 'Ashram Schools', labelTe: 'ఆశ్రమ పాఠశాలలు', geometryGroup: 'Point', color: '#7c3aed', shortCode: 'AS' },
  { id: 'phc', labelEn: 'PHCs / Health Centers', labelTe: 'PHC / ఆరోగ్య కేంద్రాలు', geometryGroup: 'Point', color: '#e11d48', shortCode: 'HC' },
  { id: 'oht', labelEn: 'JJM Overhead Tanks', labelTe: 'JJM ఓవర్‌హెడ్ ట్యాంకులు', geometryGroup: 'Point', color: '#0284c7', shortCode: 'OT' },
  { id: 'doli_habitation', labelEn: 'Doli / Unconnected Habitations', labelTe: 'డోలీ / అనుసంధానం లేని గ్రామాలు', geometryGroup: 'Point', color: '#dc2626', shortCode: 'DL' },
  { id: 'boundary', labelEn: 'Mandal / Catchment Boundaries', labelTe: 'మండల / క్యాచ్‌మెంట్ సరిహద్దులు', geometryGroup: 'Polygon', color: '#064e3b', shortCode: 'BD' },
];

export interface SchemaFieldDef {
  key: SchemaFieldKey;
  labelEn: string;
  labelTe: string;
  required?: boolean;
  aliases: string[];
  csvHeader: string;
}

export const SCHEMA_FIELDS: SchemaFieldDef[] = [
  { key: 'id', labelEn: 'Work ID', labelTe: 'పని ID', required: true, aliases: ['id', 'work_id', 'workid', 'code', 'asset_id', 'sl_no', 'sno', 'uid', 'name_id'], csvHeader: 'work_id' },
  { key: 'name', labelEn: 'Work / Asset Name', labelTe: 'పని / ఆస్తి పేరు', required: true, aliases: ['name', 'work_name', 'workname', 'title', 'habitation', 'village', 'project', 'description', 'scheme_name'], csvHeader: 'work_name' },
  { key: 'mandal', labelEn: 'Mandal (11 ASR)', labelTe: 'మండలం', required: true, aliases: ['mandal', 'mandal_name', 'block', 'tehsil', 'taluk'], csvHeader: 'mandal' },
  { key: 'department', labelEn: 'Department', labelTe: 'శాఖ', aliases: ['department', 'dept', 'agency', 'wing', 'line_dept'], csvHeader: 'department' },
  { key: 'status', labelEn: 'Work Status', labelTe: 'పని స్థితి', aliases: ['status', 'work_status', 'state', 'stage', 'progress_status'], csvHeader: 'status' },
  { key: 'layerType', labelEn: 'Layer / Asset Type', labelTe: 'లేయర్ / రకం', aliases: ['layer', 'layer_type', 'layertype', 'type', 'category', 'asset_type', 'work_type', 'infra_type'], csvHeader: 'layer_type' },
  { key: 'latitude', labelEn: 'Latitude', labelTe: 'అక్షాంశం (Lat)', aliases: ['lat', 'latitude', 'y', 'lat_dd', 'north'], csvHeader: 'latitude' },
  { key: 'longitude', labelEn: 'Longitude', labelTe: 'రేఖాంశం (Lng)', aliases: ['lon', 'lng', 'long', 'longitude', 'x', 'lon_dd', 'east'], csvHeader: 'longitude' },
  { key: 'sanctionedCostLakhs', labelEn: 'Sanctioned Cost (₹L)', labelTe: 'మంజూరైన వ్యయం (₹ల)', aliases: ['sanctioned_cost', 'sanctioned_cost_lakhs', 'est_cost', 'estimate', 'cost', 'budget', 'sanction_amt', 'amount_lakhs'], csvHeader: 'sanctioned_cost_lakhs' },
  { key: 'expenditureLakhs', labelEn: 'Expenditure (₹L)', labelTe: 'ఖర్చు (₹ల)', aliases: ['expenditure', 'expenditure_lakhs', 'spent', 'exp', 'billed', 'amount_spent'], csvHeader: 'expenditure_lakhs' },
  { key: 'physicalPct', labelEn: 'Physical %', labelTe: 'భౌతిక %', aliases: ['physical_pct', 'physical', 'phy_pct', 'progress', 'completion_pct', 'percent'], csvHeader: 'physical_pct' },
  { key: 'earthworkPct', labelEn: 'Earthwork %', labelTe: 'మట్టి పని %', aliases: ['earthwork', 'earthwork_pct', 'ew_pct'], csvHeader: 'earthwork_pct' },
  { key: 'wbmGsbPct', labelEn: 'WBM / GSB %', labelTe: 'WBM / GSB %', aliases: ['wbm', 'gsb', 'wbm_gsb', 'wbm_gsb_pct'], csvHeader: 'wbm_gsb_pct' },
  { key: 'btCcPct', labelEn: 'BT / CC %', labelTe: 'BT / CC %', aliases: ['bt', 'cc', 'bt_cc', 'bt_cc_pct', 'pavement_pct'], csvHeader: 'bt_cc_pct' },
  { key: 'finishingPct', labelEn: 'Finishing %', labelTe: 'ఫినిషింగ్ %', aliases: ['finishing', 'finishing_pct', 'finish_pct'], csvHeader: 'finishing_pct' },
  { key: 'contractorName', labelEn: 'Contractor Name', labelTe: 'కాంట్రాక్టర్ పేరు', aliases: ['contractor', 'contractor_name', 'agency_name', 'vendor'], csvHeader: 'contractor_name' },
  { key: 'contractorLicense', labelEn: 'Contractor License', labelTe: 'లైసెన్స్ నంబర్', aliases: ['license', 'contractor_license', 'reg_no'], csvHeader: 'contractor_license' },
  { key: 'contractorContact', labelEn: 'Contractor Contact', labelTe: 'కాంట్రాక్టర్ ఫోన్', aliases: ['contact', 'phone', 'mobile', 'contractor_contact'], csvHeader: 'contractor_contact' },
  { key: 'deeName', labelEn: 'DEE Name', labelTe: 'DEE పేరు', aliases: ['dee', 'dee_name', 'deputy_ee'], csvHeader: 'dee_name' },
  { key: 'aeName', labelEn: 'AE Name', labelTe: 'AE పేరు', aliases: ['ae', 'ae_name', 'assistant_ee', 'aee'], csvHeader: 'ae_name' },
  { key: 'agreementDate', labelEn: 'Agreement Date', labelTe: 'ఒప్పంద తేదీ', aliases: ['agreement_date', 'start_date', 'commencement', 'agmt_date'], csvHeader: 'agreement_date' },
  { key: 'targetDate', labelEn: 'Target Date', labelTe: 'లక్ష్య తేదీ', aliases: ['target_date', 'end_date', 'due_date', 'completion_date'], csvHeader: 'target_date' },
  { key: 'bottlenecks', labelEn: 'Bottleneck Tags', labelTe: 'అడ్డంకులు', aliases: ['bottleneck', 'bottlenecks', 'issues', 'delay_reason', 'remarks_tag'], csvHeader: 'bottlenecks' },
  { key: 'lengthKm', labelEn: 'Length (km)', labelTe: 'పొడవు (కి.మీ)', aliases: ['length', 'length_km', 'km', 'distance'], csvHeader: 'length_km' },
  { key: 'population', labelEn: 'Population', labelTe: 'జనాభా', aliases: ['population', 'pop', 'households', 'hh'], csvHeader: 'population' },
  { key: 'remarks', labelEn: 'Remarks', labelTe: 'వ్యాఖ్యలు', aliases: ['remarks', 'notes', 'comment', 'desc'], csvHeader: 'remarks' },
];

export const MANDAL_MAP = Object.fromEntries(ASR_MANDALS.map((m) => [m.id, m])) as Record<MandalId, MandalInfo>;
export const DEPT_MAP = Object.fromEntries(ASR_DEPARTMENTS.map((d) => [d.id, d])) as Record<DepartmentId, DepartmentInfo>;
export const STATUS_MAP = Object.fromEntries(WORK_STATUSES.map((s) => [s.id, s])) as Record<WorkStatus, StatusInfo>;
export const LAYER_MAP = Object.fromEntries(LAYER_META.map((l) => [l.id, l])) as Record<LayerType, LayerMeta>;
export const BOTTLENECK_MAP = Object.fromEntries(BOTTLENECK_TAGS.map((b) => [b.id, b])) as Record<BottleneckTag, BottleneckInfo>;
