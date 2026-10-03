'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSubject, getFlashcards, getTopics } from '@/lib/localActions';
import CardsClient from './CardsClient';

export default function CardsPage() {
  const params = useParams();
  const router = useRouter();
  const subjectId = parseInt(params.id as string);

  const [data, setData] = useState<{
    subjectName: string;
    flashcards: any[];
    topics: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const subject = await getSubject(subjectId);
    if (!subject) {
      router.replace('/');
      return;
    }
    const [flashcards, topics] = await Promise.all([
      getFlashcards(subjectId),
      getTopics(subjectId),
    ]);
    setData({ subjectName: subject.name, flashcards, topics });
    setLoading(false);
  }, [subjectId, router]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) {
    return (
      <div className="container" style={{ paddingBottom: 90 }}>
        <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
          <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <CardsClient
      subjectId={subjectId}
      subjectName={data.subjectName}
      flashcards={data.flashcards}
      topics={data.topics}
      onReload={load}
    />
  );
}
