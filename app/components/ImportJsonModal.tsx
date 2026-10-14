'use client';

import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { createFlashcard, createClozeFlashcards, createMultipleChoiceFlashcard, createTopic, getFlashcards, getCardSignature } from '@/lib/localActions';
import { FileJson, Upload, X, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, Copy, Check, Sparkles } from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────

type ParsedCard =
  | { type: 'basic'; front: string; back: string; topicName?: string }
  | { type: 'cloze'; text: string; topicName?: string }
  | { type: 'quiz'; question: string; correct: string; wrong: string[]; explanation?: string; topicName?: string };

type TopicItem = { id: number; name: string };

type ImportJsonModalProps = {
  subjectId: number;
  topicId?: number | null;
  topics?: TopicItem[];
  onImportComplete: () => void;
  buttonLabel?: string;
};

const GEMINI_PROMPT_TEMPLATE = `Atue como um gerador de flashcards para estudo.
Crie 10 questões sobre [DIGITE O ASSUNTO AQUI] em formato JSON.
Responda APENAS com o array JSON (sem explicações antes ou depois):

[
  {
    "type": "quiz",
    "question": "Pergunta de múltipla escolha?",
    "correct": "Resposta correta",
    "wrong": [
      "Alternativa errada 1",
      "Alternativa errada 2",
      "Alternativa errada 3"
    ],
    "explanation": "Explicação rápida do motivo"
  },
  {
    "type": "cloze",
    "text": "Frase com a resposta oculta entre chaves: A capital do Brasil é {{Brasília}}."
  },
  {
    "type": "basic",
    "front": "Pergunta direta ou conceito",
    "back": "Definição ou resposta completa"
  }
]`;

// ─── Desktop Detection Hook ─────────────────────────────────────────

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsDesktop(typeof window !== 'undefined' && window.innerWidth >= 768);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return isDesktop;
}

// ─── Modal Root Hook ─────────────────────────────────────────────────
// Creates (or reuses) a dedicated #modal-root div appended directly to
// document.body so portals are NEVER trapped inside a parent stacking
// context (e.g. elements with transform, opacity animations, etc.)

function useModalRoot() {
  const [root, setRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let el = document.getElementById('modal-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'modal-root';
      el.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:99999;';
      document.body.appendChild(el);
    }
    setRoot(el);
  }, []);

  return root;
}

// ─── JSON Sanitization & Parsing ────────────────────────────────────

function cleanJsonString(str: string): string {
  let clean = str.trim();

  // Strip markdown code fences like ```json ... ``` or ``` ... ```
  clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // If text contains surrounding dialogue from Gemini, isolate the JSON array/object
  const firstBracket = clean.indexOf('[');
  const firstBrace = clean.indexOf('{');
  let start = -1;

  if (firstBracket !== -1 && firstBrace !== -1) {
    start = Math.min(firstBracket, firstBrace);
  } else if (firstBracket !== -1) {
    start = firstBracket;
  } else if (firstBrace !== -1) {
    start = firstBrace;
  }

  if (start !== -1) {
    const lastBracket = clean.lastIndexOf(']');
    const lastBrace = clean.lastIndexOf('}');
    const end = Math.max(lastBracket, lastBrace);
    if (end > start) {
      clean = clean.substring(start, end + 1);
    }
  }

  // Remove trailing commas in objects or arrays: { "a": 1, } -> { "a": 1 }
  clean = clean.replace(/,\s*([\]}])/g, '$1');

  return clean;
}

function detectType(obj: any): ParsedCard['type'] | null {
  if (obj.question && obj.correct && Array.isArray(obj.wrong)) return 'quiz';
  if (obj.question && Array.isArray(obj.options) && (obj.correct || obj.answer || obj.resposta)) return 'quiz';
  if (obj.text && /\{\{.*?\}\}/.test(obj.text)) return 'cloze';
  if (obj.texto && /\{\{.*?\}\}/.test(obj.texto)) return 'cloze';

  const front = obj.front || obj.question || obj.pergunta || obj.frente || obj.termo;
  const back = obj.back || obj.answer || obj.resposta || obj.verso || obj.definicao || obj.definição;
  if (front || back) return 'basic';

  return null;
}

