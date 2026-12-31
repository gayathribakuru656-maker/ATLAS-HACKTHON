import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  ScanEye,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ASR_DEPARTMENTS,
  ASR_MANDALS,
  DEPT_MAP,
  LAYER_MAP,
  STATUS_MAP,
  WORK_STATUSES,
} from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type {
  DepartmentId,
  EngineeringWork,
  Language,
  MandalId,
  WorkStatus,
} from '../types/atlas';
import {
  downloadBlankCsvTemplate,
  downloadBlankGeoJsonTemplate,
  exportWorksToCsv,
  exportWorksToGeoJson,
  exportWorksToKml,
} from '../utils/export';
import { computeDelayDays, formatLakhs, safePct } from '../utils/geo';
import { SchemaOnboarding } from './SchemaOnboarding';

interface WorksRegistryViewProps {
  works: EngineeringWork[];
  t: TranslationDict;
  lang: Language;
  onInspectWork: (work: EngineeringWork) => void;
  onOpenCamera: (work: EngineeringWork, slot: 'current' | 'previous') => void;
  onOpenAiCompare: (work: EngineeringWork) => void;
  onDeleteWork: (id: string) => void;
  onOpenImport: () => void;
  onOpenFieldEntry: () => void;
  onFileSelected: (file: File) => void;
}

type SortKey = 'id' | 'mandal' | 'department' | 'sanctioned' | 'finPct' | 'phyPct' | 'delay';

