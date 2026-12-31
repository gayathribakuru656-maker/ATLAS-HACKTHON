import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { AiComparisonView } from './components/AiComparisonView';
import { AnalyticsDashboardView } from './components/AnalyticsDashboardView';
import { DatasetImportModal } from './components/DatasetImportModal';
import { FieldEntryModal } from './components/FieldEntryModal';
import { GisAtlasView } from './components/GisAtlasView';
import { Header } from './components/Header';
import { LiveCameraModal } from './components/LiveCameraModal';
import { WorkInspectorDrawer } from './components/WorkInspectorDrawer';
import { WorksRegistryView } from './components/WorksRegistryView';
import { TRANSLATIONS } from './i18n/translations';
import { analyzePhotoPair } from './utils/cvEngine';
import type {
  AIVerificationReport,
  EngineeringWork,
  GeotaggedPhoto,
  Language,
  ModuleId,
} from './types/atlas';
import {
  clearWorksStorage,
  hydrateStoredPhotos,
  loadLanguage,
  loadWorksFromStorage,
  saveLanguage,
  saveWorksToStorage,
} from './utils/storage';

interface Toast {
  id: number;
  message: string;
  kind: 'ok' | 'err';
}

export function App() {
  const [lang, setLang] = useState<Language>(() => loadLanguage());
  const [activeModule, setActiveModule] = useState<ModuleId>('atlas');
  const [works, setWorks] = useState<EngineeringWork[]>(() => loadWorksFromStorage());
  const photoHydrationStarted = useRef(false);
  const [inspectedWorkId, setInspectedWorkId] = useState<string | null>(null);
  const [compareWorkId, setCompareWorkId] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fieldEntryOpen, setFieldEntryOpen] = useState(false);

  const [cameraWork, setCameraWork] = useState<EngineeringWork | null>(null);
  const [cameraSlot, setCameraSlot] = useState<'current' | 'previous' | 'evidence'>('current');
  const [toasts, setToasts] = useState<Toast[]>([]);

  const t = TRANSLATIONS[lang];

  const notify = useCallback((message: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  useEffect(() => {
    if (photoHydrationStarted.current) return;
    photoHydrationStarted.current = true;
    void hydrateStoredPhotos(works).then((hydrated) => setWorks((current) => {
      const hydratedById = new Map(hydrated.map((work) => [work.id, work]));
      return current.map((work) => hydratedById.get(work.id) ?? work);
    }));
  }, [works]);

  useEffect(() => {
    saveLanguage(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const res = saveWorksToStorage(works);
    if (!res.ok && res.quotaExceeded) {
      notify('Local browser storage full — export your atlas to keep all geotagged photos safe.', 'err');
    }
  }, [works, notify]);

  const inspectedWork = works.find((w) => w.id === inspectedWorkId) ?? null;

  const handleToggleLang = () => setLang((l) => (l === 'en' ? 'te' : 'en'));

  const handleFileSelected = (file: File) => {
    setPendingFile(file);
    setImportOpen(true);
  };

  const handleImportComplete = (
    imported: EngineeringWork[],
    mode: 'replace' | 'append',
    fileName: string
  ) => {
    setWorks((prev) => {
      if (mode === 'replace') return imported;
      const existingMap = new Map(prev.map((w) => [w.id, w]));
      imported.forEach((w) => existingMap.set(w.id, w));
      return Array.from(existingMap.values());
    });
    setPendingFile(null);
    notify(`${t.importSuccess}: ${imported.length} (${fileName})`, 'ok');
  };

  const handleAddFieldEntry = (newWork: EngineeringWork) => {
    setWorks((prev) => {
      const exists = prev.some((w) => w.id === newWork.id);
      if (exists) {
        return prev.map((w) => (w.id === newWork.id ? newWork : w));
      }
      return [newWork, ...prev];
    });
    setInspectedWorkId(newWork.id);
    notify(t.entryAddedToast, 'ok');
  };

  const handleUpdateWork = (updated: EngineeringWork) => {
    setWorks((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
    notify(t.savedToast, 'ok');
  };

  const handleDeleteWork = (id: string) => {
    setWorks((prev) => prev.filter((w) => w.id !== id));
    if (inspectedWorkId === id) setInspectedWorkId(null);
    if (compareWorkId === id) setCompareWorkId(null);
  };

  const handleOpenCamera = (work: EngineeringWork, slot: 'current' | 'previous' | 'evidence') => {
    setCameraWork(work);
    setCameraSlot(slot);
  };

  const handleSavePhoto = (
    workId: string,
    photo: GeotaggedPhoto,
    slot: 'current' | 'previous' | 'evidence'
  ) => {
    const selected = works.find((work) => work.id === workId);
    setWorks((prev) =>
      prev.map((w) => {
        if (w.id !== workId) return w;
        if (slot === 'evidence') {
          return { ...w, evidencePhotos: [...(w.evidencePhotos ?? []), photo] };
        }
        if (slot === 'previous') {
          return { ...w, previousPhoto: photo, aiReport: undefined };
        }
        // Automatically archive existing current week photo into previous week slot when capturing a new week
        const nextPrev = w.currentPhoto
          ? { ...w.currentPhoto, slot: 'previous' as const }
          : w.previousPhoto;
        return {
          ...w,
          previousPhoto: nextPrev,
          currentPhoto: photo,
          aiReport: undefined,
        };
      })
    );
    const weeklyBaseline = selected?.currentPhoto ?? selected?.previousPhoto;
    if (slot === 'current' && weeklyBaseline && selected) {
      void analyzePhotoPair(weeklyBaseline, photo, selected.centroid)
        .then((report) => setWorks((prev) => prev.map((work) => work.id === workId ? { ...work, aiReport: report } : work)))
        .catch(() => notify('Photo saved. Weekly visual comparison could not finish; open Compare to retry.', 'err'));
    }
    notify(t.photoSavedToast, 'ok');
  };

  const handleOpenAiCompare = (work: EngineeringWork) => {
    setCompareWorkId(work.id);
    setInspectedWorkId(null);
    setActiveModule('compare');
  };

  const handleSaveAiReport = (workId: string, report: AIVerificationReport) => {
    setWorks((prev) =>
      prev.map((w) => (w.id === workId ? { ...w, aiReport: report } : w))
    );
    notify(t.reportSavedToast, 'ok');
  };

  const handleClearDataset = () => {
    if (!window.confirm(t.clearConfirm)) return;
    clearWorksStorage();
    setWorks([]);
    setInspectedWorkId(null);
    setCompareWorkId(null);
    notify('Workspace cleared — Schema Ready', 'ok');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071321] text-slate-100">
      <Header
        t={t}
        lang={lang}
        onToggleLang={handleToggleLang}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        totalWorks={works.length}
        onOpenImport={() => {
          setPendingFile(null);
          setImportOpen(true);
        }}
        onOpenFieldEntry={() => setFieldEntryOpen(true)}
        onClearDataset={handleClearDataset}
      />

      <main className="relative flex-1">
        {activeModule === 'atlas' && (
          <GisAtlasView
            works={works}
            selectedWorkId={inspectedWorkId}
            t={t}
            lang={lang}
            onSelectWork={(w) => setInspectedWorkId(w.id)}
            onFileSelected={handleFileSelected}
            onOpenFieldEntry={() => setFieldEntryOpen(true)}
            onNotify={notify}
          />
        )}

        {activeModule === 'analytics' && (
          <AnalyticsDashboardView
            works={works}
            t={t}
            lang={lang}
            onInspectWork={(w) => setInspectedWorkId(w.id)}
            onOpenImport={() => {
              setPendingFile(null);
              setImportOpen(true);
            }}
          />
        )}

        {activeModule === 'compare' && (
          <AiComparisonView
            works={works}
            initialWorkId={compareWorkId}
            t={t}
            lang={lang}
            onOpenCamera={handleOpenCamera}
            onSaveReport={handleSaveAiReport}
          />
        )}

        {activeModule === 'registry' && (
          <WorksRegistryView
            works={works}
            t={t}
            lang={lang}
            onInspectWork={(w) => setInspectedWorkId(w.id)}
            onOpenCamera={handleOpenCamera}
            onOpenAiCompare={handleOpenAiCompare}
            onDeleteWork={handleDeleteWork}
            onOpenImport={() => {
              setPendingFile(null);
              setImportOpen(true);
            }}
            onOpenFieldEntry={() => setFieldEntryOpen(true)}
            onFileSelected={handleFileSelected}
          />
        )}
      </main>

      {/* Module B: Work-Wise Engineering & Financial Progress Inspector */}
      <WorkInspectorDrawer
        work={inspectedWork}
        allWorks={works}
        t={t}
        lang={lang}
        onClose={() => setInspectedWorkId(null)}
        onUpdateWork={handleUpdateWork}
        onDeleteWork={handleDeleteWork}
        onOpenCamera={handleOpenCamera}
        onOpenAiCompare={handleOpenAiCompare}
      />

      {/* Real-Dataset Ingestion & Schema Mapper Modal */}
      <DatasetImportModal
        open={importOpen}
        initialFile={pendingFile}
        t={t}
        lang={lang}
        existingCount={works.length}
        onClose={() => {
          setImportOpen(false);
          setPendingFile(null);
        }}
        onImportComplete={handleImportComplete}
      />

      {/* Field Engineer Live Entry Form */}
      <FieldEntryModal
        open={fieldEntryOpen}
        t={t}
        lang={lang}
        onClose={() => setFieldEntryOpen(false)}
        onAddWork={handleAddFieldEntry}
      />

      {/* Module C: Live In-App Geotagged Camera (Strictly No Gallery Uploads) */}
      <LiveCameraModal
        open={Boolean(cameraWork)}
        work={cameraWork}
        defaultSlot={cameraSlot}
        t={t}
        onClose={() => setCameraWork(null)}
        onSavePhoto={handleSavePhoto}
      />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold shadow-xl backdrop-blur-md ${
              toast.kind === 'err'
                ? 'border-red-400 bg-red-950/95 text-red-100'
                : 'border-amber-400/70 bg-emerald-950/95 text-amber-200'
            }`}
          >
            {toast.kind === 'err' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
