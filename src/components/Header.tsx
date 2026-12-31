import React from 'react';
import {
  BarChart3,
  Database,
  Globe2,
  Map,
  Plus,
  ScanEye,
  TableProperties,
  Trash2,
  Upload,
} from 'lucide-react';
import type { TranslationDict } from '../i18n/translations';
import type { Language, ModuleId } from '../types/atlas';

interface HeaderProps {
  t: TranslationDict;
  lang: Language;
  onToggleLang: () => void;
  activeModule: ModuleId;
  onSelectModule: (m: ModuleId) => void;
  totalWorks: number;
  onOpenImport: () => void;
  onOpenFieldEntry: () => void;
  onClearDataset: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  t,
  lang,
  onToggleLang,
  activeModule,
  onSelectModule,
  totalWorks,
  onOpenImport,
  onOpenFieldEntry,
  onClearDataset,
}) => {
  const navItems: Array<{ id: ModuleId; label: string; icon: React.ReactNode }> = [
    { id: 'atlas', label: t.navAtlas, icon: <Map className="h-4 w-4" /> },
    { id: 'analytics', label: t.navAnalytics, icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'compare', label: t.navCompare, icon: <ScanEye className="h-4 w-4" /> },
    { id: 'registry', label: t.navRegistry, icon: <TableProperties className="h-4 w-4" /> },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-cyan-300/10 bg-[#071321] text-white shadow-lg shadow-black/20">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
        {/* Official District Identity */}
        <div className="flex min-w-0 items-center gap-3">
          {/* Custom SVG Emblem: Eastern Ghats ridges + compass star */}
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-[#0b1b2d] shadow-inner">
            <svg viewBox="0 0 40 40" className="h-7 w-7" aria-hidden="true">
              <path d="M3 24 13 13l7 7 8-11 9 11M5 30l9-9 6 6 8-9 7 7" fill="none" stroke="#59d9f2" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                {t.brandTitle}{' '}
                <span className="font-bold text-cyan-300">— {t.brandSubtitle}</span>
              </h1>
              <span className="hidden rounded-full border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-300 sm:inline-block">
                {t.hackathonBadge}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">{t.brandDept}</p>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:pb-0">
          {navItems.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectModule(item.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-300 text-[#061321] shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Actions & Bilingual Toggle */}
        <div className="order-2 flex items-center gap-1.5 sm:gap-2 lg:order-3">
          {/* Status chip */}
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold md:flex ${
              totalWorks > 0
                ? 'border-emerald-400/40 bg-emerald-900/90 text-emerald-200'
                : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>
              {totalWorks > 0 ? `${totalWorks} ${t.liveRecords}` : t.schemaReadyShort}
            </span>
          </div>

          <button
            onClick={onOpenImport}
            className="flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-400/15 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-400/25 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.importDataset}</span>
          </button>

          <button
            onClick={onOpenFieldEntry}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-600 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.addFieldEntry}</span>
          </button>

          {totalWorks > 0 && (
            <button
              onClick={onClearDataset}
              title={t.clearDataset}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-700/80 text-emerald-200/80 transition hover:border-red-400/60 hover:bg-red-950/60 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Bilingual EN / తెలుగు Switcher */}
          <button
            onClick={onToggleLang}
            className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-emerald-900 px-2.5 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-emerald-800 cursor-pointer"
            title="Switch Language / భాషను మార్చండి"
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'తెలుగు' : 'EN'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