function parseCards(jsonStr: string): { cards: ParsedCard[]; errors: string[] } {
  const errors: string[] = [];
  let parsed: any;

  const cleaned = cleanJsonString(jsonStr);

  try {
    parsed = JSON.parse(cleaned);
  } catch (err: any) {
    return {
      cards: [],
      errors: [
        'Formato JSON inválido. Verifique se o Gemini enviou o JSON completo sem cortar o final.',
      ],
    };
  }

  if (!Array.isArray(parsed)) {
    if (typeof parsed === 'object' && parsed !== null) {
      parsed = [parsed];
    } else {
      return { cards: [], errors: ['O JSON deve conter uma lista (array) de questões entre colchetes [ ].'] };
    }
  }

  if (parsed.length === 0) {
    return { cards: [], errors: ['A lista JSON está vazia.'] };
  }

  const cards: ParsedCard[] = [];

  parsed.forEach((item: any, index: number) => {
    if (typeof item !== 'object' || item === null) {
      errors.push(`Item ${index + 1}: não é um objeto válido.`);
      return;
    }

    const explicitType = item.type?.toString().toLowerCase().trim();
    let cardType: ParsedCard['type'] | null = null;

    if (explicitType === 'quiz' || explicitType === 'multiple_choice' || explicitType === 'multipla_escolha') {
      cardType = 'quiz';
    } else if (explicitType === 'cloze' || explicitType === 'omissao' || explicitType === 'omissão' || explicitType === 'lacuna') {
      cardType = 'cloze';
    } else if (explicitType === 'basic' || explicitType === 'basico' || explicitType === 'básico' || explicitType === 'flashcard') {
      cardType = 'basic';
    } else {
      cardType = detectType(item);
    }

    const topicName = (item.topic || item.assunto || item.categoria || '').toString().trim() || undefined;

    if (!cardType) {
      errors.push(`Item ${index + 1}: tipo não reconhecido. Certifique-se de incluir "question" e "correct", ou "front" e "back", ou "text" com {{lacuna}}.`);
      return;
    }

    try {
      if (cardType === 'quiz') {
        const question = (item.question || item.pergunta || item.enunciado || '').toString().trim();
        let correct = (item.correct || item.correct_answer || item.correta || item.resposta || item.resposta_correta || '').toString().trim();
        let wrong: string[] = [];

        if (Array.isArray(item.wrong) || Array.isArray(item.wrong_options) || Array.isArray(item.erradas) || Array.isArray(item.incorretas)) {
          const rawWrong = item.wrong || item.wrong_options || item.erradas || item.incorretas;
          wrong = rawWrong
            .map((w: any) => (w ?? '').toString().trim())
            .filter((w: string) => w.length > 0);
        } else if (Array.isArray(item.options) || Array.isArray(item.alternativas)) {
          // Gemini sent options array + correct answer identifier
          const options = (item.options || item.alternativas).map((opt: any) => (opt ?? '').toString().trim());
          // If answer is letter index like "A", "B", "C"
          const letterMatch = correct.match(/^[A-E]$/i);
          if (letterMatch) {
            const idx = letterMatch[0].toUpperCase().charCodeAt(0) - 65;
            if (options[idx]) correct = options[idx];
          }
          wrong = options.filter((opt: string) => opt.toLowerCase() !== correct.toLowerCase());
        }

        if (!question) {
          errors.push(`Item ${index + 1} (quiz): pergunta ausente.`);
          return;
        }
        if (!correct) {
          errors.push(`Item ${index + 1} (quiz): resposta correta ausente.`);
          return;
        }
        if (wrong.length < 1) {
          errors.push(`Item ${index + 1} (quiz): informe ao menos 1 alternativa incorreta.`);
          return;
        }

        const explanation = (item.explanation || item.explicacao || item.explicação || item.justificativa || '').toString().trim() || undefined;

        cards.push({
          type: 'quiz',
          question,
          correct,
          wrong,
          explanation,
          topicName,
        });
      } else if (cardType === 'cloze') {
        const text = (item.text || item.texto || item.frase || '').toString().trim();
        if (!text) {
          errors.push(`Item ${index + 1} (omissão): texto ausente.`);
          return;
        }
        if (!/\{\{.*?\}\}/.test(text)) {
          errors.push(`Item ${index + 1} (omissão): use {{palavra}} para marcar o que deve ser ocultado.`);
          return;
        }
        cards.push({ type: 'cloze', text, topicName });
      } else {
        const front = (item.front || item.question || item.pergunta || item.frente || item.termo || '').toString().trim();
        const back = (item.back || item.answer || item.resposta || item.verso || item.definicao || item.definição || '').toString().trim();
        if (!back) {
          errors.push(`Item ${index + 1} (básico): verso/resposta ausente.`);
          return;
        }
        cards.push({ type: 'basic', front: front || '(Sem pergunta)', back, topicName });
      }
    } catch (e: any) {
      errors.push(`Item ${index + 1}: erro ao processar (${e.message || 'desconhecido'}).`);
    }
  });

  return { cards, errors };
}

