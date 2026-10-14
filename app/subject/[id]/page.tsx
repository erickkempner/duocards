'use client';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSubject, getDailyQueue, getSubjectStats, getTopics, createTopic } from '@/lib/localActions';
import Link from 'next/link';
import { ArrowLeft, Play, Plus, BookOpen, CalendarCheck, Sparkles, Edit, FolderOpen } from 'lucide-react';
import ImportJsonModal from '@/app/components/ImportJsonModal';

export default function SubjectPage() {
  const params = useParams();
  const router = useRouter();
  const subjectId = parseInt(params.id as string);

  const [subject, setSubject] = useState<any>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [topics, setTopics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [topicName, setTopicName] = useState('');

  const load = async () => {
    const s = await getSubject(subjectId);
    if (!s) {
      router.push('/');
      return;
    }
    setSubject(s);
    
    const q = await getDailyQueue(subjectId);
    const st = await getSubjectStats(subjectId);
    const ts = await getTopics(subjectId);
    
    setQueue(q);
    setStats(st);
    setTopics(ts);
    setLoading(false);
  };

  useEffect(() => {
    load();

    const handleReload = () => load();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') load();
    };

    window.addEventListener('focus', handleReload);
    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('duocards-cards-changed', handleReload);

    return () => {
      window.removeEventListener('focus', handleReload);
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('duocards-cards-changed', handleReload);
    };
  }, [subjectId]);

  if (loading || !subject) return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
        <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
      </div>
    </div>
  );

  const pendingCount = queue.length;
  const isDoneToday = pendingCount === 0 && Number(stats?.total ?? 0) > 0;
  const totalCardsInTopics = topics.reduce((sum, t) => sum + (Number(t.total_cards) || 0), 0);
  const generalCardsCount = Math.max(0, (Number(stats?.total) || 0) - totalCardsInTopics);
  const generalPendingCount = queue.filter(c => !c.topic_id).length;

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (topicName.trim()) {
      await createTopic(subjectId, topicName.trim());
      setTopicName('');
      const ts = await getTopics(subjectId);
      setTopics(ts);
    }
  };

  return (
    <div className="container fade-in" style={{ paddingBottom: 90 }}>
      <Link href={subject.folder_id ? `/folder/${subject.folder_id}` : "/"} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>

      <div className="flex flex-col items-center mb-8 text-center fade-in-delayed" style={{ animationDelay: '0.05s', position: 'relative' }}>
        <Link href={`/subject/${subjectId}/edit`} style={{ position: 'absolute', right: 0, top: 0, color: 'var(--color-text-light)' }}>
          <div className="btn btn-outline" style={{ padding: 8 }}>
            <Edit size={20} />
          </div>
        </Link>

        <div style={{ backgroundColor: subject.color, width: 80, height: 80, borderRadius: '50%', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <FolderOpen color="white" size={36} />
        </div>
        <h1 style={{ fontSize: 32 }}>{subject.name}</h1>
        <p style={{ color: 'var(--color-text-light)' }}>
          {stats?.total ?? 0} {Number(stats?.total ?? 0) === 1 ? 'flashcard' : 'flashcards'} no total
        </p>
        {Number(stats?.total ?? 0) > 0 && (
          <Link href={`/subject/${subjectId}/cards`} style={{ color: 'var(--color-secondary)', fontSize: 13, fontWeight: 700, textDecoration: 'none', marginTop: 4 }}>
            Ver todos os flashcards →
          </Link>
        )}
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

        {/* Import JSON - Desktop only */}
        <ImportJsonModal 
          subjectId={subjectId}
          topics={topics}
          onImportComplete={load}
          buttonLabel="📋 IMPORTAR QUESTÕES DO GEMINI"
        />
      </div>

      {/* Tópicos / Submatérias */}
      <div className="fade-in-delayed" style={{ marginTop: 40, animationDelay: '0.2s' }}>
        <div className="flex justify-between items-center mb-4">
          <h2 style={{ fontSize: 20, margin: 0 }}>Assuntos</h2>
        </div>
        
        <div className="flex flex-col gap-3" style={{ marginBottom: 40 }}>
          {/* Pasta Geral / Sem Assunto */}
          {generalCardsCount > 0 && (
            <div className="card card-interactive flex justify-between items-center" style={{ padding: '16px 20px', borderLeft: '4px solid var(--color-secondary)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Geral (Sem Assunto)</h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-light)' }}>
                  {generalCardsCount} {generalCardsCount === 1 ? 'card' : 'cards'}
                </p>
              </div>
              {generalPendingCount > 0 ? (
                <Link href={`/subject/${subjectId}/study?topicId=general`} className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 14 }}>
                  Estudar ({generalPendingCount})
                </Link>
              ) : (
                <span className="btn btn-outline" style={{ padding: '8px 16px', fontSize: 14, opacity: 0.5 }}>Em dia</span>
              )}
            </div>
          )}

          {topics.map(topic => {
            const topicPending = topic.due_count;
            return (
              <div key={topic.id} className="card card-interactive flex justify-between items-center" style={{ padding: '16px 20px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{topic.name}</h3>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-light)' }}>
                    {topic.total_cards} {topic.total_cards === 1 ? 'card' : 'cards'}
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
          {topics.length === 0 && generalCardsCount === 0 && (
            <p style={{ color: 'var(--color-text-light)', textAlign: 'center', margin: '16px 0' }}>
              Nenhum assunto criado ainda. Crie um assunto abaixo ou adicione cards na pasta Geral.
            </p>
          )}
        </div>

        {/* Create Topic Form */}
        <form onSubmit={handleCreateTopic} className="flex gap-2">
          <input 
            type="text" 
            value={topicName}
            onChange={(e) => setTopicName(e.target.value)}
            placeholder="Novo assunto (ex: Álgebra)" 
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
