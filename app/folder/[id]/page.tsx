import { getFolder, getSubjects } from "@/app/actions";
import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2, Plus, Settings, FolderOpen } from "lucide-react";
import { notFound } from "next/navigation";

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

      {subjectsInFolder.length === 0 ? (
        <div className="text-center mt-4 mb-8 fade-in-delayed" style={{ color: "var(--color-text-light)" }}>
          <FolderOpen size={48} style={{ margin: '16px auto' }} />
          <p>Nenhuma pasta nesta matéria ainda.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 mb-8">
          {subjectsInFolder.map((s, idx) => {
            const dueCount = Number(s.due_count ?? 0);
            const totalCards = Number(s.total_cards ?? 0);
            const isDoneToday = totalCards > 0 && dueCount === 0;

            return (
              <Link key={s.id} href={`/subject/${s.id}`} className="fade-in-delayed" style={{ textDecoration: 'none', animationDelay: `${idx * 0.05 + 0.1}s` }}>
                <div className="card card-interactive flex justify-between items-center" style={{ borderColor: s.color, borderWidth: 3 }}>
                  <div className="flex items-center gap-4">
                    <div style={{ backgroundColor: s.color, width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      {isDoneToday ? <CheckCircle2 color="white" /> : <FolderOpen color="white" />}
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 18 }}>{s.name}</h3>
                      <p style={{ margin: 0, color: 'var(--color-text-light)', fontSize: 13 }}>
                        {totalCards} cards {dueCount > 0 ? `· ${dueCount} para revisar` : ''}
                      </p>
                    </div>
                  </div>

                  <div style={{ flexShrink: 0 }}>
                    {isDoneToday && totalCards > 0 ? (
                      <CheckCircle2 fill="var(--color-warning)" color="white" size={28} />
                    ) : dueCount > 0 ? (
                      <span className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 14 }}>Estudar</span>
                    ) : (
                      <span className="btn btn-outline" style={{ padding: '8px 16px', fontSize: 14 }}>Adicionar</span>
                    )}
                  </div>
                </div>
              </Link>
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