// ─── Main Component ──────────────────────────────────────────────────

export default function ImportJsonModal({
  subjectId,
  topicId: initialTopicId = null,
  topics = [],
  onImportComplete,
  buttonLabel = '📋 IMPORTAR DO GEMINI (JSON)',
}: ImportJsonModalProps) {
  const isDesktop = useIsDesktop();
  const modalRoot = useModalRoot();
  const [isOpen, setIsOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(initialTopicId);
  const [parsedCards, setParsedCards] = useState<ParsedCard[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ success: number; failed: number; duplicatesSkipped: number } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    setSelectedTopicId(initialTopicId);
  }, [initialTopicId]);

  const handleParse = useCallback((text: string) => {
    setJsonText(text);
    setImportResult(null);
    if (!text.trim()) {
      setParsedCards([]);
      setParseErrors([]);
      return;
    }
    const { cards, errors } = parseCards(text);
    setParsedCards(cards);
    setParseErrors(errors);
  }, []);

  const handleClose = () => {
    setIsOpen(false);
    setJsonText('');
    setParsedCards([]);
    setParseErrors([]);
    setImportResult(null);
    setShowHelp(false);
    setCopiedPrompt(false);
  };

  const copyPromptToClipboard = () => {
    navigator.clipboard.writeText(GEMINI_PROMPT_TEMPLATE);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2500);
  };

  const handleImport = async () => {
    if (parsedCards.length === 0) return;
    setImporting(true);
    let success = 0;
    let failed = 0;
    let duplicatesSkipped = 0;

    // Fetch existing cards to avoid duplicates
    const existingCards = await getFlashcards(subjectId);
    const seenSignatures = new Set<string>(existingCards.map((c) => getCardSignature(c)));

    // Cache of dynamic topics by name to avoid duplicates
    const topicCache = new Map<string, number>();
    topics.forEach((t) => topicCache.set(t.name.toLowerCase().trim(), t.id));

    for (const card of parsedCards) {
      try {
        const sig = getCardSignature({
          subject_id: subjectId,
          front_text: card.type === 'quiz' ? card.question : card.type === 'cloze' ? card.text : card.front,
          back_answer: card.type === 'quiz' ? card.correct : card.type === 'cloze' ? card.text : card.back,
          card_type: card.type === 'quiz' ? 'multiple_choice' : card.type,
        });

        if (seenSignatures.has(sig)) {
          duplicatesSkipped++;
          continue; // Skip duplicate card
        }
        seenSignatures.add(sig);

        let targetTopicId = selectedTopicId;

        // If card has its own topicName in JSON, match or create
        if (card.topicName) {
          const normalized = card.topicName.toLowerCase().trim();
          if (topicCache.has(normalized)) {
            targetTopicId = topicCache.get(normalized)!;
          } else {
            try {
              const newId = await createTopic(subjectId, card.topicName.trim());
              topicCache.set(normalized, newId);
              targetTopicId = newId;
            } catch (err) {
              console.error('Falha ao criar tópico dinâmico:', err);
            }
          }
        }

        if (card.type === 'basic') {
          await createFlashcard(subjectId, card.front, '', card.back, targetTopicId);
        } else if (card.type === 'cloze') {
          await createClozeFlashcards(subjectId, card.text, '', targetTopicId);
        } else if (card.type === 'quiz') {
          await createMultipleChoiceFlashcard(
            subjectId,
            card.question,
            card.correct,
            card.wrong,
            '',
            targetTopicId,
            card.explanation || '',
          );
        }
        success++;
      } catch (err) {
        console.error('Erro ao importar card:', err);
        failed++;
      }
    }

    setImporting(false);
    setImportResult({ success, failed, duplicatesSkipped });

    if (success > 0 || duplicatesSkipped > 0) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('duocards-cards-changed'));
      }
      setTimeout(() => {
        handleClose();
        onImportComplete();
      }, 1600);
    }
  };

  // Count cards by type
  const typeCount = parsedCards.reduce(
    (acc, c) => {
      acc[c.type] = (acc[c.type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  // Strict check: if not desktop, do not render
  if (!isDesktop) return null;

  return (
    <div className="desktop-only" style={{ width: '100%' }}>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="btn btn-outline"
        style={{
          padding: '12px 18px',
          fontSize: 14,
          gap: 8,
          width: '100%',
          marginBottom: 16,
          borderColor: 'var(--color-secondary)',
          color: 'var(--color-secondary)',
        }}
      >
        <Sparkles size={18} /> {buttonLabel}
      </button>

      {isOpen && modalRoot && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: 20,
              maxWidth: 680,
              width: '100%',
              maxHeight: '88vh',
              overflowY: 'auto',
              padding: 28,
              position: 'relative',
              boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
              border: '2px solid var(--color-border)',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    backgroundColor: '#1CB0F6',
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'white',
                  }}
                >
                  <FileJson size={22} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>Importar do Google Gemini</h2>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-light)' }}>
                    Cole o JSON gerado pelo Gemini para criar os cards automaticamente.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-text-light)',
                  padding: 6,
                  borderRadius: 8,
                }}
              >
                <X size={24} />
              </button>
            </div>

            {/* Prompt Helper Banner */}
            <div
              style={{
                backgroundColor: '#F0F9FF',
                border: '1px solid #BAE6FD',
                borderRadius: 12,
                padding: '12px 16px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <p style={{ margin: 0, fontWeight: 800, fontSize: 14, color: '#0369A1' }}>
                  💡 Não sabe o que pedir pro Gemini?
                </p>
                <p style={{ margin: 0, fontSize: 12, color: '#0284C7' }}>
                  Copie o prompt pronto, cole no Gemini e cole a resposta dele abaixo.
                </p>
              </div>
              <button
                type="button"
                onClick={copyPromptToClipboard}
                className="btn btn-secondary"
                style={{ padding: '8px 14px', fontSize: 12, gap: 6, whiteSpace: 'nowrap' }}
              >
                {copiedPrompt ? <Check size={16} /> : <Copy size={16} />}
                {copiedPrompt ? 'COPIADO!' : 'COPIAR PROMPT'}
              </button>
            </div>

            {/* Topic Selection */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 800, marginBottom: 6, color: 'var(--color-text)' }}>
                Salvar no Assunto:
              </label>
              {topics.length > 0 ? (
                <select
                  value={selectedTopicId || ''}
                  onChange={(e) => setSelectedTopicId(e.target.value ? parseInt(e.target.value) : null)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                >
                  <option value="">Geral (Sem assunto específico)</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-light)' }}>
                  Nenhum assunto criado ainda nesta matéria. As questões serão salvas na <b>Pasta Geral</b> (ou nos assuntos especificados no JSON).
                </p>
              )}
            </div>

            {/* Help Dropdown */}
            <div style={{ marginBottom: 12 }}>
              <button
                type="button"
                onClick={() => setShowHelp(!showHelp)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--color-secondary)',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: 0,
                }}
              >
                {showHelp ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                {showHelp ? 'Ocultar formato JSON aceito' : 'Ver formato JSON aceito'}
              </button>

              {showHelp && (
                <div
                  style={{
                    marginTop: 8,
                    background: '#F8FAFC',
                    border: '1px solid var(--color-border)',
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 12,
                    fontFamily: 'monospace',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    color: '#334155',
                  }}
                >
{`[
  {
    "type": "quiz",
    "question": "Qual a capital do Brasil?",
    "correct": "Brasília",
    "wrong": ["São Paulo", "Rio de Janeiro", "Salvador"],
    "explanation": "Brasília é a capital federal desde 1960."
  },
  {
    "type": "cloze",
    "text": "A fórmula da água é {{H2O}}."
  },
  {
    "type": "basic",
    "front": "O que é Mitocôndria?",
    "back": "Organela responsável pela respiração celular."
  }
]`}
                </div>
              )}
            </div>

            {/* Textarea */}
            <textarea
              value={jsonText}
              onChange={(e) => handleParse(e.target.value)}
              placeholder="Cole aqui o JSON gerado pelo Gemini..."
              rows={8}
              style={{
                width: '100%',
                minHeight: 180,
                fontFamily: 'Consolas, Monaco, monospace',
                fontSize: 13,
                padding: 14,
                borderRadius: 12,
                border: '2px solid var(--color-border)',
                background: '#FAFAFA',
                color: 'var(--color-text)',
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />

            {/* Error notifications */}
            {parseErrors.length > 0 && (
              <div
                style={{
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 12,
                  background: '#FFF1F2',
                  border: '1px solid #FECDD3',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--color-danger)', fontWeight: 800, fontSize: 13 }}>
                  <AlertCircle size={16} /> Verifique os erros no JSON:
                </div>
                <ul style={{ margin: '6px 0 0 0', paddingLeft: 20, fontSize: 13, color: '#9F1239' }}>
                  {parseErrors.slice(0, 5).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                  {parseErrors.length > 5 && <li>...e mais {parseErrors.length - 5} erro(s).</li>}
                </ul>
              </div>
            )}

            {/* Preview */}
            {parsedCards.length > 0 && (
              <div
                style={{
                  marginTop: 12,
                  padding: 14,
                  borderRadius: 12,
                  background: '#F0FDF4',
                  border: '1px solid #BBF7D0',
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 14, color: '#166534', marginBottom: 4 }}>
                  ✅ Pronto para importar: {parsedCards.length} {parsedCards.length === 1 ? 'questão' : 'questões'}
                </div>
                <div style={{ fontSize: 13, color: '#15803D', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  {typeCount.quiz && <span>❓ <b>{typeCount.quiz}</b> Múltipla Escolha (Quiz)</span>}
                  {typeCount.cloze && <span>🔲 <b>{typeCount.cloze}</b> Omissão de Palavras</span>}
                  {typeCount.basic && <span>📝 <b>{typeCount.basic}</b> Básico (Frente/Verso)</span>}
                </div>
              </div>
            )}

            {/* Import Status feedback */}
            {importResult && (
              <div
                style={{
                  marginTop: 12,
                  padding: 14,
                  borderRadius: 12,
                  background: importResult.failed > 0 ? '#FEFCE8' : '#F0FDF4',
                  border: `1px solid ${importResult.failed > 0 ? '#FEF08A' : '#BBF7D0'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, color: '#166534' }}>
                  <CheckCircle2 size={20} color="var(--color-primary)" />
                  {importResult.success} {importResult.success === 1 ? 'questão importada' : 'questões importadas'} com sucesso!
                </div>
                {importResult.duplicatesSkipped > 0 && (
                  <div style={{ fontSize: 13, color: '#D97706', marginTop: 4, fontWeight: 700 }}>
                    ⚠️ {importResult.duplicatesSkipped} {importResult.duplicatesSkipped === 1 ? 'questão duplicada foi ignorada' : 'questões duplicadas foram ignoradas'}.
                  </div>
                )}
                {importResult.failed > 0 && (
                  <div style={{ fontSize: 13, color: 'var(--color-danger)', marginTop: 4 }}>
                    {importResult.failed} questão(ões) não puderam ser importadas.
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
              <button
                type="button"
                onClick={handleClose}
                className="btn btn-outline"
                style={{ flex: 1, padding: 12 }}
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={parsedCards.length === 0 || importing || importResult !== null}
                className="btn btn-primary"
                style={{ flex: 1.5, padding: 12, gap: 8 }}
              >
                <Upload size={18} />
                {importing ? 'IMPORTANDO...' : `IMPORTAR ${parsedCards.length > 0 ? `(${parsedCards.length})` : ''}`}
              </button>
            </div>
          </div>
        </div>
      , modalRoot)}
    </div>
  );
}
