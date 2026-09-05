import { getSubject, getFlashcards, getTopics, getFolders } from '@/app/actions';
import { redirect } from 'next/navigation';
import EditSubjectClient from './EditSubjectClient';

export default async function EditSubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const subjectId = parseInt(resolvedParams.id, 10);
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  const flashcards = await getFlashcards(subjectId);
  const topics = await getTopics(subjectId);
  const folders = await getFolders();

  return <EditSubjectClient 
    subjectId={subjectId} 
    initialName={subject.name} 
    initialColor={subject.color} 
    initialFolderId={subject.folder_id}
    flashcards={flashcards}
    topics={topics}
    folders={folders}
  />;
}
