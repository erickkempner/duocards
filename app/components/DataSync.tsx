'use client';

import { useEffect, useState, useCallback } from 'react';
import { fullSync, pushToServer } from '@/lib/dataSync';
import { getPendingSyncActions } from '@/lib/localDB';

export default function DataSync() {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [showBanner, setShowBanner] = useState(false);

  const doSync = useCallback(async () => {
    const ok = await fullSync();
    if (ok) {
      const pending = await getPendingSyncActions();
      setPendingCount(pending.length);
    }
  }, []);

  useEffect(() => {
    setIsOnline(navigator.onLine);

    // Initial sync
    if (navigator.onLine) {
      doSync();
    }

    const handleOnline = () => {
      setIsOnline(true);
      setShowBanner(false);
      console.log('[DataSync] Back online — syncing...');
      doSync();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setShowBanner(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Periodic sync every 5 minutes when online
    const interval = setInterval(() => {
      if (navigator.onLine) doSync();
    }, 5 * 60 * 1000);

    // Listen for sync requests from other parts of the app
    const handleSyncRequest = () => {
      if (navigator.onLine) pushToServer();
    };
    window.addEventListener('duocards-sync', handleSyncRequest);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('duocards-sync', handleSyncRequest);
      clearInterval(interval);
    };
  }, [doSync]);

  // Check pending count periodically
  useEffect(() => {
    const check = async () => {
      const pending = await getPendingSyncActions();
      setPendingCount(pending.length);
    };
    check();
    const interval = setInterval(check, 10000);
    return () => clearInterval(interval);
  }, []);

  if (!showBanner && isOnline) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9998,
        backgroundColor: isOnline ? '#58CC02' : '#FF9600',
        color: 'white',
        padding: '6px 16px',
        textAlign: 'center',
        fontFamily: 'Nunito, sans-serif',
        fontWeight: 700,
        fontSize: 13,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        transition: 'all 0.3s ease',
      }}
    >
      {isOnline ? (
        <>
          ✅ Sincronizando {pendingCount} alterações...
          <button
            onClick={() => setShowBanner(false)}
            style={{
              background: 'none', border: 'none', color: 'white',
              fontWeight: 900, cursor: 'pointer', fontSize: 16,
              padding: '0 4px',
            }}
          >
            ✕
          </button>
        </>
      ) : (
        <>
          📡 Modo offline — seus dados estão salvos localmente
          {pendingCount > 0 && ` (${pendingCount} pendentes)`}
        </>
      )}
    </div>
  );
}
