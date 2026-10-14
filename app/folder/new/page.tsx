'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function FolderNewRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/subject/new');
  }, [router]);

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
        <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Redirecionando...</p>
      </div>
    </div>
  );
}
