'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSubject, getFlashcards, getTopics, getFolders } from '@/lib/localActions';
import EditSubjectClient from './EditSubjectClient';

export default function EditSubjectPage() {
  const params = useParams();
  const router = useRouter();
  const subjectId = parseInt(params.id as string, 10);

  const [data, setData] = useState<{
    subject: any;
    flashcards: any[];
    topics: any[];
    folders: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const subject = await getSubject(subjectId);
      if (!subject) {
        router.replace('/');
        return;
      }
      const [flashcards, topics, folders] = await Promise.all([
        getFlashcards(subjectId),
        getTopics(subjectId),
        getFolders(),
      ]);
      setData({ subject, flashcards, topics, folders });
      setLoading(false);
    }
    load();
  }, [subjectId, router]);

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
    <EditSubjectClient
      subjectId={subjectId}
      initialName={data.subject.name}
      initialColor={data.subject.color}
      initialFolderId={data.subject.folder_id}
      flashcards={data.flashcards}
      topics={data.topics}
      folders={data.folders}
    />
  );
}
