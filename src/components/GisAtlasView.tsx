import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Filter,
  Home,
  Layers,
  Maximize2,
  RotateCcw,
  Route,
  Search,
  Play,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ASR_DEFAULT_ZOOM,
  ASR_DEPARTMENTS,
  ASR_DISTRICT_CENTER,
  ASR_MANDALS,
  DEPT_MAP,
  LAYER_MAP,
  LAYER_META,
  MANDAL_MAP,
  STATUS_MAP,
  WORK_STATUSES,
} from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type {
  DepartmentId,
  EngineeringWork,
  Language,
  LayerType,
  MandalId,
  WorkStatus,
} from '../types/atlas';
import { computeDoliGapMetrics, safePct } from '../utils/geo';
import { SchemaOnboarding } from './SchemaOnboarding';

interface GisAtlasViewProps {
  works: EngineeringWork[];
  selectedWorkId: string | null;
  t: TranslationDict;
  lang: Language;
  onSelectWork: (work: EngineeringWork) => void;
  onFileSelected: (file: File) => void;
  onOpenFieldEntry: () => void;
  onNotify: (msg: string, kind?: 'ok' | 'err') => void;
}

type BasemapId = 'osm' | 'satellite' | 'topo';

const BASEMAPS: Record<BasemapId, { url: string; attribution: string; maxZoom: number }> = {
  osm: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles © Esri — World Imagery',
    maxZoom: 18,
  },
  topo: {
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '© OpenTopoMap (CC-BY-SA)',
    maxZoom: 17,
  },
};

function createMarkerIcon(work: EngineeringWork, isSelected: boolean): L.DivIcon {
  const layer = LAYER_MAP[work.layerType];
  const statusColor = STATUS_MAP[work.status]?.color ?? '#475569';
  const isDoli = work.layerType === 'doli_habitation';
  const size = isSelected ? 34 : isDoli ? 28 : 26;
  const bg = isDoli ? '#dc2626' : layer?.color ?? statusColor;
  const ring = isSelected ? '#fbbf24' : '#ffffff';
  const label = layer?.shortCode ?? 'WK';

  return L.divIcon({
    className: 'asr-marker-wrapper',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div class="${isDoli ? 'doli-pulse' : ''}" style="
      width:${size}px;height:${size}px;border-radius:9999px;
      background:${bg};border:${isSelected ? '3px' : '2px'} solid ${ring};
      box-shadow:0 3px 10px rgba(2,44,34,0.35);
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-size:${isSelected ? 10 : 9}px;font-weight:800;
      font-family:Inter,sans-serif;letter-spacing:0.02em;
      transform:${isSelected ? 'scale(1.1)' : 'scale(1)'};
    ">${label}</div>`,
  });
}

