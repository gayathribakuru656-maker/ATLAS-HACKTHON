import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SwitchCamera,
  X,
} from 'lucide-react';
import type { TranslationDict } from '../i18n/translations';
import type { EngineeringWork, GeotaggedPhoto } from '../types/atlas';
import {
  computeIntegrityHash,
  formatIstTimestamp,
  haversineMeters,
} from '../utils/geo';
import { loadEngineerName, saveEngineerName } from '../utils/storage';

interface LiveCameraModalProps {
  open: boolean;
  work: EngineeringWork | null;
  defaultSlot: 'current' | 'previous' | 'evidence';
  t: TranslationDict;
  onClose: () => void;
  onSavePhoto: (workId: string, photo: GeotaggedPhoto, slot: 'current' | 'previous' | 'evidence') => void;
}

/**
 * STRICT ZERO-GALLERY POLICY:
 * This component intentionally contains ZERO <input type="file"> elements.
 * All progress imagery must come live from WebRTC navigator.mediaDevices.getUserMedia.
 */
export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  open,
  work,
  defaultSlot,
  t,
  onClose,
  onSavePhoto,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [slot, setSlot] = useState<'current' | 'previous' | 'evidence'>(defaultSlot);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');

  const [gpsStatus, setGpsStatus] = useState<'locking' | 'locked' | 'error'>('locking');
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [engineerName, setEngineerName] = useState<string>(() => loadEngineerName());
  const [captured, setCaptured] = useState<GeotaggedPhoto | null>(null);
  const [validationError, setValidationError] = useState('');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async (mode: 'environment' | 'user') => {
    stopStream();
    setCameraState('starting');
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError(t.cameraPermissionDenied);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('live');
    } catch {
      // Fallback: try generic video constraint (useful on laptops without rear camera)
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('live');
      } catch {
        setCameraState('error');
        setCameraError(t.cameraPermissionDenied);
      }
    }
  }, [stopStream, t.cameraPermissionDenied]);

  const lockGps = useCallback(() => {
    setGpsStatus('locking');
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Number(pos.coords.accuracy.toFixed(1)),
        });
        setGpsStatus('locked');
      },
      () => {
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    if (open && work) {
      setSlot(defaultSlot);
      setCaptured(null);
      setValidationError('');
      void startCamera(facingMode);
      lockGps();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [open, work, defaultSlot, facingMode, startCamera, lockGps, stopStream]);

  if (!open || !work) return null;

  const distFromSite =
    coords && work.centroid
      ? haversineMeters(coords.lat, coords.lng, work.centroid[0], work.centroid[1])
      : null;

  const handleCapture = () => {
    if (!coords || gpsStatus !== 'locked') {
      setValidationError('A live GPS fix is required before capturing work evidence. Retry GPS and capture again.');
      return;
    }
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const targetW = 800;
    const scale = targetW / video.videoWidth;
    const targetH = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 1. Draw live video frame
    ctx.drawImage(video, 0, 0, targetW, targetH);

    // 2. Gather tamper-proof metadata
    const now = new Date();
    const istStr = formatIstTimestamp(now);
    const lat = coords?.lat ?? 0;
    const lng = coords?.lng ?? 0;
    const acc = coords?.accuracy ?? 0;
    const eng = engineerName.trim() || 'Field Engineer';
    const hashPayload = `${work.id}|${work.mandal}|${lat.toFixed(6)}|${lng.toFixed(6)}|${acc}|${now.toISOString()}|${eng}`;
    const integrityHash = computeIntegrityHash(hashPayload);

    // 3. Burn immutable dark-emerald & amber watermark banner at bottom
    const bannerH = Math.max(108, Math.round(targetH * 0.165));
    const yTop = targetH - bannerH;

    ctx.fillStyle = 'rgba(2, 44, 34, 0.90)';
    ctx.fillRect(0, yTop, targetW, bannerH);

    // Amber top accent bar
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, yTop, targetW, 4);

    // Left badge box
    const padX = 20;
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 18px Inter, sans-serif';
    ctx.fillText('ASR ATLAS · VERIFIED LIVE CAPTURE', padX, yTop + 28);

    // Right integrity hash pill
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fillRect(targetW - 196, yTop + 12, 176, 24);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1;
    ctx.strokeRect(targetW - 196, yTop + 12, 176, 24);
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(`HASH: ${integrityHash}`, targetW - 184, yTop + 28);

    // Metadata rows
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(`WORK ID: ${work.id}   |   MANDAL: ${work.mandal.toUpperCase()}`, padX, yTop + 54);

    ctx.fillStyle = '#d1fae5';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    const gpsLine = coords
      ? `GPS: ${lat.toFixed(6)}° N, ${lng.toFixed(6)}° E  (±${acc}m)`
      : 'GPS: UNAVAILABLE (LOCATION PERMISSION REQUIRED)';
    ctx.fillText(gpsLine, padX, yTop + 76);

    ctx.fillStyle = '#fde68a';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(`IST: ${istStr}   |   ENGINEER: ${eng}`, padX, yTop + 98);

    // Subtle corner watermark tag
    ctx.fillStyle = 'rgba(2, 44, 34, 0.72)';
    ctx.fillRect(14, 14, 210, 26);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(`● ${slot === 'evidence' ? 'ADDITIONAL EVIDENCE' : slot === 'current' ? 'CURRENT WEEK' : 'PREVIOUS WEEK'}`, 24, 31);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.74);

    const photo: GeotaggedPhoto = {
      id: `${work.id}-${slot}-${Date.now()}`,
      slot,
      dataUrl,
      latitude: lat,
      longitude: lng,
      accuracyMeters: acc,
      capturedAtIso: now.toISOString(),
      capturedAtIst: istStr,
      engineerName: eng,
      workId: work.id,
      mandal: work.mandal,
      integrityHash,
    };

    setCaptured(photo);
    setValidationError('');
  };

  const handleSave = () => {
    if (!captured) return;
    if (!engineerName.trim()) {
      setValidationError(t.engineerRequired);
      return;
    }
    saveEngineerName(engineerName.trim());
    onSavePhoto(
      work.id,
      { ...captured, engineerName: engineerName.trim() },
      slot
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-emerald-950 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-emerald-800 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-emerald-950">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">{t.cameraModalTitle}</h2>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t.cameraPolicyBadge}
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

        {/* Metadata Bar */}
        <div className="grid gap-2 border-b border-emerald-800/80 bg-emerald-900/50 px-4 py-2.5 text-xs sm:grid-cols-3">
          <div>
            <label className="text-[10px] font-bold uppercase text-emerald-300">
              {t.engineerNameLabel} *
            </label>
            <input
              value={engineerName}
              onChange={(e) => {
                setEngineerName(e.target.value);
                setValidationError('');
              }}
              placeholder={t.engineerNamePlaceholder}
              className="mt-0.5 w-full rounded-lg border border-emerald-700 bg-emerald-950 px-2.5 py-1.5 text-xs text-white placeholder:text-emerald-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-emerald-300">
              {t.cameraSlotLabel}
            </label>
            <select
              value={slot}
              onChange={(e) => {
                setSlot(e.target.value as 'current' | 'previous' | 'evidence');
                setCaptured(null);
              }}
              className="mt-0.5 w-full rounded-lg border border-emerald-700 bg-emerald-950 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
            >
      <option value="current">{t.cameraSlotCurrent}</option>
              <option value="previous">{t.cameraSlotPrevious}</option>
      <option value="evidence">Additional geotagged evidence</option>
            </select>
          </div>
          <div className="flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-300">
              <span className="flex items-center gap-1">
                <Crosshair className="h-3 w-3 text-amber-400" />
                {gpsStatus === 'locked' ? t.gpsLocked : t.gpsLocking}
              </span>
              <button
                type="button"
                onClick={lockGps}
                className="inline-flex items-center gap-1 text-amber-300 hover:underline cursor-pointer"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                {t.retryGps}
              </button>
            </div>
            <div className="mt-0.5 rounded-lg border border-emerald-700 bg-emerald-950 px-2 py-1 font-mono text-[10px] text-emerald-100">
              {coords ? (
                <>
                  {coords.lat.toFixed(5)}°, {coords.lng.toFixed(5)}° (±{coords.accuracy}m)
                  {distFromSite !== null && (
                    <span className={`ml-1 ${distFromSite <= 15 ? 'text-emerald-400' : 'text-amber-300'}`}>
                      · {distFromSite.toFixed(0)}m
                    </span>
                  )}
                </>
              ) : (
                <span className="text-amber-300">{t.gpsRequiredWarn}</span>
              )}
            </div>
          </div>
        </div>

        {/* Viewport */}
        <div className="relative flex flex-1 items-center justify-center bg-black min-h-[300px] overflow-hidden">
          {captured ? (
            <img
              src={captured.dataUrl}
              alt="Captured geotagged frame"
              className="max-h-[55vh] w-full object-contain"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`max-h-[55vh] w-full object-contain ${
                  cameraState === 'live' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-emerald-200">
                  <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
                  <span className="text-xs font-semibold">{t.cameraStarting}</span>
                </div>
              )}

              {cameraState === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                  <div className="max-w-md rounded-2xl border border-red-400/50 bg-red-950/80 p-5">
                    <p className="text-xs font-semibold leading-relaxed text-red-100">
                      {cameraError}
                    </p>
                    <button
                      onClick={() => void startCamera(facingMode)}
                      className="mt-3 rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-bold text-emerald-950 cursor-pointer"
                    >
                      Retry Camera
                    </button>
                  </div>
                </div>
              )}

              {cameraState === 'live' && (
                <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-full bg-emerald-950/80 px-3 py-1 font-mono text-[10px] font-bold text-amber-300 border border-amber-400/40">
                  <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                  <span>LIVE · {work.id} · {work.mandal}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Controls */}
        <div className="border-t border-emerald-800 bg-emerald-950 px-4 py-3">
          {validationError && (
            <p className="mb-2 text-center text-xs font-bold text-red-300">{validationError}</p>
          )}
          <p className="mb-2 text-center text-[10px] text-emerald-200/80">
            {t.watermarkNotice} {slot === 'current' ? t.autoShiftNote : ''}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!captured ? (
              <>
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-900 px-3.5 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-800 cursor-pointer"
                >
                  <SwitchCamera className="h-4 w-4" />
                  <span>{t.switchCamera}</span>
                </button>
                <button
                  type="button"
                  disabled={cameraState !== 'live'}
                  onClick={handleCapture}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-xs font-extrabold text-emerald-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span>{t.captureBtn}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setCaptured(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-900 px-4 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.retakeBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-xs font-extrabold text-emerald-950 shadow-lg transition hover:bg-amber-300 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t.savePhotoBtn}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
