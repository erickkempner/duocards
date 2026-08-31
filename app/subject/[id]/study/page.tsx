import { getSubject, getDailyQueue } from '@/app/actions';
import { redirect } from 'next/navigation';
import StudyClient from './StudyClient';

export default async function StudyPage({ 
  params,
  searchParams 
}: { 
  params: Promise<{ id: string }>,
  searchParams: Promise<{ topicId?: string }>
}) {
  const { id } = await params;
  const { topicId: rawTopicId } = await searchParams;
  const subjectId = parseInt(id);
  const topicId = rawTopicId ? parseInt(rawTopicId) : null;
  
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  const queue = await getDailyQueue(subjectId, topicId);

  if (queue.length === 0) redirect(`/subject/${subjectId}`);

  return <StudyClient initialQueue={queue} subjectId={subjectId} subjectColor={subject.color} />;
}
