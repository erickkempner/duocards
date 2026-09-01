import { getSubject, getFlashcards, getTopics } from '@/app/actions';
import { redirect } from 'next/navigation';
import EditSubjectClient from './EditSubjectClient';

export default async function EditSubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subjectId = parseInt(id);
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  const flashcards = await getFlashcards(subjectId);
  const topics = await getTopics(subjectId);

  return <EditSubjectClient 
    subjectId={subjectId} 
    initialName={subject.name} 
    initialColor={subject.color} 
    flashcards={flashcards}
    topics={topics}
  />;
}