export const WorksRegistryView: React.FC<WorksRegistryViewProps> = ({
  works,
  t,
  lang,
  onInspectWork,
  onOpenCamera,
  onOpenAiCompare,
  onDeleteWork,
  onOpenImport,
  onOpenFieldEntry,
  onFileSelected,
}) => {
  const [query, setQuery] = useState('');
  const [mandal, setMandal] = useState<MandalId | 'ALL'>('ALL');
  const [dept, setDept] = useState<DepartmentId | 'ALL'>('ALL');
  const [status, setStatus] = useState<WorkStatus | 'ALL'>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [exportOpen, setExportOpen] = useState(false);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = works.filter((w) => {
      if (mandal !== 'ALL' && w.mandal !== mandal) return false;
      if (dept !== 'ALL' && w.department !== dept) return false;
      if (status !== 'ALL' && w.status !== status) return false;
      if (!q) return true;
      return (
        w.id.toLowerCase().includes(q) ||
        w.name.toLowerCase().includes(q) ||
        w.mandal.toLowerCase().includes(q) ||
        w.department.toLowerCase().includes(q) ||
        w.contractorName.toLowerCase().includes(q) ||
        w.bottlenecks.some((b) => b.toLowerCase().includes(q))
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'id':
          return a.id.localeCompare(b.id) * mult;
        case 'mandal':
          return a.mandal.localeCompare(b.mandal) * mult;
        case 'department':
          return a.department.localeCompare(b.department) * mult;
        case 'sanctioned':
          return (a.sanctionedCostLakhs - b.sanctionedCostLakhs) * mult;
        case 'finPct':
          return (
            (safePct(a.expenditureLakhs, a.sanctionedCostLakhs) -
              safePct(b.expenditureLakhs, b.sanctionedCostLakhs)) *
            mult
          );
        case 'phyPct':
          return (a.physicalPct - b.physicalPct) * mult;
        case 'delay':
          return (computeDelayDays(a) - computeDelayDays(b)) * mult;
        default:
          return 0;
      }
    });
  }, [works, query, mandal, dept, status, sortKey, sortDir]);

  if (works.length === 0) {
    return (
      <SchemaOnboarding
        t={t}
        lang={lang}
        onFileSelected={onFileSelected}
        onOpenFieldEntry={onOpenFieldEntry}
      />
    );
  }

  return (
    <div className="mx-auto max-w-[1520px] space-y-4 p-4 sm:p-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-emerald-950 sm:text-xl">
            {t.registryTitle}
          </h2>
          <p className="text-xs text-slate-600">{t.registrySubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t.importDataset}</span>
          </button>
          <button
            onClick={onOpenFieldEntry}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.addFieldEntry}</span>
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              onClick={() => setExportOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-950 px-4 py-2 text-xs font-bold text-amber-300 shadow hover:bg-emerald-900 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.exportMenu}</span>
            </button>
            {exportOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setExportOpen(false)} />
                <div className="absolute right-0 z-20 mt-1.5 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="bg-emerald-950 px-3 py-2 text-[10px] font-semibold text-emerald-100">
                    {t.includePhotoMetaNote}
                  </div>
                  <button
                    onClick={() => {
                      exportWorksToGeoJson(rows);
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-700" />
                    {t.exportGeoJson}
                  </button>
                  <button
                    onClick={() => {
                      exportWorksToKml(rows);
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-amber-600" />
                    {t.exportKml}
                  </button>
                  <button
                    onClick={() => {
                      exportWorksToCsv(rows);
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-600" />
                    {t.exportCsv}
                  </button>
                  <div className="border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[10px] font-bold text-slate-500">
                    Blank Templates
                  </div>
                  <button
                    onClick={() => {
                      downloadBlankCsvTemplate();
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {t.onboardingTemplateCsv}
                  </button>
                  <button
                    onClick={() => {
                      downloadBlankGeoJsonTemplate();
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {t.onboardingTemplateGeojson}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="atlas-card grid gap-2.5 rounded-2xl p-3.5 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={mandal}
          onChange={(e) => setMandal(e.target.value as MandalId | 'ALL')}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium md:col-span-2"
        >
          <option value="ALL">{t.allMandals}</option>
          {ASR_MANDALS.map((m) => (
            <option key={m.id} value={m.id}>
              {lang === 'te' ? m.nameTe : m.nameEn}
            </option>
          ))}
        </select>
        <select
          value={dept}
          onChange={(e) => setDept(e.target.value as DepartmentId | 'ALL')}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium md:col-span-3"
        >
          <option value="ALL">{t.allDepts}</option>
          {ASR_DEPARTMENTS.map((d) => (
            <option key={d.id} value={d.id}>
              {lang === 'te' ? d.nameTe : d.nameEn}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as WorkStatus | 'ALL')}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium md:col-span-2"
        >
          <option value="ALL">{t.allStatuses}</option>
          {WORK_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {lang === 'te' ? s.labelTe : s.labelEn}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="atlas-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-emerald-950 text-[10px] font-bold uppercase tracking-wider text-emerald-100">
              <tr>
                <th className="px-3 py-3 cursor-pointer" onClick={() => handleSort('id')}>
                  <span className="inline-flex items-center gap-1">
                    {t.workId} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3">{t.colWork}</th>
                <th className="px-3 py-3 cursor-pointer" onClick={() => handleSort('mandal')}>
                  <span className="inline-flex items-center gap-1">
                    {t.mandalLabel} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3 cursor-pointer" onClick={() => handleSort('department')}>
                  <span className="inline-flex items-center gap-1">
                    {t.deptLabel} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3">{t.statusLabel}</th>
                <th className="px-3 py-3 text-right cursor-pointer" onClick={() => handleSort('sanctioned')}>
                  <span className="inline-flex items-center gap-1">
                    {t.sanctionedCost} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3 text-right cursor-pointer" onClick={() => handleSort('finPct')}>
                  <span className="inline-flex items-center gap-1">
                    {t.financialPct} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3 text-right cursor-pointer" onClick={() => handleSort('phyPct')}>
                  <span className="inline-flex items-center gap-1">
                    {t.physicalProgress} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3 text-center cursor-pointer" onClick={() => handleSort('delay')}>
                  <span className="inline-flex items-center gap-1">
                    {t.delayDays} <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </span>
                </th>
                <th className="px-3 py-3 text-center">Photos / AI</th>
                <th className="px-3 py-3 text-right">{t.actionsCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-xs text-slate-500">
                    {t.noMatches}
                  </td>
                </tr>
              ) : (
                rows.map((w) => {
                  const st = STATUS_MAP[w.status] ?? STATUS_MAP['In Progress'];
                  const layer = LAYER_MAP[w.layerType];
                  const finPct = safePct(w.expenditureLakhs, w.sanctionedCostLakhs);
                  const delay = computeDelayDays(w);
                  const photoCount = (w.previousPhoto ? 1 : 0) + (w.currentPhoto ? 1 : 0);

                  return (
                    <tr key={w.id} className="transition hover:bg-emerald-50/40">
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-emerald-950 whitespace-nowrap">
                        {w.id}
                      </td>
                      <td className="px-3 py-2.5 min-w-[200px] max-w-[280px]">
                        <div className="font-semibold text-slate-900 line-clamp-1">{w.name}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ background: layer?.color ?? '#475569' }}
                          />
                          <span>{lang === 'te' ? layer?.labelTe : layer?.labelEn}</span>
                          {w.contractorName && <span>· {w.contractorName}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">{w.mandal}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                        {DEPT_MAP[w.department]?.shortEn ?? w.department}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.bgClass} ${st.textClass} ${st.borderClass}`}
                        >
                          {lang === 'te' ? st.labelTe : st.labelEn}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] text-slate-800 whitespace-nowrap">
                        {formatLakhs(w.sanctionedCostLakhs)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] font-bold text-amber-700 whitespace-nowrap">
                        {finPct}%
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-700"
                              style={{ width: `${Math.min(100, w.physicalPct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-bold text-emerald-900">
                            {w.physicalPct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        {delay > 0 ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700">
                            +{delay}d
                          </span>
                        ) : (
                          <span className="text-[10px] text-emerald-700">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              photoCount === 2
                                ? 'bg-emerald-100 text-emerald-800'
                                : photoCount === 1
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {photoCount}/2
                          </span>
                          {w.aiReport &&
                            (w.aiReport.isAnomalyStalled ? (
                              <span
                                title={t.anomalyStalled}
                                className="inline-flex items-center gap-0.5 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {w.aiReport.structuralChangeScore}%
                              </span>
                            ) : (
                              <span
                                title={t.normalProgress}
                                className="inline-flex items-center gap-0.5 rounded bg-emerald-700 px-1.5 py-0.5 text-[9px] font-bold text-white"
                              >
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                {w.aiReport.structuralChangeScore}%
                              </span>
                            ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => onInspectWork(w)}
                            title={t.inspectAction}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:border-emerald-600 hover:text-emerald-900 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            <span>{t.inspectAction}</span>
                          </button>
                          <button
                            onClick={() => onOpenCamera(w, 'current')}
                            title={t.capturePhotoBtn}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-950 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
                          >
                            <Camera className="h-3 w-3" />
                            <span>{t.photoAction}</span>
                          </button>
                          <button
                            onClick={() => onOpenAiCompare(w)}
                            title={t.aiCompareBtn}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2 py-1 text-[10px] font-bold text-emerald-950 hover:bg-amber-100 cursor-pointer"
                          >
                            <ScanEye className="h-3 w-3" />
                            <span>{t.aiAction}</span>
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete ${w.id}?`)) onDeleteWork(w.id);
                            }}
                            title={t.deleteWork}
                            className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-600">
          <span>
            {t.visibleCount}: <strong>{rows.length}</strong> {t.ofTotal} <strong>{works.length}</strong>
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            Alluri Sitharama Raju District · AAROHAN
          </span>
        </div>
      </div>
    </div>
  );
};
