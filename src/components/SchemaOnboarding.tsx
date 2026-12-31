import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MapPin,
  Plus,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { ASR_MANDALS, SCHEMA_FIELDS } from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type { Language } from '../types/atlas';
import {
  downloadBlankCsvTemplate,
  downloadBlankGeoJsonTemplate,
} from '../utils/export';

interface SchemaOnboardingProps {
  t: TranslationDict;
  lang: Language;
  compact?: boolean;
  onFileSelected: (file: File) => void;
  onOpenFieldEntry: () => void;
}

export const SchemaOnboarding: React.FC<SchemaOnboardingProps> = ({
  t,
  lang,
  compact = false,
  onFileSelected,
  onOpenFieldEntry,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    if (inputRef.current) inputRef.current.value = '';
  };

  if (compact) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 p-5 backdrop-blur-md shadow-2xl transition ${
          dragging
            ? 'border-amber-400 bg-emerald-950/95 text-white'
            : 'border-amber-400/50 bg-emerald-950/92 text-white'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-emerald-950">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Real-Dataset Policy
              </span>
              <span className="text-[11px] text-emerald-200/80">
                18.0833° N, 82.6667° E
              </span>
            </div>
            <h2 className="mt-1 text-base font-extrabold leading-snug text-white">
              {t.onboardingTitle}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-emerald-100/80">
              {t.onboardingSubtitle}
            </p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".kml,.kmz,.geojson,.csv,.json"
          onChange={handleChange}
          className="hidden"
        />

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => inputRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-emerald-950 shadow transition hover:bg-amber-300 cursor-pointer"
          >
            <UploadCloud className="h-4 w-4" />
            <span>{t.onboardingBrowse}</span>
          </button>
          <button
            onClick={onOpenFieldEntry}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/60 bg-emerald-800/80 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{t.onboardingFieldBtn}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-800 pt-2.5 text-[11px] text-emerald-200/85">
          <div className="flex flex-wrap items-center gap-1.5">
            {['.KML', '.KMZ', '.GeoJSON', '.CSV', '.JSON'].map((ext) => (
              <span
                key={ext}
                className="rounded border border-emerald-700 bg-emerald-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300"
              >
                {ext}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={downloadBlankCsvTemplate}
              className="flex items-center gap-1 text-amber-300 hover:underline cursor-pointer"
            >
              <Download className="h-3 w-3" /> CSV
            </button>
            <button
              onClick={downloadBlankGeoJsonTemplate}
              className="flex items-center gap-1 text-amber-300 hover:underline cursor-pointer"
            >
              <Download className="h-3 w-3" /> GeoJSON
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <div className="overflow-hidden rounded-2xl border border-emerald-900/15 bg-white shadow-sm">
        <div className="bg-emerald-950 px-6 py-5 text-white">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Strict Real-Dataset Policy
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-900 px-2.5 py-0.5 text-[11px] text-emerald-200">
              <MapPin className="h-3 w-3" />
              {ASR_MANDALS.length} ASR Agency Mandals Ready
            </span>
          </div>
          <h2 className="mt-2.5 text-xl font-extrabold sm:text-2xl">{t.onboardingTitle}</h2>
          <p className="mt-1.5 max-w-3xl text-sm text-emerald-100/85">{t.onboardingSubtitle}</p>
        </div>

        <div className="p-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition cursor-pointer ${
              dragging
                ? 'border-amber-500 bg-amber-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-emerald-700 hover:bg-emerald-50/40'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".kml,.kmz,.geojson,.csv,.json"
              onChange={handleChange}
              className="hidden"
            />
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-950 text-amber-400 shadow">
              <UploadCloud className="h-7 w-7" />
            </div>
            <p className="mt-3 text-sm font-bold text-slate-800">{t.onboardingDrop}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {['.kml', '.kmz', '.geojson', '.csv', '.json'].map((ext) => (
                <span
                  key={ext}
                  className="rounded-md bg-emerald-950/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-950"
                >
                  {ext}
                </span>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="flex items-center gap-2 rounded-xl bg-emerald-950 px-5 py-2.5 text-sm font-bold text-amber-300 shadow transition hover:bg-emerald-900 cursor-pointer"
              >
                <UploadCloud className="h-4 w-4" />
                {t.onboardingBrowse}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenFieldEntry();
                }}
                className="flex items-center gap-2 rounded-xl border border-emerald-700 bg-white px-5 py-2.5 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {t.onboardingFieldBtn}
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                <FileSpreadsheet className="h-4 w-4 text-amber-600" />
                {t.onboardingSupportedTitle}
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  KML / KMZ (Google Earth / GIS Placemarks, LineStrings, Polygons, ExtendedData)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  GeoJSON FeatureCollections with automatic Point / Line / Polygon symbology
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  CSV / JSON spreadsheets with instant auto-detected Schema Mapper
                </li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={downloadBlankCsvTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-900 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t.onboardingTemplateCsv}
                </button>
                <button
                  onClick={downloadBlankGeoJsonTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-900 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t.onboardingTemplateGeojson}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                {t.onboardingSchemaTitle}
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {SCHEMA_FIELDS.slice(0, 18).map((f) => (
                  <span
                    key={f.key}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      f.required
                        ? 'border-amber-400 bg-amber-50 text-emerald-950 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {lang === 'te' ? f.labelTe : f.labelEn}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
