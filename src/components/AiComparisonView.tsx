import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Columns2,
  Layers,
  Loader2,
  MapPinCheck,
  MapPinOff,
  Save,
  ScanEye,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { TranslationDict } from '../i18n/translations';
import type {
  AIVerificationReport,
  EngineeringWork,
  Language,
} from '../types/atlas';
import { analyzePhotoPair } from '../utils/cvEngine';

interface AiComparisonViewProps {
  works: EngineeringWork[];
  initialWorkId: string | null;
  t: TranslationDict;
  lang: Language;
  onOpenCamera: (work: EngineeringWork, slot: 'current' | 'previous') => void;
  onSaveReport: (workId: string, report: AIVerificationReport) => void;
}

export const AiComparisonView: React.FC<AiComparisonViewProps> = ({
  works,
  initialWorkId,
  t,
  lang,
  onOpenCamera,
  onSaveReport,
}) => {
  const [selectedId, setSelectedId] = useState<string>(initialWorkId ?? works[0]?.id ?? '');
  const [mode, setMode] = useState<'side-by-side' | 'slider'>('slider');
  const [sliderPos, setSliderPos] = useState(50);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.55);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<AIVerificationReport | null>(null);

  useEffect(() => {
    if (initialWorkId) setSelectedId(initialWorkId);
    else if (!selectedId && works.length > 0) setSelectedId(works[0].id);
  }, [initialWorkId, works, selectedId]);

  const work = works.find((w) => w.id === selectedId) ?? null;
  const prevPhoto = work?.previousPhoto ?? null;
  const currPhoto = work?.currentPhoto ?? null;

  const runAnalysis = async () => {
    if (!work || !prevPhoto || !currPhoto) return;
    setAnalyzing(true);
    setError('');
    try {
      const res = await analyzePhotoPair(prevPhoto, currPhoto, work.centroid);
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (work && prevPhoto && currPhoto) {
      if (work.aiReport) {
        setReport(work.aiReport);
      } else {
        void runAnalysis();
      }
    } else {
      setReport(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work?.id, prevPhoto?.id, currPhoto?.id]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      {/* Header & Work Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-900/15 bg-white p-4 shadow-xs">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-950 text-amber-400">
              <ScanEye className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-emerald-950 sm:text-lg">
                {t.compareTitle}
              </h2>
              <p className="text-xs text-slate-600">{t.compareSubtitle}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[240px]">
            <label className="sr-only">{t.selectWorkLabel}</label>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-700 focus:outline-none"
            >
              {works.length === 0 && <option value="">— No works imported —</option>}
              {works.map((w) => {
                const count = (w.previousPhoto ? 1 : 0) + (w.currentPhoto ? 1 : 0);
                return (
                  <option key={w.id} value={w.id}>
                    {w.id} · {w.name} ({count}/2 {t.photosCountLabel})
                  </option>
                );
              })}
            </select>
          </div>
          {work && prevPhoto && currPhoto && (
            <>
              <button
                onClick={() => void runAnalysis()}
                disabled={analyzing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
              >
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>{t.runAnalysisBtn}</span>
              </button>
              {report && (
                <button
                  onClick={() => onSaveReport(work.id, report)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-950 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t.saveReportBtn}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Empty State when no work or missing photos */}
      {!work || !prevPhoto || !currPhoto ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-950 text-amber-400">
            <Camera className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-extrabold text-emerald-950">
            {t.missingPhotosTitle}
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-600">
            {t.missingPhotosDesc}
          </p>

          {work ? (
            <div className="mt-6 grid mx-auto max-w-2xl gap-4 sm:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">
                  {t.prevWeekPhoto}
                </div>
                {prevPhoto ? (
                  <img src={prevPhoto.dataUrl} alt="Previous week" className="h-44 w-full object-cover" />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-2 p-4">
                    <span className="text-xs text-slate-500">{t.noPhotoYet}</span>
                    <button
                      onClick={() => onOpenCamera(work, 'previous')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-950 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{t.captureBaselineBtn}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="bg-emerald-950 px-3 py-1.5 text-xs font-bold text-amber-300">
                  {t.currWeekPhoto}
                </div>
                {currPhoto ? (
                  <img src={currPhoto.dataUrl} alt="Current week" className="h-44 w-full object-cover" />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-2 p-4">
                    <span className="text-xs text-slate-500">{t.noPhotoYet}</span>
                    <button
                      onClick={() => onOpenCamera(work, 'current')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-emerald-950 hover:bg-amber-300 cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{t.captureCurrentBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs font-semibold text-amber-700">
              Import a district dataset or add a Field Engineer entry first.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-12">
          {/* Left: Visual Comparison Viewer */}
          <div className="space-y-3 xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setMode('slider')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    mode === 'slider' ? 'bg-emerald-950 text-amber-300' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{t.viewSplitSlider}</span>
                </button>
                <button
                  onClick={() => setMode('side-by-side')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    mode === 'side-by-side' ? 'bg-emerald-950 text-amber-300' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  <span>{t.viewSideBySide}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={showHeatmap}
                    onChange={(e) => setShowHeatmap(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <Layers className="h-3.5 w-3.5 text-amber-600" />
                  <span>{t.heatmapToggle}</span>
                </label>
                {showHeatmap && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-500">
                      {Math.round(heatmapOpacity * 100)}%
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={heatmapOpacity}
                      onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                      className="asr-range w-20"
                    />
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Split-Slider View */}
            {mode === 'slider' ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-lg">
                <div className="relative aspect-[4/3] w-full select-none overflow-hidden">
                  {/* Base layer: Current Week */}
                  <img
                    src={currPhoto.dataUrl}
                    alt="Current Week"
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                  {/* Optional Heatmap overlay */}
                  {showHeatmap && report?.heatmapDataUrl && (
                    <img
                      src={report.heatmapDataUrl}
                      alt="Structural change heatmap"
                      style={{ opacity: heatmapOpacity }}
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    />
                  )}
                  {/* Clipped layer: Previous Week */}
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                  >
                    <img
                      src={prevPhoto.dataUrl}
                      alt="Previous Week"
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                  </div>

                  {/* Divider line */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                    style={{ left: `${sliderPos}%` }}
                  >
                    <div className="absolute top-1/2 -left-3.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border-2 border-amber-400 bg-emerald-950 text-[10px] font-bold text-amber-300 shadow">
                      ↔
                    </div>
                  </div>

                  {/* Badges */}
                  <span className="absolute top-3 left-3 rounded-md bg-slate-950/80 px-2 py-1 text-[10px] font-extrabold text-white">
                    {t.prevWeekPhoto}
                  </span>
                  <span className="absolute top-3 right-3 rounded-md bg-emerald-950/90 px-2 py-1 text-[10px] font-extrabold text-amber-300">
                    {t.currWeekPhoto}
                  </span>

                  {/* Invisible full-area range slider for smooth drag */}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderPos}
                    onChange={(e) => setSliderPos(Number(e.target.value))}
                    aria-label="Compare split slider"
                    className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                  />
                </div>
                <div className="flex items-center justify-between bg-emerald-950 px-4 py-2 text-[10px] text-emerald-100">
                  <span>{t.prevWeekPhoto}: {prevPhoto.capturedAtIst}</span>
                  <span>{t.currWeekPhoto}: {currPhoto.capturedAtIst}</span>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                  <div className="bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-white">
                    {t.prevWeekPhoto} · {prevPhoto.capturedAtIst}
                  </div>
                  <img src={prevPhoto.dataUrl} alt="Previous" className="aspect-[4/3] w-full object-contain" />
                </div>
                <div className="relative overflow-hidden rounded-2xl border border-amber-400/60 bg-slate-950">
                  <div className="bg-emerald-950 px-3 py-1.5 text-[11px] font-bold text-amber-300">
                    {t.currWeekPhoto} · {currPhoto.capturedAtIst}
                  </div>
                  <div className="relative">
                    <img src={currPhoto.dataUrl} alt="Current" className="aspect-[4/3] w-full object-contain" />
                    {showHeatmap && report?.heatmapDataUrl && (
                      <img
                        src={report.heatmapDataUrl}
                        alt="Heatmap"
                        style={{ opacity: heatmapOpacity }}
                        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Quick recapture links */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => onOpenCamera(work, 'previous')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Re-capture {t.prevWeekPhoto}</span>
              </button>
              <button
                onClick={() => onOpenCamera(work, 'current')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Re-capture {t.currWeekPhoto}</span>
              </button>
            </div>
          </div>

          {/* Right: Automated AI Verification Report */}
          <div className="space-y-4 xl:col-span-5">
            {analyzing ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12">
                <Loader2 className="h-9 w-9 animate-spin text-amber-500" />
                <p className="mt-3 text-xs font-bold text-emerald-950">
                  Running pixel-matrix & Sobel CV analysis…
                </p>
              </div>
            ) : report ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-emerald-950">
                      {t.aiReportTitle}
                    </h3>
                    <p className="font-mono text-[10px] text-slate-500">{report.analyzedAtIst}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                      report.isAnomalyStalled
                        ? 'bg-red-100 text-red-800 border border-red-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    }`}
                  >
                    {report.isAnomalyStalled ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                        <span>{t.anomalyStalled}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{t.normalProgress}</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Hero Structural Change Score */}
                <div className="rounded-xl bg-emerald-950 p-4 text-white">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-emerald-200">
                      {t.structuralChangeScore}
                    </span>
                    <span className="font-mono text-3xl font-extrabold text-amber-400">
                      {report.structuralChangeScore}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-emerald-900">
                    <div
                      className={`h-full rounded-full transition-all ${
                        report.isAnomalyStalled ? 'bg-red-500' : 'bg-amber-400'
                      }`}
                      style={{ width: `${Math.min(100, report.structuralChangeScore)}%` }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[10px]">
                    <div className="rounded-lg bg-emerald-900/90 p-2">
                      <div className="text-emerald-200">{t.edgeDensityDelta}</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-white">
                        {report.edgeDensityDelta}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-900/90 p-2">
                      <div className="text-emerald-200">{t.materialShiftScore}</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-white">
                        {report.colorMaterialShiftScore}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-emerald-900/90 p-2">
                      <div className="text-emerald-200">{t.pixelDiffScore}</div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-white">
                        {report.pixelDiffScore}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* Detected Stage Transition */}
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                    {t.detectedTransition}
                  </div>
                  <p className="mt-1 text-xs font-bold text-emerald-950">
                    {lang === 'te' ? report.detectedTransitionTe : report.detectedTransitionEn}
                  </p>
                </div>

                {/* GPS Proximity Verification */}
                <div
                  className={`rounded-xl border p-3.5 ${
                    report.gpsProximityVerified
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-red-300 bg-red-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      {report.gpsProximityVerified ? (
                        <MapPinCheck className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <MapPinOff className="h-4 w-4 text-red-600" />
                      )}
                      {t.gpsProximityTitle}
                    </h4>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        report.gpsProximityVerified
                          ? 'bg-emerald-700 text-white'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {report.gpsProximityVerified ? t.gpsVerified : t.gpsMismatch}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white p-2 border border-slate-200">
                      <div className="text-[10px] text-slate-500">{t.gpsPhotoDelta}</div>
                      <div className="font-mono font-bold text-slate-900">
                        {report.gpsDistanceBetweenPhotosM !== null
                          ? `${report.gpsDistanceBetweenPhotosM} m`
                          : 'N/A'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white p-2 border border-slate-200">
                      <div className="text-[10px] text-slate-500">{t.gpsSiteDelta}</div>
                      <div className="font-mono font-bold text-slate-900">
                        {report.gpsDistanceFromWorkM !== null
                          ? `${report.gpsDistanceFromWorkM} m`
                          : 'N/A'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Material Composition Breakdown */}
                <div>
                  <h4 className="mb-2 text-xs font-extrabold text-emerald-950">
                    {t.materialBreakdownTitle}
                  </h4>
                  <div className="space-y-2 text-[11px]">
                    {[
                      {
                        label: t.matLaterite,
                        prev: report.prevMaterials.lateriteEarthPct,
                        curr: report.currMaterials.lateriteEarthPct,
                        color: '#b45309',
                      },
                      {
                        label: t.matWbm,
                        prev: report.prevMaterials.granularWbmPct,
                        curr: report.currMaterials.granularWbmPct,
                        color: '#78716c',
                      },
                      {
                        label: t.matConcrete,
                        prev: report.prevMaterials.concreteCcPct,
                        curr: report.currMaterials.concreteCcPct,
                        color: '#94a3b8',
                      },
                      {
                        label: t.matBituminous,
                        prev: report.prevMaterials.bituminousBtPct,
                        curr: report.currMaterials.bituminousBtPct,
                        color: '#0f172a',
                      },
                      {
                        label: t.matVegetation,
                        prev: report.prevMaterials.vegetationPct,
                        curr: report.currMaterials.vegetationPct,
                        color: '#16a34a',
                      },
                    ].map((row) => {
                      const delta = Number((row.curr - row.prev).toFixed(1));
                      return (
                        <div key={row.label} className="space-y-0.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-700">{row.label}</span>
                            <span className="font-mono text-[10px]">
                              {t.prevLabel} {row.prev}% → <strong>{row.curr}%</strong>{' '}
                              <span
                                className={
                                  delta > 0
                                    ? 'text-emerald-700'
                                    : delta < 0
                                      ? 'text-red-600'
                                      : 'text-slate-400'
                                }
                              >
                                ({delta >= 0 ? '+' : ''}
                                {delta}%)
                              </span>
                            </span>
                          </div>
                          <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              style={{ width: `${Math.min(100, row.curr)}%`, background: row.color }}
                              className="h-full rounded-full transition-all"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
