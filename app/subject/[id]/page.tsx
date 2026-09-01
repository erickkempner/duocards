import { getSubject, getDailyQueue, getSubjectStats, getTopics } from '@/app/actions';
import Link from 'next/link';
import { ArrowLeft, Play, Plus, BookOpen, CalendarCheck, Sparkles, Edit } from 'lucide-react';
import { redirect } from 'next/navigation';

export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subjectId = parseInt(id);
  const subject = await getSubject(subjectId);

  if (!subject) redirect('/');

  const queue = await getDailyQueue(subjectId);
  const stats = await getSubjectStats(subjectId);
  const topics = await getTopics(subjectId);
  const pendingCount = queue.length;
  const isDoneToday = pendingCount === 0 && Number(stats?.total ?? 0) > 0;

  return (
    <div className="container fade-in" style={{ paddingBottom: 90 }}>
      <Link href="/" className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>

      <div className="flex flex-col items-center mb-8 text-center fade-in-delayed" style={{ animationDelay: '0.05s', position: 'relative' }}>
        <Link href={`/subject/${subjectId}/edit`} style={{ position: 'absolute', right: 0, top: 0, color: 'var(--color-text-light)' }}>
          <div className="btn btn-outline" style={{ padding: 8 }}>
            <Edit size={20} />
          </div>
        </Link>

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
        <Link href={`/subject/${subjectId}/cards`} className="btn btn-outline w-full" style={{ padding: 14, fontSize: 16, color: 'var(--color-text-light)' }}>
          <Edit size={18} /> GERENCIAR FLASHCARDS
        </Link>
      </div>

      {/* Tópicos / Submatérias */}
      <div className="fade-in-delayed" style={{ marginTop: 40, animationDelay: '0.2s' }}>
        <div className="flex justify-between items-center mb-4">
          <h2 style={{ fontSize: 20, margin: 0 }}>Submatérias</h2>
        </div>
        
        <div className="flex flex-col gap-3" style={{ marginBottom: 40 }}>
          {topics.map(topic => {
            const topicPending = topic.due_count;
            return (
              <div key={topic.id} className="card card-interactive flex justify-between items-center" style={{ padding: '16px 20px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{topic.name}</h3>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-light)' }}>
                    {topic.total_cards} cards
                  </p>
                </div>
                {topicPending > 0 ? (
                  <Link href={`/subject/${subjectId}/study?topicId=${topic.id}`} className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 14 }}>
                    Estudar ({topicPending})
                  </Link>
                ) : topic.total_cards > 0 ? (
                  <span className="btn btn-outline" style={{ padding: '8px 16px', fontSize: 14, opacity: 0.5 }}>Em dia</span>
                ) : (
                  <Link href={`/subject/${subjectId}/new-card?topicId=${topic.id}`} className="btn btn-outline" style={{ padding: '8px 16px', fontSize: 14 }}>
                    + Cards
                  </Link>
                )}
              </div>
            );
          })}
          {topics.length === 0 && (
            <p style={{ color: 'var(--color-text-light)', textAlign: 'center', margin: '16px 0' }}>
              Nenhuma submatéria criada.
            </p>
          )}
        </div>

        {/* Create Topic Form */}
        <form action={async (formData) => {
          'use server';
          const name = formData.get('name') as string;
          if (name.trim()) {
            const { createTopic } = await import('@/app/actions');
            await createTopic(subjectId, name.trim());
          }
        }} className="flex gap-2">
          <input 
            type="text" 
            name="name" 
            placeholder="Nova submatéria (ex: Álgebra)" 
            className="input-field" 
            style={{ flex: 1 }}
            required 
          />
          <button type="submit" className="btn btn-primary" style={{ padding: '0 20px' }}>
            <Plus size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}
