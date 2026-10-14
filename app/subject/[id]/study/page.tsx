'use client';
import { useState, useEffect, Suspense } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { getSubject, getDailyQueue } from '@/lib/localActions';
import StudyClient from './StudyClient';

function StudyPageContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const id = params.id as string;
  const subjectId = parseInt(id);
  const rawTopicId = searchParams.get('topicId');
  const topicId = rawTopicId === 'general' ? 'general' : rawTopicId ? parseInt(rawTopicId) : null;

  const [subject, setSubject] = useState<any>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const s = await getSubject(subjectId);
      if (!s) {
        router.replace('/');
        return;
      }
      const q = await getDailyQueue(subjectId, topicId);
      if (q.length === 0) {
        router.replace(`/subject/${subjectId}`);
        return;
      }
      setSubject(s);
      setQueue(q);
      setLoading(false);
    }
    load();
  }, [subjectId, topicId, router]);

  if (loading || !subject) return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
        <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
      </div>
    </div>
  );

  return <StudyClient initialQueue={queue} subjectId={subjectId} subjectColor={subject.color} />;
}

export default function StudyPage() {
  return (
    <Suspense fallback={<div className="container"><p>Carregando...</p></div>}>
      <StudyPageContent />
    </Suspense>
  );
}
