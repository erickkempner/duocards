// Bidirectional sync between IndexedDB and Turso server
import {
  dbReplaceAll, dbPut, dbGetAll, dbGet, dbDelete,
  getPendingSyncActions, removeSyncAction,
  setLastSyncTime, getLastSyncTime,
  getTempIdMap, saveTempIdMap
} from './localDB';

// Server actions — imported dynamically to avoid bundling server code
import {
  createFolder as serverCreateFolder,
  updateFolder as serverUpdateFolder,
  deleteFolder as serverDeleteFolder,
  createSubject as serverCreateSubject,
  editSubject as serverEditSubject,
  deleteSubject as serverDeleteSubject,
  updateSubjectFolder as serverUpdateSubjectFolder,
  createTopic as serverCreateTopic,
  editTopic as serverEditTopic,
  deleteTopic as serverDeleteTopic,
  createFlashcard as serverCreateFlashcard,
  createClozeFlashcards as serverCreateClozeFlashcards,
  createMultipleChoiceFlashcard as serverCreateMultipleChoiceFlashcard,
  editFlashcard as serverEditFlashcard,
  deleteFlashcard as serverDeleteFlashcard,
  answerCard as serverAnswerCard,
  finishSession as serverFinishSession,
  savePushSubscription as serverSavePushSubscription,
  removePushSubscription as serverRemovePushSubscription,
} from '../app/actions';

type ServerActionMap = Record<string, (...args: any[]) => Promise<any>>;

const SERVER_ACTIONS: ServerActionMap = {
  createFolder: serverCreateFolder,
  updateFolder: serverUpdateFolder,
  deleteFolder: serverDeleteFolder,
  createSubject: serverCreateSubject,
  editSubject: serverEditSubject,
  deleteSubject: serverDeleteSubject,
  updateSubjectFolder: serverUpdateSubjectFolder,
  createTopic: serverCreateTopic,
  editTopic: serverEditTopic,
  deleteTopic: serverDeleteTopic,
  createFlashcard: serverCreateFlashcard,
  createClozeFlashcards: serverCreateClozeFlashcards,
  createMultipleChoiceFlashcard: serverCreateMultipleChoiceFlashcard,
  editFlashcard: serverEditFlashcard,
  deleteFlashcard: serverDeleteFlashcard,
  answerCard: serverAnswerCard,
  finishSession: serverFinishSession,
  savePushSubscription: serverSavePushSubscription,
  removePushSubscription: serverRemovePushSubscription,
};

let isSyncing = false;

// ─── Pull: Server → IndexedDB ───────────────────────────────────────

let cleanupDone = false;

export async function pullFromServer(): Promise<boolean> {
  if (!navigator.onLine) return false;

  try {
    // Run server-side cleanup once per session to remove duplicate folders/subjects
    if (!cleanupDone) {
      try {
        await fetch('/api/cleanup', { method: 'POST' });
        cleanupDone = true;
      } catch {
        // Non-critical — continue with pull even if cleanup fails
      }
    }

    const res = await fetch('/api/sync');
    if (!res.ok) return false;

    const data = await res.json();

    // Check for pending deletes so we don't restore locally-deleted items
    const pending = await getPendingSyncActions();
    const pendingDeletes = new Map<string, Set<unknown>>();
    for (const action of pending) {
      if (action.action.startsWith('delete') && action.args.length > 0) {
        // Map action name to store name
        const storeMap: Record<string, string> = {
          deleteFolder: 'folders',
          deleteSubject: 'subjects',
          deleteFlashcard: 'flashcards',
          deleteTopic: 'topics',
        };
        const store = storeMap[action.action];
        if (store) {
          if (!pendingDeletes.has(store)) pendingDeletes.set(store, new Set());
          pendingDeletes.get(store)!.add(action.args[0]);
        }
      }
    }

    const filterDeleted = (storeName: string, items: any[]) => {
      const deletedIds = pendingDeletes.get(storeName);
      if (!deletedIds || deletedIds.size === 0) return items;
      return items.filter((item: any) => !deletedIds.has(item.id) && !deletedIds.has(Number(item.id)));
    };

    // Normalize ID fields to numbers — libsql/Turso can return integers as
    // strings or bigints, which causes type-mismatch issues in IndexedDB keys.
    const normalizeIds = (items: any[]) =>
      items.map((item: any) => {
        const out = { ...item };
        for (const key of ['id', 'subject_id', 'topic_id', 'folder_id', 'flashcard_id']) {
          if (out[key] != null) out[key] = Number(out[key]);
        }
        return out;
      });

    // Merge server items with any locally created items that haven't been pushed yet (id < 0)
    const mergeWithPending = async (storeName: string, serverItems: any[]) => {
      const localItems = await dbGetAll<any>(storeName);
      const pendingCreations = localItems.filter((item: any) => typeof item.id === 'number' && item.id < 0);
      return [...serverItems, ...pendingCreations];
    };

    // Replace all local data with server data (preserving pending creates and minus pending deletes)
    await dbReplaceAll('folders', await mergeWithPending('folders', normalizeIds(filterDeleted('folders', data.folders ?? []))));
    await dbReplaceAll('subjects', await mergeWithPending('subjects', normalizeIds(filterDeleted('subjects', data.subjects ?? []))));
    await dbReplaceAll('flashcards', await mergeWithPending('flashcards', normalizeIds(filterDeleted('flashcards', data.flashcards ?? []))));
    await dbReplaceAll('topics', await mergeWithPending('topics', normalizeIds(filterDeleted('topics', data.topics ?? []))));
    await dbReplaceAll('daily_reviews', normalizeIds(data.daily_reviews ?? []));
    await dbReplaceAll('study_queue', normalizeIds(data.study_queue ?? []));

    if (data.user_stats) {
      await dbPut('user_stats', { ...data.user_stats, id: Number(data.user_stats.id) });
    }

    await setLastSyncTime(data.synced_at ?? Date.now());
    console.log('[DataSync] Pull complete');
    return true;
  } catch (err) {
    console.error('[DataSync] Pull failed:', err);
    return false;
  }
}

