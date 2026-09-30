// Bidirectional sync between IndexedDB and Turso server
import {
  dbReplaceAll, dbPut,
  getPendingSyncActions, removeSyncAction,
  setLastSyncTime, getLastSyncTime,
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

    // Replace all local data with server data
    await dbReplaceAll('folders', data.folders ?? []);
    await dbReplaceAll('subjects', data.subjects ?? []);
    await dbReplaceAll('flashcards', data.flashcards ?? []);
    await dbReplaceAll('topics', data.topics ?? []);
    await dbReplaceAll('daily_reviews', data.daily_reviews ?? []);
    await dbReplaceAll('study_queue', data.study_queue ?? []);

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

  for (const action of pending) {
    const serverAction = SERVER_ACTIONS[action.action];
    if (!serverAction) {
      console.warn(`[DataSync] Unknown action: ${action.action}`);
      await removeSyncAction(action.id);
      continue;
    }

    try {
      await serverAction(...action.args);
      synced++;
    } catch (err) {
      console.error(`[DataSync] Failed to push ${action.action}:`, err);
    } finally {
      await removeSyncAction(action.id);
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
