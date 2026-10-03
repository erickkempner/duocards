// IndexedDB local database for offline-first operation
// Mirrors all Turso tables locally in the browser

const DB_NAME = 'duocards-local';
const DB_VERSION = 1;

let dbInstance: IDBDatabase | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);

    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };

    request.onupgradeneeded = () => {
      const db = request.result;

      // folders
      if (!db.objectStoreNames.contains('folders')) {
        db.createObjectStore('folders', { keyPath: 'id' });
      }

      // subjects
      if (!db.objectStoreNames.contains('subjects')) {
        const store = db.createObjectStore('subjects', { keyPath: 'id' });
        store.createIndex('folder_id', 'folder_id', { unique: false });
      }

      // flashcards
      if (!db.objectStoreNames.contains('flashcards')) {
        const store = db.createObjectStore('flashcards', { keyPath: 'id' });
        store.createIndex('subject_id', 'subject_id', { unique: false });
        store.createIndex('due_date', 'due_date', { unique: false });
        store.createIndex('topic_id', 'topic_id', { unique: false });
      }

      // topics
      if (!db.objectStoreNames.contains('topics')) {
        const store = db.createObjectStore('topics', { keyPath: 'id' });
        store.createIndex('subject_id', 'subject_id', { unique: false });
      }

      // user_stats (single row, id=1)
      if (!db.objectStoreNames.contains('user_stats')) {
        db.createObjectStore('user_stats', { keyPath: 'id' });
      }

      // daily_reviews
      if (!db.objectStoreNames.contains('daily_reviews')) {
        const store = db.createObjectStore('daily_reviews', { keyPath: 'id' });
        store.createIndex('review_date', 'review_date', { unique: true });
      }

      // study_queue
      if (!db.objectStoreNames.contains('study_queue')) {
        const store = db.createObjectStore('study_queue', { keyPath: 'id' });
        store.createIndex('flashcard_id', 'flashcard_id', { unique: true });
        store.createIndex('session_date', 'session_date', { unique: false });
      }

      // sync_queue — pending mutations to push to server
      if (!db.objectStoreNames.contains('sync_queue')) {
        const store = db.createObjectStore('sync_queue', { autoIncrement: true });
        store.createIndex('status', 'status', { unique: false });
      }

      // meta — stores last sync timestamp, next temp id, etc.
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
  });
}

// ─── Generic Helpers ────────────────────────────────────────────────

export async function dbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAllByIndex<T>(
  storeName: string,
  indexName: string,
  value: IDBValidKey,
): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const idx = tx.objectStore(storeName).index(indexName);
    const req = idx.getAll(value);
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function dbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbAdd(storeName: string, value: unknown): Promise<IDBValidKey> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).add(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbDelete(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbClear(storeName: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbCount(storeName: string): Promise<number> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ─── Bulk Operations (for sync) ─────────────────────────────────────

export async function dbBulkPut<T>(storeName: string, items: T[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbReplaceAll<T>(storeName: string, items: T[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ─── Temp ID Generator ──────────────────────────────────────────────
// Negative IDs for items created offline, to avoid conflicts with server IDs

let tempIdCounter = -1;

export async function getNextTempId(): Promise<number> {
  const meta = await dbGet<{ key: string; value: number }>('meta', 'tempIdCounter');
  const current = meta?.value ?? -1;
  const next = current - 1;
  await dbPut('meta', { key: 'tempIdCounter', value: next });
  tempIdCounter = next;
  return current;
}

// ─── Sync Queue ─────────────────────────────────────────────────────

export type SyncAction = {
  action: string;
  args: unknown[];
  tempId?: number;       // local temp ID if a creation
  tempIds?: number[];    // local temp IDs when one action creates several rows (cloze)
  createdAt: number;     // timestamp
};

export const SYNC_REQUEST_EVENT = 'duocards-sync';

export async function queueSync(syncAction: SyncAction): Promise<void> {
  await dbAdd('sync_queue', { ...syncAction, status: 'pending' });
  // Ask the DataSync component to push soon, so changes don't sit only in
  // this browser's storage (where they can be lost) for minutes.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SYNC_REQUEST_EVENT));
  }
}

export async function getPendingSyncActions(): Promise<(SyncAction & { id: number; status: string })[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sync_queue', 'readonly');
    const store = tx.objectStore('sync_queue');
    const request = store.openCursor();
    const results: (SyncAction & { id: number; status: string })[] = [];

    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const value = cursor.value as SyncAction & { status: string };
        if (value.status === 'pending') {
          results.push({ ...value, id: cursor.key as number });
        }
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    request.onerror = () => reject(request.error);
  });
}

export async function clearSyncQueue(): Promise<void> {
  await dbClear('sync_queue');
}

export async function removeSyncAction(key: IDBValidKey): Promise<void> {
  await dbDelete('sync_queue', key);
}

// ─── Meta ───────────────────────────────────────────────────────────

export async function getLastSyncTime(): Promise<number> {
  const meta = await dbGet<{ key: string; value: number }>('meta', 'lastSyncTime');
  return meta?.value ?? 0;
}

export async function setLastSyncTime(time: number): Promise<void> {
  await dbPut('meta', { key: 'lastSyncTime', value: time });
}

// ─── Temp ID → Server ID map ────────────────────────────────────────
// When an item created offline (negative temp ID) reaches the server, we
// record its real ID so later queued actions that still reference the temp
// ID (e.g. a flashcard created inside a just-created topic) can be fixed
// before being sent. Temp IDs share one counter, so one map covers all stores.

export async function getTempIdMap(): Promise<Map<number, number>> {
  const meta = await dbGet<{ key: string; value: [number, number][] }>('meta', 'tempIdMap');
  return new Map(meta?.value ?? []);
}

export async function saveTempIdMap(map: Map<number, number>): Promise<void> {
  await dbPut('meta', { key: 'tempIdMap', value: Array.from(map.entries()) });
}

/** Returns the server ID for a temp ID if it has already been synced. */
export async function resolveTempId(id: number): Promise<number | null> {
  if (!(id < 0)) return null;
  const map = await getTempIdMap();
  return map.get(id) ?? null;
}

// ─── Utility ────────────────────────────────────────────────────────

export function getToday(): string {
  return new Date().toISOString().split('T')[0];
}
