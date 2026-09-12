'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Home, BarChart2 } from 'lucide-react';

export default function BottomNav() {
  const pathname = usePathname();
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isHome = pathname === '/';
  const isStats = pathname === '/stats';

  // Só exibir na home e na página de stats
  if (!isHome && !isStats) return null;

  return (
    <nav style={{
      position: 'fixed',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: 'white',
      borderTop: '2px solid var(--color-border)',
      display: 'flex',
      zIndex: 100,
      maxWidth: 600,
      margin: '0 auto',
    }}>
      <Link href="/" style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '10px 0 14px',
        textDecoration: 'none',
        gap: 4,
        color: isHome ? 'var(--color-primary)' : 'var(--color-text-light)',
        borderTop: isHome ? '3px solid var(--color-primary)' : '3px solid transparent',
        fontWeight: 800,
        fontSize: 11,
      }}>
        <Home size={22} />
        INÍCIO
      </Link>

      <Link href="/stats" style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '10px 0 14px',
        textDecoration: 'none',
        gap: 4,
        color: isStats ? '#1CB0F6' : 'var(--color-text-light)',
        borderTop: isStats ? '3px solid #1CB0F6' : '3px solid transparent',
        fontWeight: 800,
        fontSize: 11,
      }}>
        <BarChart2 size={22} />
        ESTATÍSTICAS
      </Link>

      {!isOnline && (
        <div style={{
          position: 'absolute',
          top: -6,
          right: 16,
          width: 8,
          height: 8,
          borderRadius: '50%',
          backgroundColor: '#FF9600',
        }} title="Offline" />
      )}
    </nav>
  );
}
