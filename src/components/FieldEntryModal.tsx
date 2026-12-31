import React, { useState } from 'react';
import { Crosshair, Loader2, MapPinPlus, X } from 'lucide-react';
import {
  ASR_DEPARTMENTS,
  ASR_MANDALS,
  BOTTLENECK_TAGS,
  LAYER_META,
  MANDAL_MAP,
  WORK_STATUSES,
} from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type {
  BottleneckTag,
  DepartmentId,
  EngineeringWork,
  GeoJSONGeometry,
  Language,
  LayerType,
  MandalId,
  WorkStatus,
} from '../types/atlas';
import { computeCentroid, computeLineLengthKm } from '../utils/geo';

interface FieldEntryModalProps {
  open: boolean;
  t: TranslationDict;
  lang: Language;
  onClose: () => void;
  onAddWork: (work: EngineeringWork) => void;
}

export const FieldEntryModal: React.FC<FieldEntryModalProps> = ({
  open,
  t,
  lang,
  onClose,
  onAddWork,
}) => {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [mandal, setMandal] = useState<MandalId>('Paderu');
  const [department, setDepartment] = useState<DepartmentId>('TW Engg');
  const [status, setStatus] = useState<WorkStatus>('In Progress');
  const [layerType, setLayerType] = useState<LayerType>('road');
  const [geomKind, setGeomKind] = useState<'Point' | 'LineString'>('Point');
  const [lat, setLat] = useState<string>('18.0833');
  const [lng, setLng] = useState<string>('82.6667');
  const [endLat, setEndLat] = useState<string>('');
  const [endLng, setEndLng] = useState<string>('');
  const [sanctioned, setSanctioned] = useState<string>('');
  const [expenditure, setExpenditure] = useState<string>('');
  const [physicalPct, setPhysicalPct] = useState<string>('0');
  const [earthwork, setEarthwork] = useState<string>('0');
  const [wbm, setWbm] = useState<string>('0');
  const [bt, setBt] = useState<string>('0');
  const [finishing, setFinishing] = useState<string>('0');
  const [contractorName, setContractorName] = useState('');
  const [contractorLicense, setContractorLicense] = useState('');
  const [contractorContact, setContractorContact] = useState('');
  const [deeName, setDeeName] = useState('');
  const [deeContact, setDeeContact] = useState('');
  const [aeName, setAeName] = useState('');
  const [aeContact, setAeContact] = useState('');
  const [agreementDate, setAgreementDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [population, setPopulation] = useState('');
  const [remarks, setRemarks] = useState('');
  const [bottlenecks, setBottlenecks] = useState<BottleneckTag[]>([]);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const toggleBottleneck = (tag: BottleneckTag) => {
    setBottlenecks((prev) =>
      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
    );
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setError(t.gpsError);
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setError(t.gpsError);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleMandalChange = (next: MandalId) => {
    setMandal(next);
    const hq = MANDAL_MAP[next];
    if (hq) {
      setLat(hq.hqLat.toFixed(4));
      setLng(hq.hqLng.toFixed(4));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const la = Number(lat);
    const ln = Number(lng);
    if (!id.trim() || !name.trim() || !Number.isFinite(la) || !Number.isFinite(ln)) {
      setError(t.requiredError);
      return;
    }

    let geometry: GeoJSONGeometry;
    if (geomKind === 'LineString' && endLat.trim() && endLng.trim()) {
      const ela = Number(endLat);
      const eln = Number(endLng);
      geometry = {
        type: 'LineString',
        coordinates: [
          [ln, la],
          [Number.isFinite(eln) ? eln : ln + 0.01, Number.isFinite(ela) ? ela : la + 0.01],
        ],
      };
    } else {
      geometry = { type: 'Point', coordinates: [ln, la] };
    }

    const clamp = (v: string) => Math.max(0, Math.min(100, Number(v) || 0));
    const newWork: EngineeringWork = {
      id: id.trim(),
      name: name.trim(),
      mandal,
      department,
      status,
      layerType,
      geometry,
      centroid: computeCentroid(geometry),
      sanctionedCostLakhs: Math.max(0, Number(sanctioned) || 0),
      expenditureLakhs: Math.max(0, Number(expenditure) || 0),
      physicalPct: clamp(physicalPct),
      stages: {
        earthwork: clamp(earthwork),
        wbmGsb: clamp(wbm),
        btCc: clamp(bt),
        finishing: clamp(finishing),
      },
      contractorName: contractorName.trim(),
      contractorLicense: contractorLicense.trim(),
      contractorContact: contractorContact.trim(),
      deeName: deeName.trim(),
      deeContact: deeContact.trim(),
      aeName: aeName.trim(),
      aeContact: aeContact.trim(),
      agreementDate,
      targetDate,
      bottlenecks,
      lengthKm: computeLineLengthKm(geometry),
      population: population ? Math.round(Number(population) || 0) : undefined,
      remarks: remarks.trim() || undefined,
      sourceFile: 'Field Engineer Live Entry',
      sourceFormat: 'LIVE-GPS',
    };

    onAddWork(newWork);
    // reset key fields
    setId('');
    setName('');
    setRemarks('');
    setBottlenecks([]);
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-emerald-900/20 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-emerald-950 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-emerald-950">
              <MapPinPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold sm:text-base">{t.fieldModalTitle}</h2>
              <p className="text-[11px] text-emerald-200/85">{t.fieldModalSubtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-emerald-200 hover:bg-emerald-900 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">{t.workId} *</label>
              <input
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder="e.g. TWE-PDR-2026-001"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">
                {lang === 'te' ? 'పని / గ్రామం పేరు *' : 'Work / Habitation Name *'}
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'te' ? 'వాస్తవ పని పేరు నమోదు చేయండి' : 'Enter verified engineering work name'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">{t.mandalLabel}</label>
              <select
                value={mandal}
                onChange={(e) => handleMandalChange(e.target.value as MandalId)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-700 focus:outline-none"
              >
                {ASR_MANDALS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {lang === 'te' ? `${m.nameTe} (${m.nameEn})` : m.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.deptLabel}</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as DepartmentId)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-700 focus:outline-none"
              >
                {ASR_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'te' ? d.nameTe : d.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.statusLabel}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as WorkStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-700 focus:outline-none"
              >
                {WORK_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'te' ? s.labelTe : s.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-700">{t.layerLabel}</label>
              <select
                value={layerType}
                onChange={(e) => {
                  const lt = e.target.value as LayerType;
                  setLayerType(lt);
                  if (lt === 'road' || lt === 'pipeline') setGeomKind('LineString');
                  else setGeomKind('Point');
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              >
                {LAYER_META.filter((l) => l.id !== 'boundary').map((l) => (
                  <option key={l.id} value={l.id}>
                    {lang === 'te' ? l.labelTe : l.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="text-xs font-bold text-slate-700">{t.geometryTypeLabel}</label>
                <select
                  value={geomKind}
                  onChange={(e) => setGeomKind(e.target.value as 'Point' | 'LineString')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
                >
                  <option value="Point">Point</option>
                  <option value="LineString">LineString (Start → End)</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={locating}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-950 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
              >
                {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
                <span>{t.useMyGps}</span>
              </button>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600">Latitude *</label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Longitude *</label>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                required
              />
            </div>
            {geomKind === 'LineString' && (
              <>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">End Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={endLat}
                    onChange={(e) => setEndLat(e.target.value)}
                    placeholder="Optional endpoint"
                    className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">End Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={endLng}
                    onChange={(e) => setEndLng(e.target.value)}
                    placeholder="Optional endpoint"
                    className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs font-bold text-slate-700">{t.sanctionedCost} (₹L)</label>
              <input
                type="number"
                step="0.01"
                value={sanctioned}
                onChange={(e) => setSanctioned(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.expenditure} (₹L)</label>
              <input
                type="number"
                step="0.01"
                value={expenditure}
                onChange={(e) => setExpenditure(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.physicalProgress} (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={physicalPct}
                onChange={(e) => setPhysicalPct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.populationLabel}</label>
              <input
                type="number"
                value={population}
                onChange={(e) => setPopulation(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-4">
            {[
              { label: t.stageEarthwork, val: earthwork, set: setEarthwork },
              { label: t.stageWbm, val: wbm, set: setWbm },
              { label: t.stageBt, val: bt, set: setBt },
              { label: t.stageFinishing, val: finishing, set: setFinishing },
            ].map((s) => (
              <div key={s.label}>
                <label className="text-[11px] font-semibold text-slate-600">{s.label} %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={s.val}
                  onChange={(e) => s.set(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-1 text-xs focus:border-emerald-700 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-slate-700">{t.contractor}</label>
              <input
                value={contractorName}
                onChange={(e) => setContractorName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.license}</label>
              <input
                value={contractorLicense}
                onChange={(e) => setContractorLicense(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.contact}</label>
              <input
                value={contractorContact}
                onChange={(e) => setContractorContact(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.deeLabel}</label>
              <input
                value={deeName}
                onChange={(e) => setDeeName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">{t.aeLabel}</label>
              <input
                value={aeName}
                onChange={(e) => setAeName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Engineering assistant phone</label>
              <input type="tel" value={aeContact} onChange={(e) => setAeContact(e.target.value)} placeholder="+91…" className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">DEE phone</label>
              <input type="tel" value={deeContact} onChange={(e) => setDeeContact(e.target.value)} placeholder="+91…" className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-700 focus:outline-none" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-700">{t.agreementDate}</label>
                <input
                  type="date"
                  value={agreementDate}
                  onChange={(e) => setAgreementDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-[11px]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700">{t.targetDate}</label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-[11px]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">{t.bottlenecksTitle}</label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {BOTTLENECK_TAGS.map((tag) => {
                const active = bottlenecks.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleBottleneck(tag.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-red-400'
                    }`}
                  >
                    {lang === 'te' ? tag.labelTe : tag.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700">{t.remarksLabel}</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-950 px-5 py-2 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
            >
              {t.saveFieldEntry}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
