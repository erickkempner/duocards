'use client';

import { useState, useEffect } from 'react';
import { getGlobalStats } from '@/lib/localActions';
import Link from 'next/link';
import { ArrowLeft, BarChart2, Brain, Calendar, Flame, Target, TrendingUp, Award, Zap, CheckCircle2, Clock } from 'lucide-react';
import Heatmap from './Heatmap';

export default function StatsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const d = await getGlobalStats();
      setData(d);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
        <p style={{ color: 'var(--color-text-light)', fontWeight: 700 }}>Carregando...</p>
      </div>
    </div>
  );

  const { overview, bySubject, forecast, heatmap, totalSeconds, currentStreak, bestStreak, totalReviews, accuracyRate, daysStudied } = data;

  const totalMinutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const timeString = hours > 0 ? `${hours}h ${minutes}m` : `${minutes} min`;

  const total = Number(overview?.total_cards ?? 0);
  const newCards = Number(overview?.new_cards ?? 0);
  const dueToday = Number(overview?.due_today ?? 0);
  const scheduled = Number(overview?.scheduled ?? 0);
  const mature = Number(overview?.mature ?? 0);
  const avgEase = Number(overview?.avg_ease ?? 2.5);
  const avgInterval = Number(overview?.avg_interval ?? 0);

  const easeHealth = Math.round(Math.max(0, Math.min(100, ((avgEase - 1.3) / (2.6 - 1.3)) * 100)));

  const maturityPct = total > 0 ? Math.round((mature / total) * 100) : 0;
  const maxForecast = Math.max(...forecast.map((r: any) => Number(r.count)), 1);
  const dayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const today = new Date();

  return (
    <div className="container fade-in" style={{ paddingBottom: 100 }}>
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link href="/" style={{ color: 'var(--color-text-light)', textDecoration: 'none' }}>
          <ArrowLeft size={24} />
        </Link>
        <h1 style={{ margin: 0 }}>Estatísticas</h1>
      </div>

      {/* Streak + Tempo */}
      <div className="fade-in-delayed" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16, animationDelay: '0.05s' }}>
        <div className="card" style={{ background: 'linear-gradient(135deg, #FF9600 0%, #E08500 100%)', border: 'none', padding: '20px 16px' }}>
          <div className="flex items-center gap-3">
            <Flame size={32} fill="white" color="white" />
            <div>
              <p style={{ margin: 0, color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: 700 }}>SEQUÊNCIA ATUAL</p>
              <h2 style={{ margin: 0, color: 'white', fontSize: 28 }}>{currentStreak} {currentStreak === 1 ? 'dia' : 'dias'}</h2>
            </div>
          </div>
          {bestStreak > 0 && (
            <p style={{ margin: '8px 0 0', color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: 700 }}>
              🏆 Recorde: {bestStreak} dias
            </p>
          )}
        </div>

        <div className="card" style={{ background: 'linear-gradient(135deg, #58CC02 0%, #3fa801 100%)', border: 'none', padding: '20px 16px' }}>
          <div className="flex items-center gap-3">
            <Clock size={32} color="white" />
            <div>
              <p style={{ margin: 0, color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: 700 }}>TEMPO TOTAL</p>
              <h2 style={{ margin: 0, color: 'white', fontSize: 28 }}>{timeString}</h2>
            </div>
          </div>
          {daysStudied > 0 && (
            <p style={{ margin: '8px 0 0', color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: 700 }}>
              📅 {daysStudied} dias estudados
            </p>
          )}
        </div>
      </div>

      {/* Quick stats row */}
      <div className="fade-in-delayed" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 16, animationDelay: '0.1s' }}>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 26, fontWeight: 900, color: '#1CB0F6', margin: 0 }}>{totalReviews}</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Revisões Feitas</p>
        </div>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 26, fontWeight: 900, color: accuracyRate >= 80 ? '#58CC02' : accuracyRate >= 50 ? '#FF9600' : '#FF4B4B', margin: 0 }}>{accuracyRate}%</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Taxa de Acerto</p>
        </div>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 26, fontWeight: 900, color: '#9B59B6', margin: 0 }}>{Math.round(avgInterval)}d</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Intervalo Médio</p>
        </div>
      </div>

      {/* Overview Grid */}
      <div className="fade-in-delayed" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16, animationDelay: '0.12s' }}>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 28, fontWeight: 900, color: '#1CB0F6', margin: 0 }}>{total}</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Total de Cards</p>
        </div>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 28, fontWeight: 900, color: '#FF9600', margin: 0 }}>{dueToday}</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Para Revisar Hoje</p>
        </div>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 28, fontWeight: 900, color: '#58CC02', margin: 0 }}>{newCards}</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Novos (Nunca vistos)</p>
        </div>
        <div className="card text-center" style={{ padding: '14px 8px' }}>
          <p style={{ fontSize: 28, fontWeight: 900, color: '#9B59B6', margin: 0 }}>{scheduled}</p>
          <p style={{ fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700, margin: 0 }}>Para o Futuro</p>
        </div>
      </div>

      {/* Maturidade */}
      <div className="card mb-4 fade-in-delayed" style={{ animationDelay: '0.15s' }}>
        <div className="flex items-center gap-2 mb-4">
          <Brain size={20} color="#9B59B6" />
          <h3 style={{ margin: 0, fontSize: 16 }}>Maturidade do Deck</h3>
        </div>
        <div className="flex justify-between" style={{ marginBottom: 6 }}>
          <span style={{ fontSize: 13, color: 'var(--color-text-light)', fontWeight: 700 }}>Cards Maduros (3+ repetições)</span>
          <span style={{ fontSize: 13, fontWeight: 900, color: '#9B59B6' }}>{maturityPct}%</span>
        </div>
        <div style={{ height: 16, backgroundColor: 'var(--color-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
          <div style={{ width: `${maturityPct}%`, height: '100%', background: 'linear-gradient(90deg, #9B59B6, #6C3483)', borderRadius: 8 }} />
        </div>
        <div className="flex justify-between">
          <div style={{ textAlign: 'center' }}>
            <p style={{ margin: 0, fontWeight: 900, color: '#9B59B6', fontSize: 20 }}>{mature}</p>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700 }}>Maduros</p>
          </div>
          <div style={{ textAlign: 'center' }}>
            <p style={{ margin: 0, fontWeight: 900, color: '#FF9600', fontSize: 20 }}>{total - mature - newCards < 0 ? 0 : total - mature - newCards}</p>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700 }}>Aprendendo</p>
          </div>
          <div style={{ textAlign: 'center' }}>
            <p style={{ margin: 0, fontWeight: 900, color: '#1CB0F6', fontSize: 20 }}>{newCards}</p>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-light)', fontWeight: 700 }}>Novos</p>
          </div>
        </div>
      </div>

      {/* Saúde da Memória & Histórico */}
      <div className="fade-in-delayed" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16, animationDelay: '0.2s' }}>
        
        <div className="card" style={{ padding: '16px 24px' }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp size={20} color="#58CC02" />
              <h3 style={{ margin: 0, fontSize: 16 }}>Saúde da Memória</h3>
            </div>
            <span style={{ fontWeight: 900, color: easeHealth >= 80 ? '#58CC02' : easeHealth >= 50 ? '#FF9600' : '#FF4B4B', fontSize: 18 }}>
              {easeHealth}%
            </span>
          </div>
          <div style={{ height: 12, backgroundColor: 'var(--color-border)', borderRadius: 6, overflow: 'hidden', marginBottom: 8 }}>
            <div style={{ width: `${easeHealth}%`, height: '100%', background: easeHealth >= 80 ? '#58CC02' : easeHealth >= 50 ? '#FF9600' : '#FF4B4B', borderRadius: 6, transition: 'width 0.5s ease-out' }} />
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-light)', textAlign: 'center' }}>
            {easeHealth >= 80 ? '👍 Ótima retenção! Os intervalos estão crescendo.' : easeHealth >= 50 ? '⚠️ Atenção. Alguns cards estão muito difíceis.' : '🔥 Precisa estudar mais. Muitos erros recentes.'}
          </p>
        </div>

        <div className="card" style={{ padding: '16px 24px' }}>
          <div className="flex items-center gap-2 mb-4">
            <Calendar size={20} color="#1CB0F6" />
            <h3 style={{ margin: 0, fontSize: 16 }}>Histórico de Revisões</h3>
          </div>
          <Heatmap data={heatmap} />
        </div>
      </div>

      {/* Previsão 7 dias */}
      <div className="card mb-4 fade-in-delayed" style={{ animationDelay: '0.25s' }}>
        <div className="flex items-center gap-2 mb-4">
          <BarChart2 size={20} color="#1CB0F6" />
          <h3 style={{ margin: 0, fontSize: 16 }}>Revisões — Próximos 7 Dias</h3>
        </div>
        {forecast.length === 0 && total === 0 ? (
          <p style={{ color: 'var(--color-text-light)', textAlign: 'center', padding: '16px 0' }}>
            Nenhuma revisão agendada. Adicione mais cards!
          </p>
        ) : (
          <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 120 }}>
            {Array.from({ length: 7 }).map((_, i) => {
              const d = new Date(today);
              d.setDate(d.getDate() + i);
              const dateStr = d.toISOString().split('T')[0];
              const row = forecast.find((r: any) => r.due_date === dateStr);
              const count = row ? Number(row.count) : 0;
              const pct = count > 0 ? Math.max((count / maxForecast) * 90, 8) : 0;
              const isToday = i === 0;
              return (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
                  {count > 0 && (
                    <span style={{ fontSize: 10, fontWeight: 900, color: isToday ? '#FF9600' : '#1CB0F6' }}>{count}</span>
                  )}
                  <div style={{
                    width: '100%',
                    height: `${pct}%`,
                    minHeight: count > 0 ? 8 : 4,
                    background: isToday ? '#FF9600' : '#1CB0F6',
                    borderRadius: '6px 6px 0 0',
                    opacity: count > 0 ? 1 : 0.12,
                  }} />
                  <span style={{ fontSize: 10, fontWeight: 700, color: isToday ? '#FF9600' : 'var(--color-text-light)' }}>
                    {isToday ? 'Hoje' : dayLabels[d.getDay()]}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ranking por matéria */}
      <div className="card fade-in-delayed" style={{ animationDelay: '0.3s' }}>
        <div className="flex items-center gap-2 mb-4">
          <Target size={20} color="#FF9600" />
          <h3 style={{ margin: 0, fontSize: 16 }}>Por Matéria</h3>
        </div>
        <div className="flex flex-col gap-4">
          {bySubject.map((s: any, i: number) => {
            const subTotal = Number(s.total ?? 0);
            const subNew = Number(s.new_cards ?? 0);
            const subSeen = subTotal - subNew;
            const subPct = subTotal > 0 ? Math.round((subSeen / subTotal) * 100) : 0;
            const subDue = Number(s.due ?? 0);
            return (
              <div key={i}>
                <div className="flex justify-between items-center" style={{ marginBottom: 4 }}>
                  <div className="flex items-center gap-2">
                    <div style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: s.color, flexShrink: 0 }} />
                    <span style={{ fontWeight: 800, fontSize: 14 }}>{s.name}</span>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--color-text-light)', fontWeight: 700 }}>
                    {subTotal} cards · {subPct}% vistos
                  </span>
                </div>
                <div style={{ height: 10, backgroundColor: 'var(--color-border)', borderRadius: 6, overflow: 'hidden', marginBottom: 4 }}>
                  <div style={{ width: `${subPct}%`, height: '100%', backgroundColor: s.color, borderRadius: 6 }} />
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  {subDue > 0 && <span style={{ fontSize: 11, color: '#FF9600', fontWeight: 700 }}>⏰ {subDue} hoje</span>}
                  {subNew > 0 && <span style={{ fontSize: 11, color: '#1CB0F6', fontWeight: 700 }}>🆕 {subNew} novos</span>}
                  {subDue === 0 && subNew === 0 && <span style={{ fontSize: 11, color: '#58CC02', fontWeight: 700 }}>✅ Em dia!</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
