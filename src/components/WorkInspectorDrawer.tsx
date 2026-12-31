import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  IndianRupee,
  MapPin,
  Phone,
  Route,
  Save,
  ScanEye,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BOTTLENECK_TAGS,
  DEPT_MAP,
  LAYER_MAP,
  MANDAL_MAP,
  STATUS_MAP,
} from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type {
  BottleneckTag,
  EngineeringWork,
  Language,
  WorkStatus,
} from '../types/atlas';
import {
  computeDelayDays,
  computeDoliGapMetrics,
  formatLakhs,
  safePct,
} from '../utils/geo';

interface WorkInspectorDrawerProps {
  work: EngineeringWork | null;
  allWorks: EngineeringWork[];
  t: TranslationDict;
  lang: Language;
  onClose: () => void;
  onUpdateWork: (updated: EngineeringWork) => void;
  onDeleteWork: (id: string) => void;
  onOpenCamera: (work: EngineeringWork, slot: 'current' | 'previous' | 'evidence') => void;
  onOpenAiCompare: (work: EngineeringWork) => void;
}

export const WorkInspectorDrawer: React.FC<WorkInspectorDrawerProps> = ({
  work,
  allWorks,
  t,
  lang,
  onClose,
  onUpdateWork,
  onDeleteWork,
  onOpenCamera,
  onOpenAiCompare,
}) => {
  const [status, setStatus] = useState<WorkStatus>('In Progress');
  const [earthwork, setEarthwork] = useState(0);
  const [wbm, setWbm] = useState(0);
  const [bt, setBt] = useState(0);
  const [finishing, setFinishing] = useState(0);
  const [physicalPct, setPhysicalPct] = useState(0);
  const [expenditure, setExpenditure] = useState(0);
  const [contractorContact, setContractorContact] = useState('');
  const [aeContact, setAeContact] = useState('');
  const [deeContact, setDeeContact] = useState('');
  const [bottlenecks, setBottlenecks] = useState<BottleneckTag[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (work) {
      setStatus(work.status);
      setEarthwork(work.stages.earthwork);
      setWbm(work.stages.wbmGsb);
      setBt(work.stages.btCc);
      setFinishing(work.stages.finishing);
      setPhysicalPct(work.physicalPct);
      setExpenditure(work.expenditureLakhs);
      setContractorContact(work.contractorContact ?? '');
      setAeContact(work.aeContact ?? '');
      setDeeContact(work.deeContact ?? '');
      setBottlenecks(work.bottlenecks);
      setDirty(false);
    }
  }, [work]);

  if (!work) return null;

  const statusMeta = STATUS_MAP[status] ?? STATUS_MAP['In Progress'];
  const deptMeta = DEPT_MAP[work.department];
  const mandalMeta = MANDAL_MAP[work.mandal];
  const layerMeta = LAYER_MAP[work.layerType];
  const financialPct = safePct(expenditure, work.sanctionedCostLakhs);
  const remainingLakhs = Math.max(0, work.sanctionedCostLakhs - expenditure);
  const delayDays = computeDelayDays({ targetDate: work.targetDate, status });
  const gapMetrics = computeDoliGapMetrics(work, allWorks);

  const toggleTag = (tag: BottleneckTag) => {
    setDirty(true);
    setBottlenecks((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  const handleStageChange = (
    setter: (v: number) => void,
    val: number,
    stageKey: 'earthwork' | 'wbmGsb' | 'btCc' | 'finishing'
  ) => {
    setter(val);
    const next = {
      earthwork: stageKey === 'earthwork' ? val : earthwork,
      wbmGsb: stageKey === 'wbmGsb' ? val : wbm,
      btCc: stageKey === 'btCc' ? val : bt,
      finishing: stageKey === 'finishing' ? val : finishing,
    };
    const avg = Math.round((next.earthwork + next.wbmGsb + next.btCc + next.finishing) / 4);
    setPhysicalPct(avg);
    setDirty(true);
  };

  const handleSave = () => {
    onUpdateWork({
      ...work,
      status,
      physicalPct,
      expenditureLakhs: expenditure,
      contractorContact: contractorContact.trim(),
      aeContact: aeContact.trim(),
      deeContact: deeContact.trim(),
      stages: {
        earthwork,
        wbmGsb: wbm,
        btCc: bt,
        finishing,
      },
      bottlenecks,
    });
    setDirty(false);
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
      {/* Header */}
      <div className="bg-emerald-950 px-4 py-3.5 text-white">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-950">
                {work.id}
              </span>
              <span className="rounded bg-emerald-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-100">
                {lang === 'te' ? layerMeta?.labelTe : layerMeta?.labelEn}
              </span>
              <span className="rounded bg-emerald-900 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                {work.geometry.type}
              </span>
            </div>
            <h2 className="mt-1.5 text-sm font-extrabold leading-snug text-white">
              {work.name}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-emerald-200/90">
              <MapPin className="h-3 w-3 text-amber-400" />
              <span>
                {lang === 'te' ? `${mandalMeta?.nameTe} (${mandalMeta?.nameEn})` : mandalMeta?.nameEn} ·{' '}
                {lang === 'te' ? deptMeta?.nameTe : deptMeta?.nameEn}
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-emerald-200 hover:bg-emerald-900 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status & Quick Actions */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as WorkStatus);
              setDirty(true);
            }}
            className={`rounded-lg border px-2 py-1 text-[11px] font-bold focus:outline-none ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
          >
            {Object.values(STATUS_MAP).map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'te' ? s.labelTe : s.labelEn}
              </option>
            ))}
          </select>

          {delayDays > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
              <Clock className="h-3 w-3" />
              {delayDays} {t.daysLabel} {t.delayDays}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-emerald-100">
              <CheckCircle2 className="h-3 w-3" />
              {t.onTrack}
            </span>
          )}
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Financial Progress */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-950">
              <IndianRupee className="h-3.5 w-3.5 text-amber-600" />
              {t.financialProgress}
            </h3>
            <span className="font-mono text-sm font-extrabold text-emerald-950">
              {financialPct}%
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-300"
              style={{ width: `${Math.min(100, financialPct)}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white p-2 border border-slate-200">
              <div className="text-[10px] font-semibold text-slate-500">{t.sanctionedCost}</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">
                {formatLakhs(work.sanctionedCostLakhs)}
              </div>
            </div>
            <div className="rounded-lg bg-white p-2 border border-slate-200">
              <div className="text-[10px] font-semibold text-slate-500">{t.expenditure}</div>
              <input
                type="number"
                step="0.1"
                value={expenditure}
                onChange={(e) => {
                  setExpenditure(Math.max(0, Number(e.target.value) || 0));
                  setDirty(true);
                }}
                className="mt-0.5 w-full rounded border border-slate-200 px-1 py-0.5 text-center font-mono text-xs font-bold text-emerald-800 focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div className="rounded-lg bg-white p-2 border border-slate-200">
              <div className="text-[10px] font-semibold text-slate-500">{t.balance}</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-slate-700">
                {formatLakhs(remainingLakhs)}
              </div>
            </div>
          </div>
        </section>

        {/* Physical Progress & Stage-Wise */}
        <section className="rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
              {t.physicalProgress}
            </h3>
            <span className="font-mono text-sm font-extrabold text-emerald-800">
              {physicalPct}%
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-900 to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.min(100, physicalPct)}%` }}
            />
          </div>

          <h4 className="mt-3.5 text-[11px] font-bold text-slate-600">{t.stageWiseTitle}</h4>
          <div className="mt-2 space-y-2.5">
            {[
              { label: t.stageEarthwork, val: earthwork, key: 'earthwork' as const, set: setEarthwork },
              { label: t.stageWbm, val: wbm, key: 'wbmGsb' as const, set: setWbm },
              { label: t.stageBt, val: bt, key: 'btCc' as const, set: setBt },
              { label: t.stageFinishing, val: finishing, key: 'finishing' as const, set: setFinishing },
            ].map((st) => (
              <div key={st.key}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">{st.label}</span>
                  <span className="font-mono font-bold text-emerald-900">{st.val}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={st.val}
                  onChange={(e) => handleStageChange(st.set, Number(e.target.value), st.key)}
                  className="asr-range mt-1 w-full"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Doli Gap Metrics (Always visible for Doli or Point Habitations, or when road/phc layers exist) */}
        {(work.layerType === 'doli_habitation' ||
          gapMetrics.nearestRoadKm !== null ||
          gapMetrics.nearestPhcKm !== null) && (
          <section className="rounded-xl border border-red-200 bg-red-50/50 p-3.5">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-red-900">
              <Route className="h-3.5 w-3.5 text-red-600" />
              {t.gapAnalysisTitle}
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-red-100 bg-white p-2">
                <div className="text-[10px] font-semibold text-slate-500">{t.nearestRoad}</div>
                {gapMetrics.nearestRoadKm !== null ? (
                  <>
                    <div className="mt-0.5 font-mono text-sm font-extrabold text-slate-900">
                      {gapMetrics.nearestRoadKm.toFixed(2)} km
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        gapMetrics.isWithin5kmRoad ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {gapMetrics.isWithin5kmRoad ? t.within5km : t.outside5km}
                    </div>
                  </>
                ) : (
                  <div className="mt-0.5 text-[11px] text-slate-400">{t.noRoadLoaded}</div>
                )}
              </div>
              <div className="rounded-lg border border-red-100 bg-white p-2">
                <div className="text-[10px] font-semibold text-slate-500">{t.nearestPhc}</div>
                {gapMetrics.nearestPhcKm !== null ? (
                  <>
                    <div className="mt-0.5 font-mono text-sm font-extrabold text-slate-900">
                      {gapMetrics.nearestPhcKm.toFixed(2)} km
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        gapMetrics.isWithin5kmPhc ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {gapMetrics.isWithin5kmPhc ? t.within5km : t.outside5km}
                    </div>
                  </>
                ) : (
                  <div className="mt-0.5 text-[11px] text-slate-400">{t.noPhcLoaded}</div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Stakeholders */}
        <section className="rounded-xl border border-slate-200 bg-white p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-950">
            <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
            {t.stakeholdersTitle}
          </h3>
          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div className="col-span-2">
              <dt className="text-[10px] font-semibold text-slate-500">{t.contractor}</dt>
              <dd className="font-semibold text-slate-900">
                {work.contractorName || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-slate-500">{t.license}</dt>
              <dd className="font-mono text-[11px] text-slate-800">{work.contractorLicense || '—'}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-slate-500">{t.contact}</dt>
              <dd className="flex items-center gap-1 font-mono text-[11px] text-slate-800">
                <input value={contractorContact} onChange={(e) => { setContractorContact(e.target.value); setDirty(true); }} placeholder="Contractor phone" className="w-full rounded border border-slate-200 px-1.5 py-1" />
                {contractorContact && <a href={`tel:${contractorContact.replace(/[^+\d]/g, '')}`} aria-label="Call contractor" className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-1 font-bold text-emerald-900"><Phone className="h-3 w-3" /> Call contractor</a>}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-slate-500">{t.deeLabel}</dt>
              <dd className="font-medium text-slate-800">{work.deeName || '—'}</dd>
              <dd><input aria-label="DEE phone" value={deeContact} onChange={(e) => { setDeeContact(e.target.value); setDirty(true); }} placeholder="DEE phone" className="mt-1 w-full rounded border border-slate-200 px-1.5 py-1" />{deeContact && <a href={`tel:${deeContact.replace(/[^+\d]/g, '')}`} className="mt-1 inline-flex items-center gap-1 rounded-md bg-cyan-100 px-2 py-1 font-bold text-cyan-900"><Phone className="h-3 w-3" /> Call DEE</a>}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold text-slate-500">{t.aeLabel}</dt>
              <dd className="font-medium text-slate-800">{work.aeName || '—'}</dd>
              <dd><input aria-label="Engineering assistant phone" value={aeContact} onChange={(e) => { setAeContact(e.target.value); setDirty(true); }} placeholder="Engineering assistant phone" className="mt-1 w-full rounded border border-slate-200 px-1.5 py-1" />{aeContact && <a href={`tel:${aeContact.replace(/[^+\d]/g, '')}`} className="mt-1 inline-flex items-center gap-1 rounded-md bg-cyan-100 px-2 py-1 font-bold text-cyan-900"><Phone className="h-3 w-3" /> Call engineering assistant</a>}</dd>
            </div>
          </dl>
        </section>

        {/* Timelines & Bottlenecks */}
        <section className="rounded-xl border border-slate-200 bg-white p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-950">
            <Calendar className="h-3.5 w-3.5 text-amber-600" />
            {t.timelinesTitle}
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-[10px] font-semibold text-slate-500">{t.agreementDate}</div>
              <div className="font-mono text-xs font-bold text-slate-800">
                {work.agreementDate || '—'}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-2">
              <div className="text-[10px] font-semibold text-slate-500">{t.targetDate}</div>
              <div className="font-mono text-xs font-bold text-slate-800">
                {work.targetDate || '—'}
              </div>
            </div>
          </div>

          <h4 className="mt-3 text-[11px] font-bold text-slate-600">{t.bottlenecksTitle}</h4>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {BOTTLENECK_TAGS.map((tag) => {
              const active = bottlenecks.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-red-400'
                  }`}
                >
                  {lang === 'te' ? tag.labelTe : tag.labelEn}
                </button>
              );
            })}
          </div>
        </section>

        {/* Geotagged Weekly Photos & AI Verification */}
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-950">
            <Camera className="h-3.5 w-3.5 text-emerald-700" />
            {t.photosTitle}
          </h3>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {[
              { label: t.prevWeekPhoto, photo: work.previousPhoto, slot: 'previous' as const },
              { label: t.currWeekPhoto, photo: work.currentPhoto, slot: 'current' as const },
            ].map((item) => (
              <div key={item.slot} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="flex items-center justify-between bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700">
                  <span>{item.label}</span>
                  <button
                    onClick={() => onOpenCamera(work, item.slot)}
                    className="text-emerald-800 hover:underline cursor-pointer"
                  >
                    <Camera className="h-3 w-3" />
                  </button>
                </div>
                {item.photo ? (
                  <img
                    src={item.photo.dataUrl}
                    alt={item.label}
                    className="h-24 w-full object-cover"
                  />
                ) : (
                  <button
                    onClick={() => onOpenCamera(work, item.slot)}
                    className="flex h-24 w-full flex-col items-center justify-center gap-1 text-[10px] font-medium text-slate-400 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                    <span>{t.noPhotoYet}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {(work.evidencePhotos?.length ?? 0) > 0 && (
            <div className="mt-3 border-t border-emerald-200 pt-3">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold text-emerald-950">
                <span>Additional captured evidence</span><span>{work.evidencePhotos?.length}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {work.evidencePhotos?.map((photo) => (
                  <a key={photo.id} href={photo.dataUrl} target="_blank" rel="noreferrer" className="overflow-hidden rounded-md border border-emerald-200" title={`${photo.capturedAtIst} · ${photo.latitude.toFixed(5)}, ${photo.longitude.toFixed(5)}`}>
                    <img src={photo.dataUrl} alt={`Live evidence captured ${photo.capturedAtIst}`} className="h-20 w-full object-cover" />
                    <span className="block truncate px-1 py-0.5 text-[9px] text-slate-600">{photo.capturedAtIst}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {work.aiReport && (
            <div
              className={`mt-2.5 rounded-lg border p-2.5 text-[11px] ${
                work.aiReport.isAnomalyStalled
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-emerald-300 bg-white text-emerald-950'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1">
                  {work.aiReport.isAnomalyStalled ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  AI: {work.aiReport.structuralChangeScore}%
                </span>
                <span className="text-[10px]">
                  {work.aiReport.gpsProximityVerified ? t.gpsVerified : t.gpsMismatch}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] opacity-85">
                {lang === 'te' ? work.aiReport.detectedTransitionTe : work.aiReport.detectedTransitionEn}
              </p>
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => onOpenCamera(work, 'current')}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-950 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{t.capturePhotoBtn}</span>
            </button>
            <button
              onClick={() => onOpenCamera(work, 'evidence')}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-cyan-700 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-950 hover:bg-cyan-100 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Capture additional geotagged photo</span>
            </button>
            <button
              onClick={() => onOpenAiCompare(work)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
            >
              <ScanEye className="h-3.5 w-3.5" />
              <span>{t.aiCompareBtn}</span>
            </button>
          </div>
        </section>

        {/* Metadata */}
        <section className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 space-y-1">
          <div className="flex justify-between">
            <span>Coordinates</span>
            <span className="font-mono">
              {work.centroid[0].toFixed(5)}° N, {work.centroid[1].toFixed(5)}° E
            </span>
          </div>
          {work.lengthKm !== undefined && (
            <div className="flex justify-between">
              <span>{t.lengthLabel}</span>
              <span className="font-mono">{work.lengthKm} km</span>
            </div>
          )}
          {work.population !== undefined && (
            <div className="flex justify-between">
              <span>{t.populationLabel}</span>
              <span className="font-mono">{work.population}</span>
            </div>
          )}
          {work.remarks && (
            <div className="pt-1 border-t border-slate-200">
              <span className="font-semibold">{t.remarksLabel}:</span> {work.remarks}
            </div>
          )}
          {work.sourceFile && (
            <div className="text-[10px] text-slate-400">Source: {work.sourceFile}</div>
          )}
        </section>
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3">
        <button
          onClick={() => {
            if (window.confirm(`Delete ${work.id}?`)) {
              onDeleteWork(work.id);
              onClose();
            }
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t.deleteWork}</span>
        </button>

        <button
          onClick={handleSave}
          disabled={!dirty}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-950 px-4 py-2 text-xs font-bold text-amber-300 transition hover:bg-emerald-900 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{t.saveChanges}</span>
        </button>
      </div>
    </div>
  );
};
