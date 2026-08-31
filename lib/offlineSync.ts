import { answerCard, finishSession } from '../app/actions';

const QUEUE_KEY = 'duocards_offline_sync_queue';

type SyncAction = 
  | { type: 'ANSWER_CARD'; payload: Parameters<typeof answerCard> }
  | { type: 'FINISH_SESSION'; payload: Parameters<typeof finishSession> };

export function queueOfflineAction(action: SyncAction) {
  if (typeof window === 'undefined') return;
  
  try {
    const existing = localStorage.getItem(QUEUE_KEY);
    const queue: SyncAction[] = existing ? JSON.parse(existing) : [];
    queue.push(action);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    console.log('[OfflineSync] Action queued:', action.type);
  } catch (e) {
    console.error('[OfflineSync] Failed to queue action', e);
  }
}

export async function processOfflineQueue() {
  if (typeof window === 'undefined' || !navigator.onLine) return;

  const existing = localStorage.getItem(QUEUE_KEY);
  if (!existing) return;

  let queue: SyncAction[] = [];
  try {
    queue = JSON.parse(existing);
  } catch (e) {
    localStorage.removeItem(QUEUE_KEY);
    return;
  }

  if (queue.length === 0) return;

  console.log(`[OfflineSync] Processing ${queue.length} queued actions...`);
  
  const failedQueue: SyncAction[] = [];

  for (const action of queue) {
    try {
      if (action.type === 'ANSWER_CARD') {
        await answerCard(...action.payload);
      } else if (action.type === 'FINISH_SESSION') {
        await finishSession(...action.payload);
      }
    } catch (e) {
      console.error(`[OfflineSync] Failed to sync action ${action.type}`, e);
      failedQueue.push(action); // Keep it for next time
    }
  }

  if (failedQueue.length > 0) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(failedQueue));
    console.log(`[OfflineSync] ${failedQueue.length} actions failed and remain in queue.`);
  } else {
    localStorage.removeItem(QUEUE_KEY);
    console.log('[OfflineSync] All queued actions synced successfully!');
  }
}

// Hook to setup listeners
export function setupOfflineSyncListeners() {
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      console.log('[OfflineSync] Back online! Processing queue...');
      processOfflineQueue();
    });
    
    // Also try processing when the app loads
    processOfflineQueue();
  }
}
