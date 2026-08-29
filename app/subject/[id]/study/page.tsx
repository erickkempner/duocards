import { getDailyQueue, getSubject, prepareDailyQueue } from '@/app/actions';
import { redirect } from 'next/navigation';
import StudyClient from './StudyClient';

export default async function StudyPage({ params }: { params: { id: string } }) {
  const subjectId = parseInt(params.id);
  const subject = await getSubject(subjectId);
  
  if (!subject) {
    redirect('/');
  }

  // Ensure queue is populated
  await prepareDailyQueue(subjectId);
  
  // Fetch queue
  const queue = await getDailyQueue(subjectId);
  
  if (queue.length === 0) {
    redirect(`/subject/${subjectId}`);
  }

  return <StudyClient initialQueue={queue} subjectId={subjectId} subjectColor={subject.color} />;
}
