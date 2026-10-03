'use client';

import { useState } from 'react';
import { editFlashcard, deleteFlashcard } from '@/lib/localActions';
import Link from 'next/link';
import { ArrowLeft, Trash2, Save, X, Edit, Tag } from 'lucide-react';
import FormattingTextarea from '@/app/components/FormattingTextarea';

type Topic = { id: number; name: string; subject_id: number; total_cards: number; due_count: number };
type Card = { id: number; front_text: string; back_answer: string; topic_id: number | null; topic_name: string | null; card_type: string };

export default function CardsClient({
  subjectId,
  subjectName,
  flashcards: initialFlashcards,
  topics,
  onReload
}: {
  subjectId: number;
  subjectName: string;
  flashcards: Card[];
  topics: Topic[];
  onReload?: () => void;
}) {
  const [cards, setCards] = useState<Card[]>(initialFlashcards);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editTopicId, setEditTopicId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const startEdit = (card: Card) => {
    setEditingId(card.id);
    setEditFront(card.front_text || '');
    setEditBack(card.back_answer || '');
    setEditTopicId(card.topic_id);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSave = async (id: number) => {
    setLoading(true);
    try {
      await editFlashcard(id, editFront, editBack, editTopicId);
      const topicName = editTopicId ? topics.find(t => t.id === editTopicId)?.name ?? null : null;
      setCards(prev => prev.map(c => Number(c.id) === Number(id) ? { ...c, front_text: editFront, back_answer: editBack, topic_id: editTopicId, topic_name: topicName } : c));
      setEditingId(null);
      onReload?.();
    } catch (err) {
      console.error('[CardsClient] Failed to save:', err);
      alert('Erro ao salvar flashcard.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('Apagar este flashcard permanentemente?')) {
      try {
        await deleteFlashcard(id);
        setCards(prev => prev.filter(c => Number(c.id) !== Number(id)));
        onReload?.();
      } catch (err) {
        console.error('[CardsClient] Failed to delete:', err);
        alert('Erro ao apagar flashcard.');
      }
    }
  };

  // Group cards by topic
  const grouped: { topic: string | null; topicId: number | null; cards: Card[] }[] = [];
  const noTopic: Card[] = [];
  const topicMap = new Map<number, Card[]>();

  for (const card of cards) {
    if (card.topic_id) {
      if (!topicMap.has(card.topic_id)) topicMap.set(card.topic_id, []);
      topicMap.get(card.topic_id)!.push(card);
    } else {
      noTopic.push(card);
    }
  }

  if (noTopic.length > 0) {
    grouped.push({ topic: null, topicId: null, cards: noTopic });
  }
  for (const t of topics) {
    const topicCards = topicMap.get(t.id) || [];
    if (topicCards.length > 0) {
      grouped.push({ topic: t.name, topicId: t.id, cards: topicCards });
    }
  }

  return (
    <div className="container fade-in" style={{ paddingBottom: 90 }}>
      <Link href={`/subject/${subjectId}`} className="flex items-center gap-2 mb-6" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>

      <h1 className="mb-2">{subjectName}</h1>
      <p style={{ color: 'var(--color-text-light)', marginBottom: 24 }}>{cards.length} flashcards</p>

      {cards.length === 0 && (
        <div className="card text-center" style={{ padding: 40 }}>
          <p style={{ color: 'var(--color-text-light)' }}>Nenhum flashcard criado ainda.</p>
        </div>
      )}

      {grouped.map((group, gi) => (
        <div key={gi} style={{ marginBottom: 32 }}>
          <div className="flex items-center gap-2 mb-3">
            <Tag size={16} color="var(--color-text-light)" />
            <h3 style={{ margin: 0, fontSize: 14, color: 'var(--color-text-light)', textTransform: 'uppercase', letterSpacing: 1 }}>
              {group.topic || 'Sem Assunto'}
            </h3>
          </div>
          <div className="flex flex-col gap-3">
            {group.cards.map(card => (
              <div key={card.id} className="card" style={{ padding: '16px 20px' }}>
                {editingId === card.id ? (
                  <div className="flex flex-col gap-3">
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-light)', marginBottom: 4, display: 'block' }}>Frente</label>
                      <FormattingTextarea
                        value={editFront}
                        onChange={setEditFront}
                        placeholder="Pergunta..."
                        rows={3}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-light)', marginBottom: 4, display: 'block' }}>Verso</label>
                      <FormattingTextarea
                        value={editBack}
                        onChange={setEditBack}
                        placeholder="Resposta..."
                        rows={2}
                      />
                    </div>
                    {topics.length > 0 && (
                      <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text-light)', marginBottom: 4, display: 'block' }}>Assunto</label>
                        <select
                          className="input-field"
                          value={editTopicId || ''}
                          onChange={e => setEditTopicId(e.target.value ? parseInt(e.target.value) : null)}
                          style={{ width: '100%' }}
                        >
                          <option value="">Nenhum (Geral)</option>
                          {topics.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button onClick={() => handleSave(card.id)} className="btn btn-primary" style={{ flex: 1, padding: '10px 16px', fontSize: 14 }} disabled={loading}>
                        <Save size={16} /> {loading ? 'Salvando...' : 'Salvar'}
                      </button>
                      <button onClick={cancelEdit} className="btn btn-outline" style={{ padding: '10px 16px', fontSize: 14 }}>
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex justify-between items-start">
                      <div style={{ flex: 1, marginRight: 12 }}>
                        <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-light)', fontWeight: 600, whiteSpace: 'pre-wrap' }}>{card.front_text || '(imagem)'}</p>
                        <p style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 800, whiteSpace: 'pre-wrap' }}>{card.back_answer}</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => startEdit(card)} className="btn btn-outline" style={{ padding: 8 }}>
                          <Edit size={16} />
                        </button>
                        <button onClick={() => handleDelete(card.id)} className="btn btn-outline" style={{ padding: 8, color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
