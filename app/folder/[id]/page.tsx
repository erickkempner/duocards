import { getFolder, getSubjects, getTopics } from "@/app/actions";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Plus, Settings, FolderOpen, ChevronRight, Tag, Play } from "lucide-react";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";

export const dynamic = 'force-dynamic';

export default async function FolderPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const folderId = parseInt(resolvedParams.id, 10);
  const folder = await getFolder(folderId);

  if (!folder) {
    notFound();
  }

  const allSubjects = await getSubjects();
  const subjectsInFolder = allSubjects.filter(s => s.folder_id === folderId);

  // Fetch topics for each subject
  const subjectsWithTopics = await Promise.all(
    subjectsInFolder.map(async (s) => ({
      ...s,
      topics: await getTopics(s.id),
    }))
  );

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      {/* Header */}
      <div className="flex justify-between items-center mb-8 fade-in">
        <Link href="/" className="flex items-center gap-2" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
          <ArrowLeft size={20} /> Voltar
        </Link>
        <Link href={`/folder/${folderId}/edit`} className="btn btn-outline" style={{ padding: '8px 12px' }}>
          <Settings size={18} /> Editar Matéria
        </Link>
      </div>

      <div className="fade-in mb-8" style={{ borderBottom: `4px solid ${folder.color}`, paddingBottom: 16 }}>
        <h1 style={{ color: folder.color, margin: 0, fontSize: 32 }}>{folder.name}</h1>
      </div>

      <h2 className="mb-4 fade-in">Pastas nesta Matéria</h2>

      {subjectsWithTopics.length === 0 ? (
        <div className="text-center mt-4 mb-8 fade-in-delayed" style={{ color: "var(--color-text-light)" }}>
          <FolderOpen size={48} style={{ margin: '16px auto' }} />
          <p>Nenhuma pasta nesta matéria ainda.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6 mb-8">
          {subjectsWithTopics.map((s, idx) => {
            const dueCount = Number(s.due_count ?? 0);
            const totalCards = Number(s.total_cards ?? 0);
            const isDoneToday = totalCards > 0 && dueCount === 0;
            const topics = s.topics;
            const subjectId = Number(s.id);

            return (
              <div key={s.id} className="fade-in-delayed" style={{ animationDelay: `${idx * 0.05 + 0.1}s` }}>
                {/* Subject header card */}
                <Link href={`/subject/${s.id}`} style={{ textDecoration: 'none' }}>
                  <div className="card card-interactive flex justify-between items-center" style={{
                    borderColor: s.color,
                    borderWidth: 3,
                    borderBottomLeftRadius: 0,
                    borderBottomRightRadius: 0,
                    marginBottom: 0,
                  }}>
                    <div className="flex items-center gap-4">
                      <div style={{ backgroundColor: s.color, width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {isDoneToday ? <CheckCircle2 color="white" /> : <FolderOpen color="white" />}
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 18 }}>{s.name}</h3>
                        <p style={{ margin: 0, color: 'var(--color-text-light)', fontSize: 13 }}>
                          {totalCards} cards
                          {topics.length > 0 ? ` · ${topics.length} assunto${topics.length > 1 ? 's' : ''}` : ''}
                          {dueCount > 0 ? ` · ${dueCount} para revisar` : ''}
                        </p>
                      </div>
                    </div>

                    <div style={{ flexShrink: 0 }}>
                      {isDoneToday && totalCards > 0 ? (
                        <CheckCircle2 fill="var(--color-warning)" color="white" size={28} />
                      ) : dueCount > 0 ? (
                        <span className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 14 }}>Estudar</span>
                      ) : (
                        <ChevronRight size={20} color="var(--color-text-light)" />
                      )}
                    </div>
                  </div>
                </Link>

                {/* Topics section below subject card */}
                <div style={{
                  borderLeft: `3px solid ${s.color}`,
                  borderRight: '2px solid var(--color-border)',
                  borderBottom: '2px solid var(--color-border)',
                  borderBottomLeftRadius: 16,
                  borderBottomRightRadius: 16,
                  padding: '12px 16px',
                  backgroundColor: 'var(--color-surface)',
                }}>
                  {topics.length > 0 && (
                    <div className="flex flex-col gap-2" style={{ marginBottom: 12 }}>
                      {topics.map((topic: { id: number; name: string; total_cards: number; due_count: number; subject_id: number }) => (
                        <div key={topic.id} className="flex justify-between items-center" style={{
                          padding: '10px 14px',
                          borderRadius: 12,
                          backgroundColor: 'var(--color-bg)',
                          border: '1px solid var(--color-border)',
                        }}>
                          <div className="flex items-center gap-3">
                            <Tag size={14} color={s.color} />
                            <div>
                              <span style={{ fontWeight: 700, fontSize: 14 }}>{topic.name}</span>
                              <span style={{ fontSize: 12, color: 'var(--color-text-light)', marginLeft: 8 }}>
                                {topic.total_cards} cards
                              </span>
                            </div>
                          </div>
                          <div style={{ flexShrink: 0 }}>
                            {topic.due_count > 0 ? (
                              <Link href={`/subject/${s.id}/study?topicId=${topic.id}`} className="btn btn-primary" style={{ padding: '4px 14px', fontSize: 12, gap: 4 }}>
                                <Play size={12} fill="white" /> {topic.due_count}
                              </Link>
                            ) : topic.total_cards > 0 ? (
                              <span style={{ fontSize: 12, color: 'var(--color-primary)', fontWeight: 700 }}>✓ Em dia</span>
                            ) : (
                              <Link href={`/subject/${s.id}/new-card?topicId=${topic.id}`} style={{ fontSize: 12, color: s.color, fontWeight: 700, textDecoration: 'none' }}>
                                + Cards
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {topics.length === 0 && (
                    <p style={{ color: 'var(--color-text-light)', fontSize: 13, margin: '4px 0 12px', textAlign: 'center' }}>
                      Nenhum assunto criado nesta pasta.
                    </p>
                  )}

                  {/* Create Topic Form */}
                  <form action={async (formData: FormData) => {
                    'use server';
                    const name = formData.get('name') as string;
                    if (name.trim()) {
                      const { createTopic } = await import('@/app/actions');
                      await createTopic(subjectId, name.trim());
                      revalidatePath(`/folder/${folderId}`);
                    }
                  }} className="flex gap-2">
                    <input
                      type="text"
                      name="name"
                      placeholder={`Novo assunto em ${s.name}...`}
                      className="input-field"
                      style={{ flex: 1, padding: '8px 14px', fontSize: 14 }}
                      required
                    />
                    <button type="submit" className="btn btn-outline" style={{ padding: '6px 14px', fontSize: 14, borderColor: s.color, color: s.color }}>
                      <Plus size={16} />
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-3 fade-in-delayed" style={{ animationDelay: '0.4s' }}>
        <Link href={`/subject/new?folderId=${folderId}`} className="btn btn-secondary w-full text-center flex justify-center gap-2">
          <Plus /> CRIAR PASTA NESTA MATÉRIA
        </Link>
      </div>
    </div>
  );
}
