import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  ASR_DEPARTMENTS,
  ASR_MANDALS,
  LAYER_META,
  SCHEMA_FIELDS,
} from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type {
  DepartmentId,
  EngineeringWork,
  Language,
  LayerType,
  MandalId,
  ParsedDatasetFile,
  SchemaFieldKey,
  SchemaMapping,
} from '../types/atlas';
import {
  buildAutoSchemaMapping,
  convertRecordsToWorks,
  parseDatasetFile,
} from '../utils/ingestion';

interface DatasetImportModalProps {
  open: boolean;
  initialFile?: File | null;
  t: TranslationDict;
  lang: Language;
  existingCount: number;
  onClose: () => void;
  onImportComplete: (works: EngineeringWork[], mode: 'replace' | 'append', fileName: string) => void;
}

export const DatasetImportModal: React.FC<DatasetImportModalProps> = ({
  open,
  initialFile,
  t,
  lang,
  existingCount,
  onClose,
  onImportComplete,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState<ParsedDatasetFile | null>(null);
  const [mapping, setMapping] = useState<SchemaMapping | null>(null);
  const [mode, setMode] = useState<'replace' | 'append'>(existingCount > 0 ? 'append' : 'replace');
  const [fallbackMandal, setFallbackMandal] = useState<MandalId>('Paderu');
  const [fallbackDept, setFallbackDept] = useState<DepartmentId>('TW Engg');
  const [fallbackLayer, setFallbackLayer] = useState<LayerType>('road');
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file: File) => {
    setError('');
    setParsing(true);
    try {
      const result = await parseDatasetFile(file);
      if (result.records.length === 0) {
        throw new Error('The uploaded file contains 0 records.');
      }
      setParsed(result);
      setMapping(buildAutoSchemaMapping(result.columns));
    } catch (err) {
      setParsed(null);
      setMapping(null);
      setError(err instanceof Error ? err.message : t.parseError);
    } finally {
      setParsing(false);
    }
  };

  useEffect(() => {
    if (open && initialFile) {
      void handleFile(initialFile);
    }
    if (!open) {
      setError('');
      setParsing(false);
      setParsed(null);
      setMapping(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  if (!open) return null;

  const updateMap = (key: SchemaFieldKey, val: string) => {
    setMapping((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleConfirm = () => {
    if (!parsed || !mapping) return;
    const works = convertRecordsToWorks(parsed.records, mapping, {
      fallbackMandal,
      fallbackDepartment: fallbackDept,
      fallbackLayer,
      sourceFile: parsed.fileName,
      sourceFormat: parsed.format,
    });
    onImportComplete(works, mode, parsed.fileName);
    onClose();
  };

  const previewRows = parsed ? parsed.records.slice(0, 5) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-emerald-900/20 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-emerald-950 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-emerald-950">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold sm:text-base">{t.importModalTitle}</h2>
              <p className="text-[11px] text-emerald-200/85">
                {parsed ? t.importStepMap : t.importStepUpload} · .KML / .KMZ / .GeoJSON / .CSV / .JSON
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-emerald-200 hover:bg-emerald-900 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {parsing && (
            <div className="flex flex-col items-center justify-center py-16 text-emerald-950">
              <Loader2 className="h-9 w-9 animate-spin text-amber-500" />
              <p className="mt-3 text-sm font-semibold">{t.parsingFile}</p>
            </div>
          )}

          {!parsing && !parsed && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition cursor-pointer ${
                dragging
                  ? 'border-amber-500 bg-amber-50'
                  : 'border-slate-300 bg-slate-50 hover:border-emerald-700 hover:bg-emerald-50/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".kml,.kmz,.geojson,.csv,.json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
                className="hidden"
              />
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-950 text-amber-400 shadow">
                <UploadCloud className="h-8 w-8" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-800">{t.onboardingDrop}</p>
              <p className="mt-1 text-xs text-slate-500">
                Supports Tribal Welfare Engineering KML/KMZ exports, PMGSY/R&B GeoJSON, and e-Pragathi / JJM CSV sheets.
              </p>
              <button
                type="button"
                className="mt-5 rounded-xl bg-emerald-950 px-5 py-2.5 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
              >
                {t.onboardingBrowse}
              </button>
            </div>
          )}

          {!parsing && parsed && mapping && (
            <div className="space-y-5">
              {/* Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-6 w-6 text-emerald-700" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-emerald-950">{parsed.fileName}</span>
                      <span className="rounded bg-emerald-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        {parsed.format}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800">
                      {t.rowsDetected}: <strong>{parsed.records.length}</strong> · {t.geomDetected}:{' '}
                      <strong>{parsed.hasGeometriesCount}</strong> · Columns: <strong>{parsed.columns.length}</strong>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setParsed(null);
                    setMapping(null);
                  }}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                >
                  Change File
                </button>
              </div>

              {/* Mode & Fallbacks */}
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    {t.importModeLabel}
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as 'replace' | 'append')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="replace">{t.modeReplace}</option>
                    <option value="append">{t.modeAppend}</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    {t.defaultMandalFallback}
                  </label>
                  <select
                    value={fallbackMandal}
                    onChange={(e) => setFallbackMandal(e.target.value as MandalId)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
                  >
                    {ASR_MANDALS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {lang === 'te' ? `${m.nameTe} (${m.nameEn})` : m.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    {t.defaultDeptFallback}
                  </label>
                  <select
                    value={fallbackDept}
                    onChange={(e) => setFallbackDept(e.target.value as DepartmentId)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
                  >
                    {ASR_DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {lang === 'te' ? d.nameTe : d.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    {t.defaultLayerFallback}
                  </label>
                  <select
                    value={fallbackLayer}
                    onChange={(e) => setFallbackLayer(e.target.value as LayerType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
                  >
                    {LAYER_META.map((l) => (
                      <option key={l.id} value={l.id}>
                        {lang === 'te' ? l.labelTe : l.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Schema Mapper Grid */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    {t.autoMappedNote}
                  </p>
                  <span className="text-[11px] text-slate-500">{t.noValidCoords}</span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {SCHEMA_FIELDS.map((field) => {
                    const mappedVal = mapping[field.key];
                    return (
                      <div
                        key={field.key}
                        className={`rounded-lg border p-2.5 ${
                          mappedVal
                            ? 'border-emerald-300 bg-emerald-50/50'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <label className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                          <span>
                            {lang === 'te' ? field.labelTe : field.labelEn}
                            {field.required && <span className="ml-0.5 text-red-500">*</span>}
                          </span>
                          {mappedVal && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                        </label>
                        <select
                          value={mappedVal}
                          onChange={(e) => updateMap(field.key, e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-emerald-700 focus:outline-none"
                        >
                          <option value="">— Unmapped / Default —</option>
                          {parsed.columns.map((col) => (
                            <option key={col} value={col}>
                              {col}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preview Table */}
              <div>
                <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  {t.previewTitle}
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-[11px] font-bold text-slate-600">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Geometry</th>
                        {parsed.columns.slice(0, 7).map((c) => (
                          <th key={c} className="max-w-[160px] truncate px-3 py-2">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((rec) => (
                        <tr key={rec.index} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-slate-500">{rec.index + 1}</td>
                          <td className="px-3 py-2">
                            <span className="rounded bg-emerald-950/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-950">
                              {rec.geometry?.type ?? 'Lat/Lng'}
                            </span>
                          </td>
                          {parsed.columns.slice(0, 7).map((c) => (
                            <td key={c} className="max-w-[160px] truncate px-3 py-2 text-slate-700">
                              {String(rec.properties[c] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            disabled={!parsed || !mapping || parsing}
            onClick={handleConfirm}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-950 px-5 py-2 text-xs font-bold text-amber-300 transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <span>
              {t.confirmImportBtn} {parsed ? `(${parsed.records.length})` : ''}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
