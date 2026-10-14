'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { answerCard, finishSession } from '@/lib/localActions';
import { getIntervalLabels, getNextState, type CardState, type Quality } from '@/lib/anki';
import { X, RotateCcw, BrainCircuit, Check, FastForward } from 'lucide-react';
import { renderBold, renderBoldAndCloze } from '@/app/lib/renderText';

type Card = {
  id: number;
  subject_id: number;
  front_text: string;
  front_image: string | null;
  back_answer: string;
  interval: number;
  ease_factor: number;
  repetitions: number;
  options: string | null;
  explanation: string | null;
  card_type: string;
  card_state: CardState;
  learning_step: number;
  lapses: number;
  due_timestamp: number;
};

export default function StudyClient({
  initialQueue,
  subjectId,
  subjectColor,
}: {
  initialQueue: Card[];
  subjectId: number;
  subjectColor: string;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState<Card[]>(initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [startTime] = useState(Date.now());
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [totalReviewed, setTotalReviewed] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [clozeInput, setClozeInput] = useState('');
  const [animDir, setAnimDir] = useState<string>(''); // left, right, up, down
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const targetUrl = subjectId === 0 ? '/' : `/subject/${subjectId}`;

  const navigateAway = useCallback(() => {
    try {
      router.replace(targetUrl);
    } catch {
      window.location.href = targetUrl;
    }
    setTimeout(() => {
      if (typeof window !== 'undefined' && window.location.pathname.includes('/study')) {
        window.location.href = targetUrl;
      }
    }, 1200);
  }, [router, targetUrl]);

  // Web Audio sound effects
  const playSound = (type: 'correct' | 'wrong' | 'finish') => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'correct') {
        osc.frequency.setValueAtTime(523, ctx.currentTime);       // C5
        osc.frequency.setValueAtTime(659, ctx.currentTime + 0.1); // E5
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.start(); osc.stop(ctx.currentTime + 0.35);
      } else if (type === 'wrong') {
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.type = 'sawtooth';
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.start(); osc.stop(ctx.currentTime + 0.25);
      } else if (type === 'finish') {
        const freqs = [523, 659, 784, 1047];
        freqs.forEach((f, i) => {
          const o2 = ctx.createOscillator();
          const g2 = ctx.createGain();
          o2.connect(g2); g2.connect(ctx.destination);
          o2.frequency.value = f;
          g2.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.12);
          g2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.3);
          o2.start(ctx.currentTime + i * 0.12);
          o2.stop(ctx.currentTime + i * 0.12 + 0.3);
        });
      }
    } catch { /* AudioContext not available */ }
  };

  // Completion effect when queue is empty
  useEffect(() => {
    if (queue.length === 0 && saveStatus === 'idle') {
      setSaveStatus('saving');
      const secondsSpent = Math.floor((Date.now() - startTime) / 1000);
      playSound('finish');

      // Fire confetti
      import('canvas-confetti').then((confetti) => {
        const duration = 2000;
        const end = Date.now() + duration;

        (function frame() {
          confetti.default({
            particleCount: 5,
            angle: 60,
            spread: 55,
            origin: { x: 0 },
            colors: ['#58CC02', '#1CB0F6', '#FFC800']
          });
          confetti.default({
            particleCount: 5,
            angle: 120,
            spread: 55,
            origin: { x: 1 },
            colors: ['#58CC02', '#1CB0F6', '#FFC800']
          });

          if (Date.now() < end) {
            requestAnimationFrame(frame);
          }
        }());
      }).catch(() => {});

      // Call finishSession
      finishSession(subjectId, secondsSpent, totalReviewed, totalCorrect)
        .then(() => {
          setSaveStatus('saved');
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('duocards-cards-changed'));
          }
        })
        .catch((err) => {
          console.error('[StudyClient] Failed to save session:', err);
          setSaveStatus('error');
        });

      // Automatic route away after 2.5s
      const timer = setTimeout(() => {
        navigateAway();
      }, 2500);

      return () => clearTimeout(timer);
    }
  }, [queue.length, saveStatus, startTime, subjectId, totalReviewed, totalCorrect, navigateAway]);

  // All done UI
  if (queue.length === 0) {
    return (
      <div className="container text-center flex flex-col justify-center items-center fade-in" style={{ minHeight: '80vh', gap: 20 }}>
        <div style={{ fontSize: 64, animation: 'slideInScale 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}>🎉</div>
        <h2 style={{ color: 'var(--color-primary)', margin: 0, fontSize: 28 }}>Sessão Concluída!</h2>
        <p style={{ color: 'var(--color-text-light)', margin: 0, fontSize: 16 }}>
          {totalReviewed} {totalReviewed === 1 ? 'card revisado' : 'cards revisados'} · {totalCorrect} {totalCorrect === 1 ? 'acerto' : 'acertos'}
        </p>

        <div style={{ margin: '8px 0', minHeight: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {saveStatus === 'saving' && (
            <p style={{ color: 'var(--color-text-light)', margin: 0, fontWeight: 700, fontSize: 15 }}>
              ⏳ Salvando seu progresso...
            </p>
          )}
          {saveStatus === 'saved' && (
            <p style={{ color: 'var(--color-primary)', margin: 0, fontWeight: 800, fontSize: 15 }}>
              ✓ Progresso salvo com sucesso!
            </p>
          )}
          {saveStatus === 'error' && (
            <p style={{ color: '#D97706', margin: 0, fontWeight: 700, fontSize: 15 }}>
              Salvo localmente no dispositivo.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={navigateAway}
          className="btn btn-primary"
          style={{
            padding: '16px 36px',
            fontSize: 18,
            fontWeight: 800,
            boxShadow: '0 4px 0 var(--color-primary-shadow)',
            minWidth: 220,
            cursor: 'pointer'
          }}
        >
          CONTINUAR →
        </button>
      </div>
    );
  }

  const currentCard = queue[currentIndex];
  const remaining = queue.length;
  const progressPercentage = Math.min(100, Math.max(5,
    (totalReviewed / (totalReviewed + remaining)) * 100
  ));

  const handleAnswer = async (quality: Quality) => {
    const result = getNextState(
      currentCard.card_state,
      quality,
      currentCard.interval,
      currentCard.ease_factor,
      currentCard.learning_step,
      currentCard.lapses
    );

    answerCard(
      currentCard.id,
      quality,
      currentCard.card_state,
      currentCard.interval,
      currentCard.ease_factor,
      currentCard.learning_step,
      currentCard.lapses
    );

    const newQueue = [...queue];
    newQueue.splice(currentIndex, 1);

    if (quality === 0) {
      playSound('wrong');
      setAnimDir('down'); // Again goes down
    } else {
      playSound('correct');
      if (quality === 1) setAnimDir('left');
      else if (quality === 2) setAnimDir('up');
      else setAnimDir('right');
      
      setTotalReviewed(t => t + 1);
      if (quality >= 2) setTotalCorrect(c => c + 1);
    }

    if (result.requeueInSession) {
      const updatedCard: Card = {
        ...currentCard,
        card_state: result.cardState,
        interval: result.interval,
        ease_factor: result.easeFactor,
        learning_step: result.learningStep,
        lapses: result.lapses,
        due_timestamp: result.dueTimestamp,
        repetitions: result.cardState === 'review' ? (currentCard.repetitions + (quality >= 2 ? 1 : 0)) : currentCard.repetitions,
      };
      newQueue.push(updatedCard);
      // Sort queue so items due earlier (e.g. 1min) come before items due later (e.g. 10min)
      newQueue.sort((a, b) => (a.due_timestamp || 0) - (b.due_timestamp || 0));
    }

    setTimeout(() => {
      setIsFlipped(false);
      setAnimDir(''); // Reset animation
      setQueue(newQueue);
      setClozeInput('');
      setSelectedOption(null);
    }, 300); // Match animation duration (0.3s)
  };

  const handleQuit = async () => {
    const secondsSpent = Math.floor((Date.now() - startTime) / 1000);
    try {
      await finishSession(subjectId, secondsSpent, totalReviewed, totalCorrect);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('duocards-cards-changed'));
      }
    } catch (e) {
      console.error('[StudyClient] Error saving on quit:', e);
    }
    navigateAway();
  };

  const labels = getIntervalLabels(
    currentCard.card_state,
    currentCard.interval,
    currentCard.ease_factor,
    currentCard.learning_step
  );
  const againLabel = labels.again;
  const hardLabel  = labels.hard;
  const goodLabel  = labels.good;
  const easyLabel  = labels.easy;

  let clozeCorrectAnswer = '';
  const match = (currentCard.back_answer || '').match(/\[\[(.*?)\]\]/);
  if (match) clozeCorrectAnswer = match[1];

  const isCloze = !!match; // if it has a cloze gap
  const normalize = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const isClozeCorrect = isCloze && normalize(clozeInput) === normalize(clozeCorrectAnswer);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', padding: '16px 24px', maxWidth: 600, margin: '0 auto' }}>

      {/* Top Bar */}
      <div className="flex items-center gap-4 mb-6">
        <button onClick={handleQuit} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-light)', padding: 4 }}>
          <X size={28} />
        </button>
        <div style={{ flex: 1, height: 16, backgroundColor: 'var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{
            width: `${progressPercentage}%`,
            height: '100%',
            backgroundColor: subjectColor,
            transition: 'width 0.4s ease',
            borderRadius: 8,
          }} />
        </div>
        <span style={{ fontWeight: 800, color: 'var(--color-text-light)', fontSize: 14, minWidth: 32, textAlign: 'right' }}>
          {remaining}
        </span>
      </div>

      {/* Card Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {currentCard.card_type === 'multiple_choice' ? (
          // ── Multiple Choice Quiz ──
          (() => {
            let parsedOptions: string[] = [];
            try { parsedOptions = JSON.parse(currentCard.options || '[]'); } catch { /* */ }
            const correctAnswer = currentCard.back_answer;
            const isCorrect = selectedOption === correctAnswer;

            return (
              <div className={`card ${animDir ? `anim-out-${animDir}` : 'fade-in'}`} style={{ padding: 24 }}>
                {currentCard.front_image && (
                  <img src={currentCard.front_image} className="image-preview" alt="Flashcard" style={{ maxHeight: 150, marginBottom: 16, cursor: 'zoom-in' }} onClick={() => setZoomedImage(currentCard.front_image)} />
                )}
                <div style={{ fontSize: (currentCard.front_text || '').length > 100 ? 15 : 18, fontWeight: 800, lineHeight: 1.6, whiteSpace: 'pre-wrap', textAlign: (currentCard.front_text || '').includes('\n') ? 'left' : 'center', marginBottom: 20, width: '100%' }}>
                  {renderBold(currentCard.front_text || '')}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
                  {parsedOptions.map((opt, i) => {
                    const letter = String.fromCharCode(65 + i); // A, B, C, D
                    let bg = '#F7F7F7';
                    let border = '2px solid var(--color-border)';
                    let color = 'var(--color-text)';
                    let shadow = '0 3px 0 var(--color-border)';

                    if (selectedOption) {
                      if (opt === correctAnswer) {
                        bg = '#EBF8E1';
                        border = '3px solid var(--color-primary)';
                        color = 'var(--color-primary-shadow)';
                        shadow = '0 3px 0 var(--color-primary-shadow)';
                      } else if (opt === selectedOption && opt !== correctAnswer) {
                        bg = '#FFEEEE';
                        border = '3px solid var(--color-danger)';
                        color = 'var(--color-danger)';
                        shadow = '0 3px 0 var(--color-danger-shadow)';
                      } else {
                        bg = '#F0F0F0';
                        border = '2px solid #E0E0E0';
                        color = '#BDBDBD';
                        shadow = 'none';
                      }
                    }

                    return (
                      <button
                        key={i}
                        onClick={() => {
                          if (!selectedOption) {
                            setSelectedOption(opt);
                            if (opt === correctAnswer) {
                              playSound('correct');
                            } else {
                              playSound('wrong');
                            }
                          }
                        }}
                        disabled={!!selectedOption}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 12,
                          padding: '14px 16px', borderRadius: 16,
                          background: bg, border, color,
                          boxShadow: shadow,
                          cursor: selectedOption ? 'default' : 'pointer',
                          fontFamily: 'Nunito, sans-serif', fontWeight: 700, fontSize: 15,
                          textAlign: 'left', transition: 'all 0.15s',
                          width: '100%',
                        }}
                      >
                        <span style={{
                          width: 32, height: 32, borderRadius: '50%', display: 'flex',
                          alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                          fontWeight: 900, fontSize: 14,
                          background: selectedOption ? (opt === correctAnswer ? 'var(--color-primary)' : opt === selectedOption ? 'var(--color-danger)' : '#E0E0E0') : subjectColor,
                          color: 'white',
                        }}>
                          {selectedOption ? (opt === correctAnswer ? '✓' : opt === selectedOption && opt !== correctAnswer ? '✗' : letter) : letter}
                        </span>
                        <span style={{ flex: 1 }}>{renderBold(opt)}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedOption && currentCard.explanation && (
                  <div style={{
                    marginTop: 16, padding: 12, borderRadius: 12, width: '100%',
                    background: isCorrect ? '#EBF8E1' : '#FFEEEE',
                    border: `2px solid ${isCorrect ? '#58CC02' : '#FF4B4B'}`,
                    textAlign: 'left',
                  }}>
                    <p style={{ margin: 0, fontSize: 12, fontWeight: 800, textTransform: 'uppercase', color: isCorrect ? '#58A700' : '#EA2B2B', opacity: 0.8, marginBottom: 4 }}>
                      💡 Explicação
                    </p>
                    <p style={{ margin: 0, fontSize: 14, color: isCorrect ? '#2B5900' : '#7A0000', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                      {renderBold(currentCard.explanation || '')}
                    </p>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          // ── Basic / Cloze Flip Card ──
          <div className={`flip-card ${isFlipped ? 'flipped' : ''} ${animDir ? `anim-out-${animDir}` : 'fade-in'}`} style={{ minHeight: 280 }}>
            <div className="flip-card-inner" style={{ minHeight: 280 }}>

              {/* Front */}
              <div className="flip-card-front flex-col gap-4">
                {currentCard.front_image && (
                  <img src={currentCard.front_image} className="image-preview" alt="Flashcard" style={{ maxHeight: 180, cursor: 'zoom-in' }} onClick={(e) => { e.stopPropagation(); setZoomedImage(currentCard.front_image); }} />
                )}
                {currentCard.front_text && (
                  <div style={{ fontSize: currentCard.front_text.length > 100 ? 16 : 22, fontWeight: 800, margin: 0, lineHeight: 1.6, whiteSpace: 'pre-wrap', textAlign: currentCard.front_text.includes('\n') ? 'left' : 'center', width: '100%' }}>
                    {(currentCard.front_text || '').split(/(\[\.\.\.])/).map((part, i) =>
                      part === '[...]' ? (
                        <input
                          key={i}
                          type="text"
                          value={clozeInput}
                          onChange={(e) => setClozeInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              setIsFlipped(true);
                            }
                          }}
                          placeholder="..."
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            width: '140px',
                            border: 'none',
                            borderBottom: '4px solid #1CB0F6',
                            background: 'transparent',
                            color: '#1CB0F6',
                            fontWeight: 900,
                            textAlign: 'center',
                            outline: 'none',
                            fontSize: 'inherit',
                            fontFamily: 'inherit',
                            padding: '0 8px'
                          }}
                        />
                      ) : renderBold(part)
                    )}
                  </div>
                )}
                <p style={{ color: 'var(--color-text-light)', fontSize: 13, marginTop: 8 }}>Toque para ver a resposta</p>
              </div>

              {/* Back */}
              <div className="flip-card-back flex-col gap-3">
                <p style={{ color: 'var(--color-primary)', fontSize: 13, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1 }}>Resposta</p>
                
                <div style={{ fontSize: (currentCard.back_answer || '').length > 100 ? 16 : 22, fontWeight: 800, lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap', textAlign: (currentCard.back_answer || '').includes('\n') ? 'left' : 'center', width: '100%' }}>
                  {renderBoldAndCloze(currentCard.back_answer || '')}
                </div>

                {isCloze && (
                  <div style={{ marginTop: 16, padding: '12px', borderRadius: '12px', background: isClozeCorrect ? '#EBF8E1' : '#FFEEEE', border: `2px solid ${isClozeCorrect ? '#58CC02' : '#FF4B4B'}`, width: '100%' }}>
                    <p style={{ margin: 0, fontWeight: 800, color: isClozeCorrect ? '#58A700' : '#EA2B2B', fontSize: 14 }}>
                      {isClozeCorrect ? '🎉 VOCÊ ACERTOU!' : '❌ VOCÊ ERROU'}
                    </p>
                    <p style={{ margin: 0, fontSize: 14, color: isClozeCorrect ? '#58A700' : '#EA2B2B', opacity: 0.8 }}>
                      Você digitou: {clozeInput.trim() || '(em branco)'}
                    </p>
                  </div>
                )}

                {currentCard.front_text && !isCloze && (
                  <p style={{ color: 'var(--color-text-light)', fontSize: 13 }}>
                    {currentCard.repetitions > 0 ? `Revisado ${currentCard.repetitions}x · Intervalo atual: ${currentCard.interval}d` : 'Card novo'}
                  </p>
                )}
              </div>

            </div>
          </div>
        )}
      </div>


      {/* Controls */}
      <div style={{ paddingBottom: 16 }}>
        {currentCard.card_type === 'multiple_choice' ? (
          // Quiz controls: show SRS buttons after selecting an option
          selectedOption ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ textAlign: 'center', color: 'var(--color-text-light)', fontSize: 13, fontWeight: 700 }}>
                Como você se saiu?
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
                <button onClick={() => handleAnswer(0)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '12px 4px', borderRadius: 16, background: 'var(--color-danger)', border: 'none', boxShadow: '0 4px 0 var(--color-danger-shadow)', cursor: 'pointer', color: 'white', fontFamily: 'Nunito, sans-serif', transition: 'all 0.1s' }}>
                  <RotateCcw size={18} />
                  <span style={{ fontWeight: 800, fontSize: 13 }}>ERREI</span>
                  <span style={{ fontSize: 11, opacity: 0.85 }}>{againLabel}</span>
                </button>
                <button onClick={() => handleAnswer(1)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '12px 4px', borderRadius: 16, background: 'var(--color-warning)', border: 'none', boxShadow: '0 4px 0 var(--color-warning-shadow)', cursor: 'pointer', color: '#333', fontFamily: 'Nunito, sans-serif', transition: 'all 0.1s' }}>
                  <BrainCircuit size={18} />
                  <span style={{ fontWeight: 800, fontSize: 13 }}>DIFÍCIL</span>
                  <span style={{ fontSize: 11, opacity: 0.85 }}>{hardLabel}</span>
                </button>
                <button onClick={() => handleAnswer(2)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '12px 4px', borderRadius: 16, background: 'var(--color-primary)', border: 'none', boxShadow: '0 4px 0 var(--color-primary-shadow)', cursor: 'pointer', color: 'white', fontFamily: 'Nunito, sans-serif', transition: 'all 0.1s' }}>
                  <Check size={18} />
                  <span style={{ fontWeight: 800, fontSize: 13 }}>BOM</span>
                  <span style={{ fontSize: 11, opacity: 0.85 }}>{goodLabel}</span>
                </button>
                <button onClick={() => handleAnswer(3)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '12px 4px', borderRadius: 16, background: 'var(--color-secondary)', border: 'none', boxShadow: '0 4px 0 var(--color-secondary-shadow)', cursor: 'pointer', color: 'white', fontFamily: 'Nunito, sans-serif', transition: 'all 0.1s' }}>
                  <FastForward size={18} />
                  <span style={{ fontWeight: 800, fontSize: 13 }}>FÁCIL</span>
                  <span style={{ fontSize: 11, opacity: 0.85 }}>{easyLabel}</span>
                </button>
              </div>
            </div>
          ) : null
        ) : (
          // Basic / Cloze controls
          !isFlipped ? (
          <button
            className="btn btn-primary w-full"
            style={{ padding: '16px', fontSize: 18, backgroundColor: subjectColor, boxShadow: `0 4px 0 ${subjectColor}99` }}
            onClick={() => setIsFlipped(true)}
          >
            VER RESPOSTA
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ textAlign: 'center', color: 'var(--color-text-light)', fontSize: 13, fontWeight: 700 }}>
              Como você se saiu?
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>

              {/* Again */}
              <button
                onClick={() => handleAnswer(0)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                  padding: '12px 4px', borderRadius: 16,
                  background: 'var(--color-danger)', border: 'none',
                  boxShadow: '0 4px 0 var(--color-danger-shadow)', cursor: 'pointer',
                  color: 'white', fontFamily: 'Nunito, sans-serif',
                  transition: 'all 0.1s',
                }}
                onMouseDown={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(4px)'; (e.currentTarget as HTMLElement).style.boxShadow = 'none'; }}
                onMouseUp={e => { (e.currentTarget as HTMLElement).style.transform = ''; (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 0 var(--color-danger-shadow)'; }}
              >
                <RotateCcw size={18} />
                <span style={{ fontWeight: 800, fontSize: 13 }}>ERREI</span>
                <span style={{ fontSize: 11, opacity: 0.85 }}>{againLabel}</span>
              </button>

              {/* Hard */}
              <button
                onClick={() => handleAnswer(1)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                  padding: '12px 4px', borderRadius: 16,
                  background: 'var(--color-warning)', border: 'none',
                  boxShadow: '0 4px 0 var(--color-warning-shadow)', cursor: 'pointer',
                  color: '#333', fontFamily: 'Nunito, sans-serif',
                  transition: 'all 0.1s',
                }}
                onMouseDown={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(4px)'; (e.currentTarget as HTMLElement).style.boxShadow = 'none'; }}
                onMouseUp={e => { (e.currentTarget as HTMLElement).style.transform = ''; (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 0 var(--color-warning-shadow)'; }}
              >
                <BrainCircuit size={18} />
                <span style={{ fontWeight: 800, fontSize: 13 }}>DIFÍCIL</span>
                <span style={{ fontSize: 11, opacity: 0.85 }}>{hardLabel}</span>
              </button>

              {/* Good */}
              <button
                onClick={() => handleAnswer(2)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                  padding: '12px 4px', borderRadius: 16,
                  background: 'var(--color-primary)', border: 'none',
                  boxShadow: '0 4px 0 var(--color-primary-shadow)', cursor: 'pointer',
                  color: 'white', fontFamily: 'Nunito, sans-serif',
                  transition: 'all 0.1s',
                }}
                onMouseDown={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(4px)'; (e.currentTarget as HTMLElement).style.boxShadow = 'none'; }}
                onMouseUp={e => { (e.currentTarget as HTMLElement).style.transform = ''; (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 0 var(--color-primary-shadow)'; }}
              >
                <Check size={18} />
                <span style={{ fontWeight: 800, fontSize: 13 }}>BOM</span>
                <span style={{ fontSize: 11, opacity: 0.85 }}>{goodLabel}</span>
              </button>

              {/* Easy */}
              <button
                onClick={() => handleAnswer(3)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                  padding: '12px 4px', borderRadius: 16,
                  background: 'var(--color-secondary)', border: 'none',
                  boxShadow: '0 4px 0 var(--color-secondary-shadow)', cursor: 'pointer',
                  color: 'white', fontFamily: 'Nunito, sans-serif',
                  transition: 'all 0.1s',
                }}
                onMouseDown={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(4px)'; (e.currentTarget as HTMLElement).style.boxShadow = 'none'; }}
                onMouseUp={e => { (e.currentTarget as HTMLElement).style.transform = ''; (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 0 var(--color-secondary-shadow)'; }}
              >
                <FastForward size={18} />
                <span style={{ fontWeight: 800, fontSize: 13 }}>FÁCIL</span>
                <span style={{ fontSize: 11, opacity: 0.85 }}>{easyLabel}</span>
              </button>

            </div>
          </div>
        )
        )}
      </div>

      {/* Zoom Modal */}
      {zoomedImage && (
        <div 
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 9999,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 24, cursor: 'zoom-out'
          }}
          onClick={() => setZoomedImage(null)}
        >
          <img src={zoomedImage} alt="Zoomed" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8 }} />
        </div>
      )}

    </div>
  );
}