// ─── Push: IndexedDB queue → Server ─────────────────────────────────

export async function pushToServer(): Promise<number> {
  if (!navigator.onLine) return 0;

  const pending = await getPendingSyncActions();
  if (pending.length === 0) return 0;

  console.log(`[DataSync] Pushing ${pending.length} queued actions...`);
  let synced = 0;
  
  // Get the current temp ID map
  const tempIdMap = await getTempIdMap();

  for (const action of pending) {
    const serverAction = SERVER_ACTIONS[action.action];
    if (!serverAction) {
      console.warn(`[DataSync] Unknown action: ${action.action}`);
      await removeSyncAction(action.id);
      continue;
    }

    try {
      // Deeply resolve any temp IDs in action.args
      const resolveArgs = (obj: any): any => {
        if (Array.isArray(obj)) {
          return obj.map(resolveArgs);
        } else if (obj !== null && typeof obj === 'object') {
          const newObj: any = {};
          for (const key in obj) {
            newObj[key] = resolveArgs(obj[key]);
          }
          return newObj;
        } else if (typeof obj === 'number' && obj < 0) {
          // It's a temp ID, resolve it if possible
          return tempIdMap.has(obj) ? tempIdMap.get(obj) : obj;
        }
        return obj;
      };

      const resolvedArgs = resolveArgs(action.args);

      const returnedId = await serverAction(...resolvedArgs);
      
      // Save ID mapping and update local items in IndexedDB
      let mapUpdated = false;
      const storeMap: Record<string, string> = {
        createFolder: 'folders',
        createSubject: 'subjects',
        createFlashcard: 'flashcards',
        createTopic: 'topics',
        createMultipleChoiceFlashcard: 'flashcards',
      };

      if (action.tempId !== undefined && typeof returnedId === 'number') {
        tempIdMap.set(action.tempId, returnedId);
        mapUpdated = true;
        const store = storeMap[action.action];
        if (store) {
          try {
            const item = await dbGet<any>(store, action.tempId);
            if (item) {
              await dbDelete(store, action.tempId);
              await dbPut(store, { ...item, id: returnedId });
            }
          } catch (e) {
            console.error('[DataSync] Error replacing tempId in local store:', e);
          }
        }
      }
      if (action.tempIds !== undefined && Array.isArray(returnedId)) {
        for (let index = 0; index < action.tempIds.length; index++) {
          const tempId = action.tempIds[index];
          const realId = returnedId[index];
          if (typeof realId === 'number') {
            tempIdMap.set(tempId, realId);
            mapUpdated = true;
            try {
              const item = await dbGet<any>('flashcards', tempId);
              if (item) {
                await dbDelete('flashcards', tempId);
                await dbPut('flashcards', { ...item, id: realId });
              }
            } catch (e) {
              console.error('[DataSync] Error replacing tempIds in local store:', e);
            }
          }
        }
      }
      if (mapUpdated) {
        await saveTempIdMap(tempIdMap);
      }

      await removeSyncAction(action.id);
      synced++;
    } catch (err) {
      console.error(`[DataSync] Failed to push ${action.action}:`, err);
      // Keep the action in the queue so it can be retried on next sync
    }
  }

  console.log(`[DataSync] Pushed ${synced}/${pending.length} actions`);
  return synced;
}

// ─── Full Sync: Push pending → Pull fresh data ──────────────────────

export async function fullSync(): Promise<boolean> {
  if (isSyncing || !navigator.onLine) return false;
  isSyncing = true;

  try {
    // Push local changes first
    await pushToServer();

    // Then pull fresh data from server
    const ok = await pullFromServer();

    return ok;
  } catch (err) {
    console.error('[DataSync] Full sync error:', err);
    return false;
  } finally {
    isSyncing = false;
  }
}

// ─── Quick Sync (debounced) ─────────────────────────────────────────

let syncTimeout: ReturnType<typeof setTimeout> | null = null;

export function scheduleSyncSoon() {
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    fullSync();
    syncTimeout = null;
  }, 2000);
}

export function isSyncInProgress() {
  return isSyncing;
}
