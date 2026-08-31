import { getSubject, getDailyQueue, getSubjectStats } from '@/app/actions';
import Link from 'next/link';
import { ArrowLeft, Play, Plus, BookOpen, CalendarCheck, Sparkles } from 'lucide-react';
import { redirect } from 'next/navigation';

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subjectId = parseInt(id);
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  const queue = await getDailyQueue(subjectId);
  const stats = await getSubjectStats(subjectId);
  const pendingCount = queue.length;
  const isDoneToday = pendingCount === 0 && Number(stats?.total ?? 0) > 0;

  return (
    <div className="container fade-in" style={{ paddingBottom: 90 }}>
      <Link href="/" className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>

      <div className="flex flex-col items-center mb-8 text-center fade-in-delayed" style={{ animationDelay: '0.05s' }}>
        <div style={{ backgroundColor: subject.color, width: 80, height: 80, borderRadius: '50%', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <BookOpen color="white" size={36} />
        </div>
        <h1 style={{ fontSize: 32 }}>{subject.name}</h1>
        <p style={{ color: 'var(--color-text-light)' }}>{stats?.total ?? 0} flashcards no total</p>
      </div>

      {/* Stats row */}
      {stats && Number(stats.total) > 0 && (
        <div className="fade-in-delayed" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 24, animationDelay: '0.1s' }}>
          <div className="card text-center" style={{ padding: '16px 8px' }}>
            <p style={{ fontSize: 26, fontWeight: 900, color: '#1CB0F6', margin: 0 }}>{stats.new_cards ?? 0}</p>
            <p style={{ fontSize: 12, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Novos</p>
          </div>
          <div className="card text-center" style={{ padding: '16px 8px' }}>
            <p style={{ fontSize: 26, fontWeight: 900, color: '#FF9600', margin: 0 }}>{pendingCount}</p>
            <p style={{ fontSize: 12, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Para Hoje</p>
          </div>
          <div className="card text-center" style={{ padding: '16px 8px' }}>
            <p style={{ fontSize: 26, fontWeight: 900, color: '#58CC02', margin: 0 }}>{stats.scheduled ?? 0}</p>
            <p style={{ fontSize: 12, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Agendados</p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 fade-in-delayed" style={{ animationDelay: '0.15s' }}>
        {isDoneToday ? (
          <div className="card text-center" style={{ borderColor: 'var(--color-primary)', backgroundColor: '#EBF8E1', marginBottom: 4 }}>
            <CalendarCheck size={40} color="var(--color-primary)" style={{ margin: '0 auto 8px' }} />
            <h3 style={{ color: 'var(--color-primary)' }}>Tudo em dia!</h3>
            <p style={{ color: 'var(--color-text-light)' }}>Volte amanhã para continuar progredindo.</p>
          </div>
        ) : pendingCount > 0 ? (
          <Link href={`/subject/${subjectId}/study`} className="btn btn-primary w-full" style={{ padding: 16, fontSize: 20, gap: 8 }}>
            <Play size={22} /> ESTUDAR AGORA ({pendingCount} cards)
          </Link>
        ) : (
          <div className="card text-center" style={{ padding: 20 }}>
            <Sparkles size={32} color="var(--color-warning)" style={{ margin: '0 auto 8px' }} />
            <p style={{ color: 'var(--color-text-light)' }}>Adicione flashcards para começar!</p>
          </div>
        )}

        <Link href={`/subject/${subjectId}/new-card`} className="btn btn-outline w-full" style={{ padding: 14, fontSize: 16 }}>
          <Plus size={20} /> ADICIONAR FLASHCARD
        </Link>
      </div>
    </div>
  );
}
