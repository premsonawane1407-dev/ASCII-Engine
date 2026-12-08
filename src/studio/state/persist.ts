/**
 * Browser persistence: the project document in localStorage (small, synchronous) and the loaded media file in
 * IndexedDB (large, binary). Everything is optional — a browser that refuses storage just starts fresh.
 */

const DB_NAME = 'ascii-studio';
const STORE = 'kv';
const PROJECT_KEY = 'ascii-studio.project.v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB error'));
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB error'));
    });
  } finally {
    db.close();
  }
}

export interface StoredMedia {
  name: string;
  type: string;
  blob: Blob;
}

export const saveMedia = (m: StoredMedia): Promise<IDBValidKey> => tx('readwrite', (s) => s.put(m, 'media'));
export const loadMedia = (): Promise<StoredMedia | undefined> => tx<StoredMedia | undefined>('readonly', (s) => s.get('media')).catch(() => undefined);
export const clearMedia = (): Promise<undefined> => tx<undefined>('readwrite', (s) => s.delete('media')).catch(() => undefined);

export function saveProjectJson(json: string): boolean {
  try {
    localStorage.setItem(PROJECT_KEY, json);
    return true;
  } catch {
    return false;
  }
}

export function loadProjectJson(): string | null {
  try {
    return localStorage.getItem(PROJECT_KEY);
  } catch {
    return null;
  }
}

export function clearProjectJson(): void {
  try {
    localStorage.removeItem(PROJECT_KEY);
  } catch {
    /* ignore */
  }
}
