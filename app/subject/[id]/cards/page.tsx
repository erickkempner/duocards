import { getSubject, getFlashcards, getTopics } from '@/app/actions';
import { redirect } from 'next/navigation';
import CardsClient from './CardsClient';

export default async function CardsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subjectId = parseInt(id);
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  const flashcards = await getFlashcards(subjectId);
  const topics = await getTopics(subjectId);

  return <CardsClient subjectId={subjectId} subjectName={subject.name} flashcards={flashcards} topics={topics} />;
}
