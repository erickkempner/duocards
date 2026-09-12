'use client';

import { useState, useEffect, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { getTopics } from '@/lib/localActions';
import NewCardClient from './NewCardClient';

function NewCardPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const subjectId = parseInt(params.id as string);
  const rawTopicId = searchParams.get('topicId');
  const selectedTopicId = rawTopicId ? parseInt(rawTopicId) : null;

  const [topics, setTopics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const t = await getTopics(subjectId);
      setTopics(t);
      setLoading(false);
    }
    load();
  }, [subjectId]);

  if (loading) {
    return (
      <div className="container" style={{ paddingBottom: 90 }}>
        <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
          <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
        </div>
      </div>
    );
  }

  return <NewCardClient subjectId={subjectId} topics={topics} initialTopicId={selectedTopicId} />;
}

export default function NewCardPage() {
  return (
    <Suspense fallback={
      <div className="container" style={{ paddingBottom: 90 }}>
        <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
          <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
        </div>
      </div>
    }>
      <NewCardPageInner />
    </Suspense>
  );
}