export const GisAtlasView: React.FC<GisAtlasViewProps> = ({
  works,
  selectedWorkId,
  t,
  lang,
  onSelectWork,
  onFileSelected,
  onOpenFieldEntry,
  onNotify,
}) => {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const dataGroupRef = useRef<L.FeatureGroup | null>(null);
  const bufferGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const hqGroupRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapId>('satellite');
  const [mapSearch, setMapSearch] = useState('');
  const [historyYear, setHistoryYear] = useState(2025);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mandalFilter, setMandalFilter] = useState<MandalId | 'ALL'>('ALL');
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<WorkStatus | 'ALL'>('ALL');
  const [activeLayers, setActiveLayers] = useState<Record<LayerType, boolean>>(() =>
    Object.fromEntries(LAYER_META.map((l) => [l.id, true])) as Record<LayerType, boolean>
  );
  const [showPhcRings, setShowPhcRings] = useState(false);
  const [showRoadBuffers, setShowRoadBuffers] = useState(false);
  const [doliOnly, setDoliOnly] = useState(false);

  const filteredWorks = useMemo(() => {
    return works.filter((w) => {
      if (mandalFilter !== 'ALL' && w.mandal !== mandalFilter) return false;
      if (deptFilter !== 'ALL' && w.department !== deptFilter) return false;
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (!activeLayers[w.layerType]) return false;
      if (doliOnly && w.layerType !== 'doli_habitation') return false;
      return true;
    });
  }, [works, mandalFilter, deptFilter, statusFilter, activeLayers, doliOnly]);

  const doliCount = useMemo(
    () => works.filter((w) => w.layerType === 'doli_habitation').length,
    [works]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: ASR_DISTRICT_CENTER,
      zoom: ASR_DEFAULT_ZOOM,
      zoomControl: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);

    const tile = L.tileLayer(BASEMAPS.satellite.url, {
      attribution: BASEMAPS.satellite.attribution,
      maxZoom: BASEMAPS.satellite.maxZoom,
    }).addTo(map);

    const hqGroup = L.layerGroup().addTo(map);
    // Subtle administrative mandal HQ reference labels (NOT fake works)
    ASR_MANDALS.forEach((m) => {
      L.circleMarker([m.hqLat, m.hqLng], {
        radius: 3.5,
        color: '#022c22',
        weight: 1.5,
        fillColor: '#fbbf24',
        fillOpacity: 0.9,
      })
        .bindTooltip(
          `<span style="font-size:10px;font-weight:700;color:#022c22">${m.nameEn} (${m.nameTe})</span>`,
          { direction: 'top', offset: [0, -4], opacity: 0.9 }
        )
        .addTo(hqGroup);
    });

    const bufferGroup = L.layerGroup().addTo(map);
    const dataGroup = L.featureGroup().addTo(map);

    mapRef.current = map;
    tileRef.current = tile;
    bufferGroupRef.current = bufferGroup;
    dataGroupRef.current = dataGroup;
    hqGroupRef.current = hqGroup;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch basemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const cfg = BASEMAPS[basemap];
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileRef.current.bringToBack();
  }, [basemap]);

  // Render engineering layers + 5 km buffers
  useEffect(() => {
    const map = mapRef.current;
    const dataGroup = dataGroupRef.current;
    const bufferGroup = bufferGroupRef.current;
    if (!map || !dataGroup || !bufferGroup) return;

    dataGroup.clearLayers();
    bufferGroup.clearLayers();

    // 5 km PHC Health Buffer Rings
    if (showPhcRings) {
      works
        .filter((w) => w.layerType === 'phc')
        .forEach((phc) => {
          L.circle(phc.centroid, {
            radius: 5000,
            color: '#e11d48',
            weight: 1.5,
            dashArray: '6 4',
            fillColor: '#fb7185',
            fillOpacity: 0.13,
            interactive: false,
          }).addTo(bufferGroup);
        });
    }

    // 5 km BT Road Buffer Zones (rendered along road polyline vertices / segments)
    if (showRoadBuffers) {
      works
        .filter((w) => w.layerType === 'road')
        .forEach((road) => {
          if (road.geometry.type === 'LineString' || road.geometry.type === 'MultiLineString') {
            const lines: Array<Array<[number, number]>> =
              road.geometry.type === 'LineString'
                ? [road.geometry.coordinates]
                : road.geometry.coordinates;
            lines.forEach((line) => {
              const latLngs = line.map(([lng, lat]) => [lat, lng] as [number, number]);
              // Buffer halo in meters approximated using circles at intervals + wide polyline
              for (let i = 0; i < latLngs.length; i += Math.max(1, Math.floor(latLngs.length / 6))) {
                L.circle(latLngs[i], {
                  radius: 5000,
                  color: '#d97706',
                  weight: 1,
                  dashArray: '5 5',
                  fillColor: '#fbbf24',
                  fillOpacity: 0.08,
                  interactive: false,
                }).addTo(bufferGroup);
              }
            });
          } else {
            L.circle(road.centroid, {
              radius: 5000,
              color: '#d97706',
              weight: 1,
              dashArray: '5 5',
              fillColor: '#fbbf24',
              fillOpacity: 0.08,
              interactive: false,
            }).addTo(bufferGroup);
          }
        });
    }

    // Render each filtered engineering work
    filteredWorks.forEach((w) => {
      const isSelected = w.id === selectedWorkId;
      const statusMeta = STATUS_MAP[w.status] ?? STATUS_MAP['In Progress'];
      const layerMeta = LAYER_MAP[w.layerType];
      const deptMeta = DEPT_MAP[w.department];
      const finPct = safePct(w.expenditureLakhs, w.sanctionedCostLakhs);
      const gap = w.layerType === 'doli_habitation' ? computeDoliGapMetrics(w, works) : null;

      const popupHtml = `
        <div style="font-family:Inter,'Noto Sans Telugu',sans-serif;min-width:240px;">
          <div style="background:#022c22;color:#fff;padding:10px 12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="background:#fbbf24;color:#022c22;font-size:10px;font-weight:800;padding:1px 6px;border-radius:4px;font-family:'JetBrains Mono',monospace;">${w.id}</span>
              <span style="font-size:10px;font-weight:700;color:#fde68a;">${lang === 'te' ? statusMeta.labelTe : statusMeta.labelEn}</span>
            </div>
            <div style="font-size:12px;font-weight:800;margin-top:5px;line-height:1.3;">${w.name}</div>
            <div style="font-size:10px;color:#a7f3d0;margin-top:2px;">${w.mandal} · ${deptMeta?.shortEn ?? w.department}</div>
          </div>
          <div style="padding:10px 12px;font-size:11px;color:#0f172a;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <span>${t.physicalProgress}</span><strong>${w.physicalPct}%</strong>
            </div>
            <div style="height:5px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:7px;">
              <div style="height:100%;width:${Math.min(100, w.physicalPct)}%;background:#047857;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <span>${t.financialProgress}</span><strong>${finPct}%</strong>
            </div>
            <div style="height:5px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
              <div style="height:100%;width:${Math.min(100, finPct)}%;background:#f59e0b;"></div>
            </div>
            ${
              gap
                ? `<div style="margin-top:8px;padding:6px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;font-size:10px;color:#991b1b;">
                    <strong>${t.nearestRoad}:</strong> ${gap.nearestRoadKm !== null ? `${gap.nearestRoadKm.toFixed(2)} km` : '—'}<br/>
                    <strong>${t.nearestPhc}:</strong> ${gap.nearestPhcKm !== null ? `${gap.nearestPhcKm.toFixed(2)} km` : '—'}
                  </div>`
                : ''
            }
          </div>
        </div>
      `;

      const layer = L.geoJSON(
        {
          type: 'Feature',
          properties: {},
          geometry: w.geometry,
        } as GeoJSON.Feature,
        {
          pointToLayer: (_f, latlng) =>
            L.marker(latlng, { icon: createMarkerIcon(w, isSelected) }),
          style: () => {
            if (w.layerType === 'boundary') {
              return {
                color: isSelected ? '#fbbf24' : '#064e3b',
                weight: isSelected ? 3.5 : 2,
                fillColor: '#10b981',
                fillOpacity: 0.08,
                dashArray: '4 4',
              };
            }
            if (w.layerType === 'pipeline') {
              return {
                color: isSelected ? '#fbbf24' : '#06b6d4',
                weight: isSelected ? 6 : 4,
                dashArray: w.status === 'Not Started' ? '6 6' : undefined,
                opacity: 0.92,
              };
            }
            // Roads & linear works colored by status
            return {
              color: isSelected ? '#fbbf24' : statusMeta.color || layerMeta.color,
              weight: isSelected ? 7 : 4.5,
              dashArray: w.status === 'Not Started' ? '8 6' : w.status === 'Delayed / Bottleneck' ? '6 4' : undefined,
              opacity: 0.94,
            };
          },
          onEachFeature: (_f, leafletLayer) => {
            leafletLayer.bindPopup(popupHtml);
            leafletLayer.on('click', () => {
              onSelectWork(w);
            });
          },
        }
      );

      layer.addTo(dataGroup);
    });
  }, [filteredWorks, works, selectedWorkId, showPhcRings, showRoadBuffers, lang, t, onSelectWork]);

  // Auto-pan to mandal when mandal filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (mandalFilter !== 'ALL') {
      const m = MANDAL_MAP[mandalFilter];
      if (m) map.flyTo([m.hqLat, m.hqLng], 12, { duration: 0.8 });
    }
  }, [mandalFilter]);

  const handleFitExtent = () => {
    const map = mapRef.current;
    const dg = dataGroupRef.current;
    if (!map) return;
    if (dg && filteredWorks.length > 0) {
      const bounds = dg.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.18), { maxZoom: 15 });
        return;
      }
    }
    map.setView(ASR_DISTRICT_CENTER, ASR_DEFAULT_ZOOM);
  };

  const handleLocateMe = () => {
    const map = mapRef.current;
    if (!map || !navigator.geolocation) {
      onNotify(t.gpsError, 'err');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const ll: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        if (userMarkerRef.current) map.removeLayer(userMarkerRef.current);
        userMarkerRef.current = L.circleMarker(ll, {
          radius: 8,
          color: '#ffffff',
          weight: 3,
          fillColor: '#0284c7',
          fillOpacity: 1,
        })
          .bindTooltip(`${t.gpsLocated} (±${Math.round(pos.coords.accuracy)}m)`)
          .addTo(map);
        map.flyTo(ll, 14, { duration: 0.9 });
        onNotify(`${t.gpsLocated} (±${Math.round(pos.coords.accuracy)}m)`, 'ok');
      },
      () => onNotify(t.gpsError, 'err'),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleResetFilters = () => {
    setMandalFilter('ALL');
    setDeptFilter('ALL');
    setStatusFilter('ALL');
    setDoliOnly(false);
    setActiveLayers(
      Object.fromEntries(LAYER_META.map((l) => [l.id, true])) as Record<LayerType, boolean>
    );
    mapRef.current?.setView(ASR_DISTRICT_CENTER, ASR_DEFAULT_ZOOM);
  };

  const toggleLayer = (id: LayerType) => {
    setActiveLayers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="relative flex h-[calc(100vh-64px)] min-h-[540px] w-full overflow-hidden bg-[#071321] text-slate-100">
      {/* Collapsible Spatial Filter Sidebar */}
      <aside
        className={`absolute inset-y-3 left-3 z-20 flex w-72 flex-col overflow-hidden rounded-2xl border border-cyan-200/15 bg-[#091727]/95 text-slate-100 shadow-2xl shadow-black/40 backdrop-blur-xl transition-transform duration-200 lg:top-3 lg:bottom-3 lg:left-3 lg:relative ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-cyan-100">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />
            <span>{t.filtersTitle}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={handleResetFilters}
              title={t.resetFilters}
              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-white/10 lg:hidden cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Live Counter */}
          <div className="flex items-center justify-between rounded-xl border border-cyan-200/10 bg-[#0d2235] px-3 py-2 text-white">
            <span className="text-[11px] font-semibold text-slate-300">{t.visibleCount}</span>
            <span className="font-mono text-sm font-extrabold text-cyan-300">
              {filteredWorks.length} <span className="text-xs font-normal text-slate-400">{t.ofTotal} {works.length}</span>
            </span>
          </div>

          {/* Primary Filters */}
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-bold text-slate-600">{t.mandalLabel}</label>
              <select
                value={mandalFilter}
                onChange={(e) => setMandalFilter(e.target.value as MandalId | 'ALL')}
                className="mt-1 w-full rounded-lg border border-white/10 bg-[#102238] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">{t.allMandals}</option>
                {ASR_MANDALS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {lang === 'te' ? `${m.nameTe} (${m.nameEn})` : m.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600">{t.deptLabel}</label>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value as DepartmentId | 'ALL')}
                className="mt-1 w-full rounded-lg border border-white/10 bg-[#102238] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">{t.allDepts}</option>
                {ASR_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'te' ? d.nameTe : d.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600">{t.statusLabel}</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as WorkStatus | 'ALL')}
                className="mt-1 w-full rounded-lg border border-white/10 bg-[#102238] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="ALL">{t.allStatuses}</option>
                {WORK_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {lang === 'te' ? s.labelTe : s.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Doli Gap Analyzer */}
          <div className="rounded-xl border border-rose-300/15 bg-rose-950/25 p-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-red-900">
                <Route className="h-3.5 w-3.5 text-red-600" />
                {t.doliGapTitle}
              </h3>
              <span className="rounded-full bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {doliCount}
              </span>
            </div>
            <p className="mt-1 text-[10px] leading-snug text-red-800/80">{t.doliDistanceNote}</p>
            <div className="mt-2.5 space-y-1.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={doliOnly}
                  onChange={(e) => setDoliOnly(e.target.checked)}
                  className="accent-red-600"
                />
                <span>{t.doliShowOnly}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showPhcRings}
                  onChange={(e) => setShowPhcRings(e.target.checked)}
                  className="accent-rose-600"
                />
                <span>{t.doliRingPhc}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showRoadBuffers}
                  onChange={(e) => setShowRoadBuffers(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>{t.doliRingRoad}</span>
              </label>
            </div>
          </div>

          {/* Engineering Layer Symbology */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
              <Layers className="h-3.5 w-3.5 text-emerald-700" />
              {t.layerLabel}
            </h3>
            <div className="space-y-1">
              {LAYER_META.map((layer) => {
                const count = works.filter((w) => w.layerType === layer.id).length;
                const enabled = activeLayers[layer.id];
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => toggleLayer(layer.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition cursor-pointer ${
                      enabled
                        ? 'border-white/10 bg-[#102238] text-slate-100 shadow-xs'
                        : 'border-transparent bg-white/[0.03] text-slate-500 opacity-65'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[8px] font-extrabold text-white"
                        style={{ background: layer.color }}
                      >
                        {layer.shortCode}
                      </span>
                      <span className="truncate font-semibold">
                        {lang === 'te' ? layer.labelTe : layer.labelEn}
                      </span>
                    </span>
                    <span className="ml-1 font-mono text-[10px] font-bold text-slate-500">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status Legend */}
          <div className="border-t border-slate-200 pt-3">
            <h4 className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              {t.legendTitle} ({t.statusLabel})
            </h4>
            <div className="grid grid-cols-2 gap-1.5">
              {WORK_STATUSES.map((s) => (
                <div key={s.id} className="flex items-center gap-1.5 text-[10px] font-medium text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  <span className="truncate">{lang === 'te' ? s.labelTe : s.labelEn}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Map Canvas */}
      <div className="relative flex-1">
        <div ref={mapElRef} className="h-full w-full" />

        <label className="absolute left-1/2 top-3 z-[500] flex w-[min(440px,calc(100%-7rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-cyan-100/10 bg-[#071321]/90 px-4 py-3 text-slate-300 shadow-2xl shadow-black/30 backdrop-blur-xl">
          <Search className="h-4 w-4 shrink-0 text-cyan-300" />
          <input
            value={mapSearch}
            onChange={(event) => setMapSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || !mapSearch.trim()) return;
              const query = mapSearch.toLowerCase();
              const work = works.find((item) => `${item.id} ${item.name} ${item.mandal}`.toLowerCase().includes(query));
              if (work) {
                onSelectWork(work);
                mapRef.current?.flyTo(work.centroid, 14, { duration: 0.8 });
              } else {
                const mandal = ASR_MANDALS.find((item) => `${item.nameEn} ${item.nameTe}`.toLowerCase().includes(query));
                if (mandal) {
                  setMandalFilter(mandal.id);
                  mapRef.current?.flyTo([mandal.hqLat, mandal.hqLng], 12, { duration: 0.8 });
                }
              }
            }}
            placeholder="Search mandals, sites, road IDs…"
            aria-label="Search mandals, sites, and road IDs"
            className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-400">↵</kbd>
        </label>

        {/* Mobile filter toggle */}
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            className="absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#091727] px-3 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#102238] cursor-pointer"
          >
            <Filter className="h-4 w-4 text-amber-600" />
            <span>{t.filtersTitle}</span>
          </button>
        )}

        {/* Top-Right Basemap & Spatial Controls */}
        <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
          <div className="flex overflow-hidden rounded-xl border border-cyan-100/10 bg-[#071321]/90 p-1 shadow-lg backdrop-blur-xl">
            {(
              [
                { id: 'osm', label: t.basemapOsm },
                { id: 'satellite', label: t.basemapSat },
                { id: 'topo', label: t.basemapTopo },
              ] as const
            ).map((bm) => (
              <button
                key={bm.id}
                onClick={() => setBasemap(bm.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  basemap === bm.id
                    ? 'bg-cyan-300 text-[#061321]'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {bm.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              onClick={handleFitExtent}
              title={t.fitExtent}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#071321]/90 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 shadow hover:bg-[#102238] cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5 text-cyan-300" />
              <span className="hidden sm:inline">{t.fitExtent}</span>
            </button>
            <button
              onClick={handleLocateMe}
              title={t.locateMe}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#071321]/90 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 shadow hover:bg-[#102238] cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5 text-sky-600" />
              <span className="hidden sm:inline">{t.locateMe}</span>
            </button>
            <button
              onClick={() => mapRef.current?.flyTo(ASR_DISTRICT_CENTER, ASR_DEFAULT_ZOOM)}
              title={t.resetView}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#071321]/90 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 shadow hover:bg-[#102238] cursor-pointer"
            >
              <Home className="h-3.5 w-3.5 text-cyan-300" />
              <span className="hidden sm:inline">{t.resetView}</span>
            </button>
          </div>
        </div>

        <div className="absolute bottom-4 left-1/2 z-[500] flex w-[min(580px,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-cyan-100/10 bg-[#071321]/95 px-4 py-3 text-white shadow-2xl shadow-black/40 backdrop-blur-xl">
          <button type="button" aria-label="Play satellite history" onClick={() => setHistoryYear((year) => year >= 2025 ? 2019 : year + 1)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-300 text-[#061321] transition hover:bg-cyan-200">
            <Play className="h-4 w-4 fill-current" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-300">
              <span>Satellite history</span><span className="text-cyan-300">Sentinel-2 · {historyYear}</span>
            </div>
            <input aria-label="Satellite history year" type="range" min="2019" max="2025" value={historyYear} onChange={(event) => setHistoryYear(Number(event.target.value))} className="h-2 w-full cursor-pointer accent-cyan-300" />
            <div className="mt-0.5 flex justify-between font-mono text-[10px] text-slate-400">{[2019, 2020, 2021, 2022, 2023, 2024, 2025].map((year) => <button key={year} type="button" onClick={() => setHistoryYear(year)} className={historyYear === year ? 'text-cyan-300' : 'hover:text-white'}>{year}</button>)}</div>
          </div>
          <div className="hidden border-l border-white/10 pl-3 text-center sm:block"><Layers className="mx-auto mb-1 h-4 w-4 text-cyan-300"/><span className="text-[10px] font-semibold text-slate-300">2D atlas</span></div>
        </div>

        {/* Transparent "Schema Ready" Onboarding Overlay when zero works are loaded */}
        {works.length === 0 && (
          <div className="pointer-events-none absolute inset-x-4 bottom-8 z-10 flex justify-center sm:bottom-10">
            <div className="pointer-events-auto w-full max-w-xl">
              <SchemaOnboarding
                t={t}
                lang={lang}
                compact
                onFileSelected={onFileSelected}
                onOpenFieldEntry={onOpenFieldEntry}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
