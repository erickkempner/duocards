import { getSubjects, getUserStats } from "./actions";
import Link from "next/link";
import { Flame, Plus, CheckCircle2, BookOpen } from "lucide-react";

export default async function Home() {
  const stats = await getUserStats();
  const subjects = await getSubjects();
  
  const totalMinutes = Math.floor(stats / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  
  const timeString = hours > 0 ? `${hours}h ${minutes}m` : `${minutes} min`;

  return (
    <div className="container">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <h1 className="flex items-center gap-2" style={{ color: "var(--color-primary)" }}>
          Duocards
        </h1>
        <div className="flex items-center gap-2" style={{ color: "var(--color-warning)", fontWeight: 800 }}>
          <Flame fill="var(--color-warning)" />
          <span>{timeString} de treino</span>
        </div>
      </div>

      <h2 className="mb-4">Suas Matérias</h2>
      
      {subjects.length === 0 ? (
        <div className="text-center mt-4 mb-8 text-light" style={{ color: "var(--color-text-light)" }}>
          <BookOpen size={48} className="mt-4 mb-4" style={{ margin: '0 auto' }} />
          <p>Nenhuma matéria criada ainda.<br/>Que tal começar agora?</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 mb-8">
          {subjects.map(s => {
            const isCompletedForToday = s.total_cards > 0 && s.pending_count === 0;
            
            return (
              <Link key={s.id} href={`/subject/${s.id}`} style={{ textDecoration: 'none' }}>
                <div className="card card-interactive flex justify-between items-center" style={{ borderColor: s.color, borderWidth: 3 }}>
                  <div className="flex items-center gap-4">
                    <div style={{ backgroundColor: s.color, width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                       {isCompletedForToday ? <CheckCircle2 color="white" /> : <BookOpen color="white" />}
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 20 }}>{s.name}</h3>
                      <p style={{ margin: 0, color: 'var(--color-text-light)', fontSize: 14 }}>
                        {s.total_cards} cards
                      </p>
                    </div>
                  </div>
                  
                  <div>
                    {isCompletedForToday && s.total_cards > 0 ? (
                      <div className="flex items-center gap-2" style={{ color: 'var(--color-warning)', fontWeight: 800 }}>
                         <CheckCircle2 fill="var(--color-warning)" color="white" />
                         Completo!
                      </div>
                    ) : s.total_cards > 0 ? (
                      <span className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 14 }}>Estudar</span>
                    ) : (
                      <span className="btn btn-outline" style={{ padding: '8px 16px', fontSize: 14 }}>Adicionar</span>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <Link href="/subject/new" className="btn btn-secondary w-full">
        <Plus /> CRIAR NOVA MATÉRIA
      </Link>
    </div>
  );
}
