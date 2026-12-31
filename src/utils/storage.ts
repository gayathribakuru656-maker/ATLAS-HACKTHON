import type { EngineeringWork, Language } from '../types/atlas';
import { INITIAL_ATLAS_WORKS } from '../data/seed';

const WORKS_KEY = 'asr_atlas_works_v1';
const LANG_KEY = 'asr_atlas_lang_v1';
const ENGINEER_KEY = 'asr_atlas_engineer_v1';
const PHOTO_DB = 'asr_atlas_camera_media_v1';
const PHOTO_STORE = 'captured_photos';

function openPhotoDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(PHOTO_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(PHOTO_STORE)) {
        request.result.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function photosForWork(work: EngineeringWork) {
  return [work.previousPhoto, work.currentPhoto, ...(work.evidencePhotos ?? [])]
    .filter((photo) => photo?.dataUrl)
    .map((photo) => photo!);
}

function stripPhotoData(work: EngineeringWork): EngineeringWork {
  const strip = (photo: EngineeringWork['currentPhoto']) => photo ? { ...photo, dataUrl: '' } : undefined;
  return {
    ...work,
    previousPhoto: strip(work.previousPhoto),
    currentPhoto: strip(work.currentPhoto),
    evidencePhotos: work.evidencePhotos?.map((photo) => ({ ...photo, dataUrl: '' })),
  };
}

export async function hydrateStoredPhotos(works: EngineeringWork[]): Promise<EngineeringWork[]> {
  const db = await openPhotoDb();
  if (!db) return works;
  try {
    const records = await new Promise<Record<string, string>>((resolve) => {
      const request = db.transaction(PHOTO_STORE, 'readonly').objectStore(PHOTO_STORE).getAll();
      request.onsuccess = () => resolve(Object.fromEntries((request.result as Array<{ id: string; dataUrl: string }>).map((photo) => [photo.id, photo.dataUrl])));
      request.onerror = () => resolve({});
    });
    return works.map((work) => {
      const restore = (photo: EngineeringWork['currentPhoto']) => photo && !photo.dataUrl && records[photo.id] ? { ...photo, dataUrl: records[photo.id] } : photo;
      return { ...work, previousPhoto: restore(work.previousPhoto), currentPhoto: restore(work.currentPhoto), evidencePhotos: work.evidencePhotos?.map((photo) => restore(photo)!) };
    });
  } finally {
    db.close();
  }
}

export function loadWorksFromStorage(): EngineeringWork[] {
  try {
    const raw = localStorage.getItem(WORKS_KEY);
    if (!raw) return INITIAL_ATLAS_WORKS;
    const parsed = JSON.parse(raw);
    // Older app versions stored the complete user dataset as an array.
    if (Array.isArray(parsed)) {
      const merged = new Map(INITIAL_ATLAS_WORKS.map((work) => [work.id, work]));
      parsed.forEach((work) => merged.set(work.id, work));
      return Array.from(merged.values());
    }
    if (parsed?.version !== 2 || !Array.isArray(parsed.upserts) || !Array.isArray(parsed.deleted)) {
      return INITIAL_ATLAS_WORKS;
    }

    const merged = new Map(
      (parsed.cleared ? [] : INITIAL_ATLAS_WORKS).map((work) => [work.id, work])
    );
    parsed.deleted.forEach((id: string) => merged.delete(id));
    parsed.upserts.forEach((work: EngineeringWork) => merged.set(work.id, work));
    return Array.from(merged.values());
  } catch {
    return INITIAL_ATLAS_WORKS;
  }
}

export function saveWorksToStorage(works: EngineeringWork[]): { ok: boolean; quotaExceeded?: boolean } {
  try {
    const stored = localStorage.getItem(WORKS_KEY);
    let cleared = false;
    try {
      cleared = JSON.parse(stored ?? 'null')?.cleared === true;
    } catch {
      // Replace malformed or older saved state with the current patch format.
    }

    const initialById = new Map(INITIAL_ATLAS_WORKS.map((work) => [work.id, work]));
    const currentById = new Map(works.map((work) => [work.id, work]));
    const deleted = cleared
      ? []
      : INITIAL_ATLAS_WORKS.filter((work) => !currentById.has(work.id)).map((work) => work.id);
    const upserts = works.filter((work) => {
      const initial = cleared ? undefined : initialById.get(work.id);
      return !initial || JSON.stringify(initial) !== JSON.stringify(work);
    });

    const dbPromise = openPhotoDb();
    void dbPromise.then((db) => {
      if (!db) return;
      const tx = db.transaction(PHOTO_STORE, 'readwrite');
      for (const work of works) for (const photo of photosForWork(work)) tx.objectStore(PHOTO_STORE).put(photo);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });

    localStorage.setItem(WORKS_KEY, JSON.stringify({ version: 2, cleared, upserts: upserts.map(stripPhotoData), deleted }));
    return { ok: true };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'QuotaExceededError') {
      return { ok: false, quotaExceeded: true };
    }
    return { ok: false };
  }
}

export function clearWorksStorage(): void {
  try {
    localStorage.setItem(WORKS_KEY, JSON.stringify({ version: 2, cleared: true, upserts: [], deleted: [] }));
  } catch {
    // ignore
  }
}

export function loadLanguage(): Language {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'te' ? 'te' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}

export function loadEngineerName(): string {
  try {
    return localStorage.getItem(ENGINEER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveEngineerName(name: string): void {
  try {
    localStorage.setItem(ENGINEER_KEY, name);
  } catch {
    // ignore
  }
}
