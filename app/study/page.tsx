'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getAllDailyQueue } from '@/lib/localActions';
import StudyClient from '../subject/[id]/study/StudyClient';

export default function StudyAllPage() {
  const router = useRouter();
  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const q = await getAllDailyQueue();
      if (q.length === 0) {
        router.replace('/');
        return;
      }
      setQueue(q);
      setLoading(false);
    }
    load();
  }, [router]);

  if (loading) return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
        <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
      </div>
    </div>
  );

  return <StudyClient initialQueue={queue} subjectId={0} subjectColor="#58CC02" />;
}
