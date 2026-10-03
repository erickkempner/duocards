'use client';

import { useState, useMemo } from 'react';
import { editSubject, deleteSubject, editFlashcard, deleteFlashcard, editTopic, deleteTopic } from '@/lib/localActions';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Trash2, Save, X, Edit, Tag, Search } from 'lucide-react';

const COLORS = [
  '#58CC02', '#1CB0F6', '#FF4B4B', '#FFC800', '#CE82FF',
  '#FF9600', '#00C9B1', '#FF77A8', '#2B70C9', '#898989', '#8B4513',
];

type Topic = { id: number; name: string; subject_id: number; total_cards: number; due_count: number };
type Card = { id: number; front_text: string; back_answer: string; topic_id: number | null; topic_name: string | null; card_type: string };

type Folder = { id: number; name: string; color: string };

export default function EditSubjectClient({ 
  subjectId, initialName, initialColor, initialFolderId, flashcards: initialFlashcards, topics: initialTopics, folders
}: {
  subjectId: number;
  initialName: string;
  initialColor: string;
  initialFolderId: number | null;
  flashcards: Card[];
  topics: Topic[];
  folders: Folder[];
}) {
  // Data comes from IndexedDB (client-side), so router.refresh() does not
  // reload it. Keep it in local state and update it after each mutation.
  const [flashcards, setFlashcards] = useState<Card[]>(initialFlashcards);
  const [topics, setTopics] = useState<Topic[]>(initialTopics);
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [folderId, setFolderId] = useState<number | null>(initialFolderId);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Flashcard editing state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editTopicId, setEditTopicId] = useState<number | null>(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Topic editing state
  const [editingTopicId, setEditingTopicId] = useState<number | null>(null);
  const [editTopicName, setEditTopicName] = useState('');
  const [topicLoading, setTopicLoading] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    await editSubject(subjectId, name.trim(), color, folderId);
    router.push(`/subject/${subjectId}`);
  };

  const handleDelete = async () => {
    if (confirm('Tem certeza que deseja apagar esta pasta? Todos os cards serão apagados para sempre.')) {
      setLoading(true);
      await deleteSubject(subjectId);
      router.push('/');
    }
  };

  // Flashcard helpers
  const startEdit = (card: Card) => {
    setEditingId(card.id);
    setEditFront(card.front_text || '');
    setEditBack(card.back_answer || '');
    setEditTopicId(card.topic_id);
  };

  const handleCardSave = async (id: number) => {
    setCardLoading(true);
    try {
      await editFlashcard(id, editFront, editBack, editTopicId);
      const topicName = editTopicId ? topics.find(t => Number(t.id) === Number(editTopicId))?.name ?? null : null;
      setFlashcards(prev => prev.map(c => Number(c.id) === Number(id)
        ? { ...c, front_text: editFront, back_answer: editBack, topic_id: editTopicId, topic_name: topicName }
        : c));
      setEditingId(null);
    } catch (err) {
      console.error('[EditSubject] Failed to save card:', err);
      alert('Erro ao salvar flashcard.');
    } finally {
      setCardLoading(false);
    }
  };

  const handleCardDelete = async (id: number) => {
    if (!confirm('Apagar este flashcard permanentemente?')) return;
    try {
      await deleteFlashcard(id);
      setFlashcards(prev => prev.filter(c => Number(c.id) !== Number(id)));
    } catch (err) {
      console.error('[EditSubject] Failed to delete card:', err);
      alert('Erro ao apagar flashcard.');
    }
  };

  // Topic helpers
  const startEditTopic = (topic: Topic) => {
    setEditingTopicId(topic.id);
    setEditTopicName(topic.name);
  };

  const handleTopicSave = async (id: number) => {
    const newName = editTopicName.trim();
    if (!newName) return;
    setTopicLoading(true);
    try {
      await editTopic(id, newName);
      setTopics(prev => prev.map(t => Number(t.id) === Number(id) ? { ...t, name: newName } : t));
      setFlashcards(prev => prev.map(c => Number(c.topic_id) === Number(id) ? { ...c, topic_name: newName } : c));
      setEditingTopicId(null);
    } catch (err) {
      console.error('[EditSubject] Failed to save topic:', err);
      alert('Erro ao salvar assunto.');
    } finally {
      setTopicLoading(false);
    }
  };

  const handleTopicDelete = async (id: number) => {
    if (!confirm('Apagar este assunto? Os flashcards não serão apagados, apenas perderão o assunto.')) return;
    try {
      await deleteTopic(id);
      setTopics(prev => prev.filter(t => Number(t.id) !== Number(id)));
      setFlashcards(prev => prev.map(c => Number(c.topic_id) === Number(id) ? { ...c, topic_id: null, topic_name: null } : c));
    } catch (err) {
      console.error('[EditSubject] Failed to delete topic:', err);
      alert('Erro ao apagar assunto.');
    }
  };

  // Filter flashcards by search query
  const filteredFlashcards = useMemo(() => {
    const query = searchQuery.toLowerCase();
    if (!query) return flashcards;
    return flashcards.filter(c => 
      (c.front_text && c.front_text.toLowerCase().includes(query)) ||
      (c.back_answer && c.back_answer.toLowerCase().includes(query))
    );
  }, [flashcards, searchQuery]);

  // Group cards by topic
  const grouped: { topic: string | null; cards: Card[] }[] = [];
  const noTopic: Card[] = [];
  const topicMap = new Map<number, Card[]>();
  for (const card of filteredFlashcards) {
    if (card.topic_id) {
      if (!topicMap.has(card.topic_id)) topicMap.set(card.topic_id, []);
      topicMap.get(card.topic_id)!.push(card);
    } else {
      noTopic.push(card);
    }
  }
  if (noTopic.length > 0) grouped.push({ topic: null, cards: noTopic });
  for (const t of topics) {
    const cards = topicMap.get(t.id) || [];
    if (cards.length > 0) grouped.push({ topic: t.name, cards });
  }

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <Link href={`/subject/${subjectId}`} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      {/* Editar Pasta */}
      <div className="flex justify-between items-center mb-6">
        <h1 style={{ margin: 0 }}>Editar Pasta</h1>
        <button type="button" onClick={handleDelete} className="btn btn-outline" style={{ color: 'var(--color-danger)', borderColor: 'var(--color-danger)', padding: '8px 12px' }}>
          <Trash2 size={20} />
        </button>
      </div>
      
      <form onSubmit={handleSave} className="flex flex-col gap-6 mb-12">
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700 }}>Nome da Pasta</label>
          <input 
            type="text" value={name} onChange={e => setName(e.target.value)}
            maxLength={30} required className="input-field"
            placeholder="Ex: Inglês, Biologia..." 
          />
        </div>
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700 }}>Cor</label>
          <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
            {COLORS.map(c => (
              <button key={c} type="button" onClick={() => setColor(c)} style={{
                backgroundColor: c, width: 44, height: 44, borderRadius: '50%',
                border: color === c ? '4px solid var(--color-text)' : '2px solid transparent',
                cursor: 'pointer', boxShadow: '0 4px 0 rgba(0,0,0,0.1)'
              }} />
            ))}
          </div>
        </div>

        {folders.length > 0 && (
          <div>
            <label className="mb-2 block" style={{ fontWeight: 700 }}>Matéria</label>
            <select
              className="input-field"
              value={folderId || ''}
              onChange={e => setFolderId(e.target.value ? parseInt(e.target.value) : null)}
              required
            >
              <option value="" disabled>Selecione uma Matéria...</option>
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        )}
        <button type="submit" className="btn btn-primary" disabled={loading || !name.trim() || !folderId}>
          {loading ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
        </button>
      </form>

      {/* Assuntos */}
      {topics.length > 0 && (
        <div style={{ marginBottom: 48 }}>
          <h2 className="mb-4" style={{ fontSize: 20 }}>Assuntos ({topics.length})</h2>
          <div className="flex flex-col gap-3">
            {topics.map(topic => (
              <div key={topic.id} className="card" style={{ padding: '14px 18px' }}>
                {editingTopicId === topic.id ? (
                  <div className="flex flex-col gap-3">
                    <input 
                      type="text"
                      className="input-field" 
                      value={editTopicName} 
                      onChange={e => setEditTopicName(e.target.value)} 
                      placeholder="Nome do assunto..." 
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <button onClick={() => handleTopicSave(topic.id)} className="btn btn-primary" style={{ flex: 1, padding: '10px 16px', fontSize: 14 }} disabled={topicLoading || !editTopicName.trim()}>
                        <Save size={16} /> {topicLoading ? 'Salvando...' : 'Salvar'}
                      </button>
                      <button onClick={() => setEditingTopicId(null)} className="btn btn-outline" style={{ padding: '10px 16px' }}>
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-between items-center">
                    <div>
                      <h3 style={{ margin: 0, fontSize: 16 }}>{topic.name}</h3>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => startEditTopic(topic)} className="btn btn-outline" style={{ padding: 7 }}>
                        <Edit size={15} />
                      </button>
                      <button onClick={() => handleTopicDelete(topic.id)} className="btn btn-outline" style={{ padding: 7, color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Flashcards */}
      <div style={{ marginTop: 24 }}>
        <h2 className="mb-4" style={{ fontSize: 20 }}>Flashcards ({flashcards.length})</h2>
        
        {flashcards.length > 0 && (
          <div className="mb-6" style={{ position: 'relative' }}>
            <Search size={20} color="var(--color-text-light)" style={{ position: 'absolute', left: 16, top: 14 }} />
            <input 
              type="text" 
              placeholder="Pesquisar flashcards..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="input-field"
              style={{ paddingLeft: 44 }}
            />
          </div>
        )}

        {filteredFlashcards.length === 0 && flashcards.length > 0 && (
          <p style={{ color: 'var(--color-text-light)', textAlign: 'center', padding: '24px 0' }}>
            Nenhum flashcard encontrado com "{searchQuery}".
          </p>
        )}

        {grouped.map((group, gi) => (
          <div key={gi} style={{ marginBottom: 28 }}>
            <div className="flex items-center gap-2 mb-3">
              <Tag size={14} color="var(--color-text-light)" />
              <span style={{ fontSize: 13, color: 'var(--color-text-light)', textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700 }}>
                {group.topic || 'Sem Assunto'}
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {group.cards.map(card => (
                <div key={card.id} className="card" style={{ padding: '14px 18px' }}>
                  {editingId === card.id ? (
                    <div className="flex flex-col gap-3">
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-light)', display: 'block', marginBottom: 4 }}>Frente</label>
                        <input className="input-field" value={editFront} onChange={e => setEditFront(e.target.value)} placeholder="Pergunta..." />
                      </div>
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-light)', display: 'block', marginBottom: 4 }}>Verso</label>
                        <textarea className="input-field" value={editBack} onChange={e => setEditBack(e.target.value)} rows={2} placeholder="Resposta..." />
                      </div>
                      {topics.length > 0 && (
                        <div>
                          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-light)', display: 'block', marginBottom: 4 }}>Assunto</label>
                          <select className="input-field" value={editTopicId || ''} onChange={e => setEditTopicId(e.target.value ? parseInt(e.target.value) : null)} style={{ width: '100%' }}>
                            <option value="">Nenhum (Geral)</option>
                            {topics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                          </select>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button onClick={() => handleCardSave(card.id)} className="btn btn-primary" style={{ flex: 1, padding: '10px 16px', fontSize: 14 }} disabled={cardLoading}>
                          <Save size={16} /> {cardLoading ? 'Salvando...' : 'Salvar'}
                        </button>
                        <button onClick={() => setEditingId(null)} className="btn btn-outline" style={{ padding: '10px 16px' }}>
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-between items-start">
                      <div style={{ flex: 1, marginRight: 12 }}>
                        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-light)', fontWeight: 600 }}>{card.front_text || '(imagem)'}</p>
                        <p style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 800 }}>{card.back_answer}</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => startEdit(card)} className="btn btn-outline" style={{ padding: 7 }}>
                          <Edit size={15} />
                        </button>
                        <button onClick={() => handleCardDelete(card.id)} className="btn btn-outline" style={{ padding: 7, color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
