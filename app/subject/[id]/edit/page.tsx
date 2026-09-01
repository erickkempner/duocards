import { getSubject } from '@/app/actions';
import { redirect } from 'next/navigation';
import EditSubjectClient from './EditSubjectClient';

export default async function EditSubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subjectId = parseInt(id);
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  return <EditSubjectClient subjectId={subjectId} initialName={subject.name} initialColor={subject.color} />;
}
