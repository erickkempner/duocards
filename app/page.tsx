import { getSubjects, getStreakData, getAllDueCount, getFolders } from "./actions";
import Link from "next/link";
import { Flame, Plus, CheckCircle2, BookOpen, Play, FolderOpen } from "lucide-react";
import NotificationBell from "./components/NotificationBell";
import BackupManager from "./components/BackupManager";

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { currentStreak, studiedToday } = await getStreakData();
  const allSubjects = await getSubjects();
  const folders = await getFolders();
  const totalDue = await getAllDueCount();

  const unassignedSubjects = allSubjects.filter(s => s.folder_id === null);

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      {/* Header */}
      <div className="flex justify-between items-center mb-8 fade-in">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="Logo Coruja" style={{ width: 40, height: 40, objectFit: 'contain' }} />
          <h1 style={{ color: "var(--color-primary)", margin: 0, fontSize: 26 }}>Duocards</h1>
        </div>
        <div className="flex items-center gap-4">
          <NotificationBell />
          <div className="flex items-center gap-1" style={{ color: studiedToday ? '#FF9600' : 'var(--color-text-light)', fontWeight: 900, fontSize: 18 }}>
            <Flame fill={studiedToday ? '#FF9600' : 'transparent'} strokeWidth={studiedToday ? 0 : 2} size={24} />
            <span>{currentStreak}</span>
          </div>
        </div>
      </div>

      {/* Hero: Estudar Tudo */}
      {totalDue > 0 && (
        <div className="card fade-in mb-8" style={{ background: 'var(--color-primary)', borderColor: 'var(--color-primary-shadow)', borderWidth: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', color: 'white' }}>
          <h2 style={{ color: 'white', marginBottom: 8, fontSize: 24 }}>Revisão Diária</h2>
          <p style={{ marginBottom: 20, opacity: 0.9, fontWeight: 600 }}>Você tem {totalDue} flashcards para revisar hoje.</p>
          <Link href="/study" className="btn" style={{ backgroundColor: 'white', color: 'var(--color-primary)', boxShadow: '0 4px 0 #E5E5E5', width: '100%', padding: 16, fontSize: 18, gap: 10 }}>
            <Play size={24} fill="currentColor" /> COMEÇAR AGORA
          </Link>
        </div>
      )}

      {/* Folders Section */}
      {folders.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-4 fade-in">Suas Pastas</h2>
          <div className="flex flex-col gap-4">
            {folders.map((f, idx) => {
              const dueCount = Number(f.due_count ?? 0);
              const totalCards = Number(f.total_cards ?? 0);
              const totalSubjects = Number(f.total_subjects ?? 0);
              const isDoneToday = totalCards > 0 && dueCount === 0;

              return (
                <Link key={f.id} href={`/folder/${f.id}`} className="fade-in-delayed" style={{ textDecoration: 'none', animationDelay: `${idx * 0.05 + 0.1}s` }}>
                  <div className="card card-interactive flex justify-between items-center" style={{ borderColor: f.color, borderWidth: 3 }}>
                    <div className="flex items-center gap-4">
                      <div style={{ backgroundColor: f.color, width: 48, height: 48, borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {isDoneToday ? <CheckCircle2 color="white" /> : <FolderOpen color="white" />}
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 18 }}>{f.name}</h3>
                        <p style={{ margin: 0, color: 'var(--color-text-light)', fontSize: 13 }}>
                          {totalSubjects} matérias · {totalCards} cards {dueCount > 0 ? `· ${dueCount} para revisar` : ''}
                        </p>
                      </div>
                    </div>
                    <div style={{ flexShrink: 0 }}>
                      {dueCount > 0 ? (
                        <span style={{ color: 'var(--color-danger)', fontWeight: 800, fontSize: 14 }}>{dueCount} pendentes</span>
                      ) : totalCards > 0 ? (
                        <CheckCircle2 fill="var(--color-warning)" color="white" size={28} />
                      ) : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Unassigned Subjects Section */}
      {(unassignedSubjects.length > 0 || folders.length === 0) && (
        <>
          <h2 className="mb-4 fade-in">{folders.length > 0 ? 'Outras Matérias' : 'Suas Matérias'}</h2>
          
          {unassignedSubjects.length === 0 ? (
            <div className="text-center mt-4 mb-8 fade-in-delayed" style={{ color: "var(--color-text-light)" }}>
              <BookOpen size={48} style={{ margin: '16px auto' }} />
              <p>Nenhuma matéria solta encontrada.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4 mb-8">
              {unassignedSubjects.map((s, idx) => {
                const dueCount = Number(s.due_count ?? 0);
                const totalCards = Number(s.total_cards ?? 0);
                const isDoneToday = totalCards > 0 && dueCount === 0;

                return (
                  <Link key={s.id} href={`/subject/${s.id}`} className="fade-in-delayed" style={{ textDecoration: 'none', animationDelay: `${idx * 0.05 + 0.1}s` }}>
                    <div className="card card-interactive flex justify-between items-center" style={{ borderColor: s.color, borderWidth: 3 }}>
                      <div className="flex items-center gap-4">
                        <div style={{ backgroundColor: s.color, width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          {isDoneToday ? <CheckCircle2 color="white" /> : <BookOpen color="white" />}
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
        </>
      )}

      <div className="flex flex-col gap-3 fade-in-delayed" style={{ animationDelay: '0.4s' }}>
        <Link href="/subject/new" className="btn btn-secondary w-full text-center flex justify-center gap-2">
          <Plus /> CRIAR NOVA MATÉRIA
        </Link>
        <Link href="/folder/new" className="btn btn-outline w-full text-center flex justify-center gap-2" style={{ borderStyle: 'dashed' }}>
          <FolderOpen /> CRIAR NOVA PASTA
        </Link>
      </div>

      {/* Backup Section */}
      <div className="fade-in-delayed" style={{ animationDelay: '0.5s', marginTop: 32 }}>
        <p style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-text-light)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, textAlign: 'center' }}>
          Gerenciar Dados
        </p>
        <BackupManager />
      </div>
    </div>
  );
}
