'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { answerCard, finishSession } from '@/app/actions';
import { X } from 'lucide-react';

type Card = {
  queue_id: number;
  order_index: number;
  id: number;
  subject_id: number;
  front_text: string;
  front_image: string | null;
  back_answer: string;
};

export default function StudyClient({ 
  initialQueue, 
  subjectId,
  subjectColor 
}: { 
  initialQueue: Card[], 
  subjectId: number,
  subjectColor: string
}) {
  const router = useRouter();
  const [queue, setQueue] = useState<Card[]>(initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [startTime] = useState(Date.now());
  const [saving, setSaving] = useState(false);

  // If no cards left to study
  if (queue.length === 0) {
    if (!saving) {
      setSaving(true);
      const secondsSpent = Math.floor((Date.now() - startTime) / 1000);
      finishSession(subjectId, secondsSpent).then(() => {
        router.push(`/subject/${subjectId}`);
      });
    }
    return (
      <div className="container text-center flex flex-col justify-center items-center" style={{ minHeight: '80vh' }}>
        <h2 style={{ color: 'var(--color-primary)' }}>Sessão Concluída!</h2>
        <p>Salvando o seu tempo de treino...</p>
      </div>
    );
  }

  const currentCard = queue[currentIndex];
  
  // Progress bar logic
  const progressPercentage = Math.min(100, Math.max(5, ((initialQueue.length - queue.length) / initialQueue.length) * 100));

  const handleAnswer = async (difficulty: 'easy' | 'medium' | 'hard') => {
    // 1. Send to server (we do not await here to make UI instant)
    answerCard(currentCard.queue_id, difficulty, currentCard.order_index);
    
    // 2. Update local queue instantly
    const newQueue = [...queue];
    const removedCard = newQueue.splice(currentIndex, 1)[0];
    
    if (difficulty === 'easy') {
      // It's gone from today's queue
    } else if (difficulty === 'medium') {
      // Reinsert slightly further (e.g. 3 positions)
      const newIndex = Math.min(currentIndex + 3, newQueue.length);
      newQueue.splice(newIndex, 0, removedCard);
    } else if (difficulty === 'hard') {
      // Reinsert much further or at the end
      newQueue.push(removedCard);
    }
    
    setIsFlipped(false);
    
    // Allow animation to reset
    setTimeout(() => {
      setQueue(newQueue);
    }, 150);
  };

  const handleQuit = async () => {
    // Save time spent so far
    const secondsSpent = Math.floor((Date.now() - startTime) / 1000);
    await finishSession(subjectId, secondsSpent);
    router.push(`/subject/${subjectId}`);
  };

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', height: '100vh', padding: '16px 24px' }}>
      
      {/* Top Bar with Progress */}
      <div className="flex items-center gap-4 mb-8">
        <button onClick={handleQuit} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-light)' }}>
          <X size={28} />
        </button>
        <div style={{ flex: 1, height: 16, backgroundColor: 'var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ 
            width: `${progressPercentage}%`, 
            height: '100%', 
            backgroundColor: subjectColor, 
            transition: 'width 0.3s ease',
            borderRadius: 8
          }} />
        </div>
      </div>

      {/* Card Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div className={`flip-card ${isFlipped ? 'flipped' : ''}`}>
          <div className="flip-card-inner">
            
            {/* Front */}
            <div className="flip-card-front flex-col gap-4">
              {currentCard.front_image && (
                <img src={currentCard.front_image} className="image-preview" alt="Flashcard visual" style={{ maxHeight: 200 }} />
              )}
              {currentCard.front_text && (
                <h2 style={{ fontSize: 24, margin: 0 }}>{currentCard.front_text}</h2>
              )}
            </div>

            {/* Back */}
            <div className="flip-card-back flex-col gap-4">
              <h3 style={{ color: 'var(--color-primary)', fontSize: 16, textTransform: 'uppercase', letterSpacing: 1 }}>Resposta</h3>
              <p style={{ fontSize: 24, fontWeight: 800 }}>{currentCard.back_answer}</p>
            </div>
            
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-8 mb-4">
        {!isFlipped ? (
          <button 
            className="btn btn-primary w-full" 
            style={{ padding: '16px', fontSize: 18, backgroundColor: subjectColor, boxShadow: `0 4px 0 ${subjectColor}99` }}
            onClick={() => setIsFlipped(true)}
          >
            VER RESPOSTA
          </button>
        ) : (
          <div className="flex gap-2">
            <button 
              className="btn btn-danger" 
              style={{ flex: 1, padding: '16px 0', fontSize: 14 }}
              onClick={() => handleAnswer('hard')}
            >
              DIFÍCIL
            </button>
            <button 
              className="btn btn-warning" 
              style={{ flex: 1, padding: '16px 0', fontSize: 14 }}
              onClick={() => handleAnswer('medium')}
            >
              MÉDIO
            </button>
            <button 
              className="btn btn-primary" 
              style={{ flex: 1, padding: '16px 0', fontSize: 14 }}
              onClick={() => handleAnswer('easy')}
            >
              FÁCIL
            </button>
          </div>
        )}
      </div>

    </div>
  );
}
