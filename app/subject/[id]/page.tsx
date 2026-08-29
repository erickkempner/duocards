import { getSubject, getDailyQueue, prepareDailyQueue } from '@/app/actions';
import Link from 'next/link';
import { ArrowLeft, Play, Plus } from 'lucide-react';
import { redirect } from 'next/navigation';

export default async function SubjectPage({ params }: { params: { id: string } }) {
  const subjectId = parseInt(params.id);
  const subject = await getSubject(subjectId);
  
  if (!subject) {
    redirect('/');
  }

  await prepareDailyQueue(subjectId);
  const queue = await getDailyQueue(subjectId);
  const pendingCount = queue.length;

  return (
    <div className="container">
      <Link href="/" className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      <div className="flex flex-col items-center mb-8 text-center">
        <div style={{ backgroundColor: subject.color, width: 80, height: 80, borderRadius: '50%', marginBottom: 16 }} />
        <h1 style={{ fontSize: 32 }}>{subject.name}</h1>
        <p style={{ color: 'var(--color-text-light)' }}>
          {pendingCount} flashcards para revisar hoje
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {pendingCount > 0 ? (
          <Link href={`/subject/${subjectId}/study`} className="btn btn-primary w-full" style={{ padding: 16, fontSize: 20 }}>
            <Play size={24} style={{ marginRight: 8 }} /> COMEÇAR REVISÃO
          </Link>
        ) : (
          <div className="card text-center mb-4" style={{ borderColor: 'var(--color-primary)' }}>
            <h3 style={{ color: 'var(--color-primary)' }}>Tudo Feito!</h3>
            <p>Você já revisou tudo de {subject.name} por hoje.</p>
          </div>
        )}
        
        <Link href={`/subject/${subjectId}/new-card`} className="btn btn-outline w-full" style={{ padding: 16, fontSize: 16 }}>
          <Plus size={20} style={{ marginRight: 8 }} /> ADICIONAR FLASHCARD
        </Link>
      </div>
    </div>
  );
}
