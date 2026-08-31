import { getTopics } from '@/app/actions';
import NewCardClient from './NewCardClient';

export default async function NewCardPage({ 
  params,
  searchParams
}: { 
  params: Promise<{ id: string }>,
  searchParams: Promise<{ topicId?: string }>
}) {
  const { id } = await params;
  const { topicId: rawTopicId } = await searchParams;
  
  const subjectId = parseInt(id);
  const selectedTopicId = rawTopicId ? parseInt(rawTopicId) : null;
  const topics = await getTopics(subjectId);

  return <NewCardClient subjectId={subjectId} topics={topics} initialTopicId={selectedTopicId} />;
}
