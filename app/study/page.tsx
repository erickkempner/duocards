import { getAllDailyQueue } from '@/app/actions';
import { redirect } from 'next/navigation';
import StudyClient from '../subject/[id]/study/StudyClient';

export const dynamic = 'force-dynamic';

export default async function StudyAllPage() {
  const queue = await getAllDailyQueue();

  if (queue.length === 0) redirect('/');

  // Use subjectId=0 as a flag for "all subjects" mode
  return <StudyClient initialQueue={queue} subjectId={0} subjectColor="#58CC02" />;
}
