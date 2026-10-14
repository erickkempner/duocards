'use client';

import { useState, useEffect } from 'react';
import { createFlashcard, createClozeFlashcards, createMultipleChoiceFlashcard, getFlashcards, getCardSignature, normalizeCardText } from '@/lib/localActions';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import FormattingTextarea from '@/app/components/FormattingTextarea';
import ImportJsonModal from '@/app/components/ImportJsonModal';

type Topic = { id: number; name: string };

export default function NewCardClient({ 
  subjectId, 
  topics, 
  initialTopicId 
}: { 
  subjectId: number; 
  topics: Topic[]; 
  initialTopicId: number | null;
}) {
  const router = useRouter();

  const [mode, setMode] = useState<'basic' | 'cloze' | 'quiz'>('basic');
  const [topicId, setTopicId] = useState<number | null>(initialTopicId);

  // Basic State
  const [frontText, setFrontText] = useState('');
  const [backAnswer, setBackAnswer] = useState('');
  
  // Cloze State
  const [clozeText, setClozeText] = useState('');

  // Quiz (Multiple Choice) State
  const [quizQuestion, setQuizQuestion] = useState('');
  const [quizCorrect, setQuizCorrect] = useState('');
  const [quizWrong, setQuizWrong] = useState(['', '', '']);
  const [quizExplanation, setQuizExplanation] = useState('');

  // Shared State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const processImageFile = (file: File) => {
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 600;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.75);
        setImagePreview(compressed);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
        const file = e.clipboardData.files[0];
        if (file.type.startsWith('image/')) {
          e.preventDefault();
          processImageFile(file);
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const canSubmit = () => {
    if (mode === 'basic') return !!backAnswer.trim();
    if (mode === 'cloze') return !!clozeText.trim() && /\{\{.*?\}\}/.test(clozeText);
    if (mode === 'quiz') {
      const filledWrong = quizWrong.filter(w => w.trim());
      return !!quizQuestion.trim() && !!quizCorrect.trim() && filledWrong.length >= 1;
    }
    return false;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!canSubmit()) {
      if (mode === 'basic' && !backAnswer.trim()) {
        setError('Por favor, preencha o verso (resposta) do flashcard.');
      } else if (mode === 'cloze' && !clozeText.trim()) {
        setError('Por favor, preencha o texto da omissão.');
      } else if (mode === 'cloze' && !/\{\{.*?\}\}/.test(clozeText)) {
        setError('Coloque a palavra a ocultar entre {{chaves}}, por exemplo: {{Brasília}}.');
      } else if (mode === 'quiz') {
        if (!quizQuestion.trim()) setError('Por favor, preencha a pergunta do quiz.');
        else if (!quizCorrect.trim()) setError('Por favor, preencha a resposta correta.');
        else setError('Por favor, preencha ao menos uma alternativa errada.');
      }
      return;
    }

    setLoading(true);
    try {
      // Check if duplicate card already exists in this subject
      const existingCards = await getFlashcards(subjectId);
      let isDuplicate = false;

      if (mode === 'cloze') {
        const matches = [...clozeText.matchAll(/\{\{(.*?)\}\}/g)];
        const fullSentence = clozeText.replace(/\{\{(.*?)\}\}/g, '$1');
        const existingSigs = new Set(existingCards.map(c => getCardSignature(c)));
        for (const m of matches) {
          const gapSig = `${subjectId}:::cloze:::${normalizeCardText(fullSentence)}:::${normalizeCardText(m[1])}`;
          if (existingSigs.has(gapSig)) {
            isDuplicate = true;
            break;
          }
        }
      } else {
        const newCardSig = getCardSignature({
          subject_id: subjectId,
          front_text: mode === 'quiz' ? quizQuestion.trim() : frontText.trim(),
          back_answer: mode === 'quiz' ? quizCorrect.trim() : backAnswer.trim(),
          card_type: mode === 'quiz' ? 'multiple_choice' : mode,
        });
        isDuplicate = existingCards.some((c) => getCardSignature(c) === newCardSig);
      }

      if (isDuplicate) {
        const confirmAdd = window.confirm(
          '⚠️ Atenção: Já existe um flashcard idêntico ou com esta mesma pergunta nesta matéria!\n\nDeseja adicionar mesmo assim como duplicado?'
        );
        if (!confirmAdd) {
          setLoading(false);
          return;
        }
      }

      if (mode === 'basic') {
        await createFlashcard(subjectId, frontText.trim(), imagePreview, backAnswer.trim(), topicId);
      } else if (mode === 'cloze') {
        await createClozeFlashcards(subjectId, clozeText.trim(), imagePreview, topicId);
      } else if (mode === 'quiz') {
        const wrongFiltered = quizWrong.filter(w => w.trim()).map(w => w.trim());
        await createMultipleChoiceFlashcard(subjectId, quizQuestion.trim(), quizCorrect.trim(), wrongFiltered, imagePreview, topicId, quizExplanation.trim());
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('duocards-cards-changed'));
      }
      router.push(`/subject/${subjectId}`);
      router.refresh();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Erro ao salvar. Tente novamente.');
      setLoading(false);
    }
  };

  const addWrongOption = () => {
    if (quizWrong.length < 5) {
      setQuizWrong([...quizWrong, '']);
    }
  };

  const removeWrongOption = (index: number) => {
    if (quizWrong.length > 1) {
      setQuizWrong(quizWrong.filter((_, i) => i !== index));
    }
  };

  const updateWrongOption = (index: number, value: string) => {
    const updated = [...quizWrong];
    updated[index] = value;
    setQuizWrong(updated);
  };

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <Link href={`/subject/${subjectId}`} className="flex items-center gap-2 mb-6" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>

      <h1 className="mb-4">Adicionar Flashcard</h1>

      {/* Mode Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        <button 
          type="button"
          onClick={() => { setMode('basic'); setError(''); }}
          className={`btn ${mode === 'basic' ? 'btn-primary' : 'btn-outline'}`}
          style={{ flex: 1, padding: 12, fontSize: 13 }}
        >
          BÁSICO
        </button>
        <button 
          type="button"
          onClick={() => { setMode('cloze'); setError(''); }}
          className={`btn ${mode === 'cloze' ? 'btn-primary' : 'btn-outline'}`}
          style={{ flex: 1, padding: 12, fontSize: 13 }}
        >
          OMISSÃO
        </button>
        <button 
          type="button"
          onClick={() => { setMode('quiz'); setError(''); }}
          className={`btn ${mode === 'quiz' ? 'btn-secondary' : 'btn-outline'}`}
          style={{ flex: 1, padding: 12, fontSize: 13 }}
        >
          QUIZ
        </button>
      </div>

      {/* Import JSON - Desktop only */}
      <ImportJsonModal 
        subjectId={subjectId}
        topicId={topicId}
        topics={topics}
        onImportComplete={() => router.push(`/subject/${subjectId}`)}
      />

      <form onSubmit={handleSave} className="flex flex-col gap-6">
        
        <div className="card">
          <h3 className="mb-2">Assunto</h3>
          {topics.length > 0 ? (
            <select 
              value={topicId || ''} 
              onChange={e => setTopicId(e.target.value ? parseInt(e.target.value) : null)}
              className="input-field"
              style={{ width: '100%' }}
            >
              <option value="">Geral (Sem assunto específico)</option>
              {topics.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          ) : (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-light)' }}>
              Nenhum assunto criado ainda nesta matéria. O card será salvo na <b>Pasta Geral</b>.
            </p>
          )}
        </div>

        {mode === 'basic' ? (
          <>
            <div className="card">
              <h3 className="mb-4">Frente do Card (Pergunta)</h3>
              <FormattingTextarea
                placeholder="Digite o texto da pergunta..."
                value={frontText}
                onChange={setFrontText}
                rows={4}
              />
            </div>

            <div className="card">
              <h3 className="mb-4" style={{ color: 'var(--color-primary)' }}>Verso do Card (Resposta)</h3>
              <FormattingTextarea
                placeholder="Digite a resposta correta..."
                value={backAnswer}
                onChange={setBackAnswer}
                rows={3}
                required
              />
            </div>
          </>
        ) : mode === 'cloze' ? (
          <div className="card">
            <h3 className="mb-2">Texto com Lacunas</h3>
            <p style={{ color: 'var(--color-text-light)', fontSize: 14, marginBottom: 16 }}>
              Coloque as palavras que quer esconder entre chaves. Ex:<br/>
              A capital do Brasil é <b>{`{{Brasília}}`}</b>
            </p>
            <FormattingTextarea
              placeholder="Digite o texto usando {{palavra}}..."
              value={clozeText}
              onChange={setClozeText}
              rows={4}
              required
            />
          </div>
        ) : (
          <>
            <div className="card">
              <h3 className="mb-4">Pergunta</h3>
              <FormattingTextarea
                placeholder="Digite a questão..."
                value={quizQuestion}
                onChange={setQuizQuestion}
                rows={4}
                required
              />
            </div>

            <div className="card">
              <h3 className="mb-4" style={{ color: 'var(--color-primary)' }}>✓ Resposta Correta</h3>
              <input
                type="text"
                placeholder="Digite a alternativa correta..."
                value={quizCorrect}
                onChange={e => setQuizCorrect(e.target.value)}
                required
                className="input-field"
                style={{ borderColor: 'var(--color-primary)', borderWidth: 2 }}
              />
            </div>

            <div className="card">
              <h3 className="mb-4" style={{ color: 'var(--color-danger)' }}>✗ Alternativas Erradas</h3>
              <div className="flex flex-col gap-3">
                {quizWrong.map((opt, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={`Alternativa ${i + 1}...`}
                      value={opt}
                      onChange={e => updateWrongOption(i, e.target.value)}
                      className="input-field"
                      style={{ flex: 1 }}
                    />
                    {quizWrong.length > 1 && (
                      <button type="button" onClick={() => removeWrongOption(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-danger)', padding: 8 }}>
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                ))}
                {quizWrong.length < 5 && (
                  <button type="button" onClick={addWrongOption} className="btn btn-outline" style={{ padding: '10px 16px', fontSize: 13, gap: 6 }}>
                    <Plus size={16} /> ADICIONAR ALTERNATIVA
                  </button>
                )}
              </div>
            </div>

            <div className="card">
              <h3 className="mb-2">💡 Explicação (Opcional)</h3>
              <p style={{ color: 'var(--color-text-light)', fontSize: 13, marginBottom: 12 }}>
                Por que essa é a resposta certa? Aparece após responder.
              </p>
              <FormattingTextarea
                placeholder="Ex: A capital do Brasil mudou do RJ para Brasília em 1960..."
                value={quizExplanation}
                onChange={setQuizExplanation}
                rows={3}
              />
            </div>
          </>
        )}

        <div className="card">
          <label className="btn btn-outline w-full flex items-center justify-center gap-2 cursor-pointer" style={{ padding: 12 }}>
            <ImageIcon size={20} /> {imageFile ? 'Trocar Imagem' : 'Adicionar Imagem (Ou cole com Ctrl+V)'}
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageChange} />
          </label>
          {imagePreview && (
            <div className="mt-4 flex justify-center">
              <img src={imagePreview} className="image-preview" alt="Preview" />
            </div>
          )}
        </div>

        {error && <p style={{ color: 'var(--color-danger)', textAlign: 'center', fontWeight: 'bold' }}>{error}</p>}

        <button type="submit" className="btn btn-primary mt-2" disabled={loading}>
          {loading ? 'SALVANDO...' : mode === 'cloze' ? 'GERAR FLASHCARDS' : mode === 'quiz' ? 'CRIAR QUIZ' : 'CRIAR FLASHCARD'}
        </button>
      </form>
    </div>
  );
}
