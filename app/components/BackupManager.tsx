'use client';

import { useState, useRef } from 'react';
import {
  Download,
  Upload,
  AlertTriangle,
  CheckCircle2,
  X,
  Loader2,
  Shield,
  Layers,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  scanDuplicateFlashcards,
  removeDuplicateFlashcards,
  type DuplicateGroup,
} from '@/lib/localActions';

type ImportStatus = 'idle' | 'reading' | 'confirm' | 'importing' | 'success' | 'error';

interface BackupPreview {
  subjects: number;
  topics: number;
  flashcards: number;
  daily_reviews: number;
  exported_at: string;
}

export default function BackupManager() {
  const [exporting, setExporting] = useState(false);
  const [importStatus, setImportStatus] = useState<ImportStatus>('idle');
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupDataRef = useRef<any>(null);
  const router = useRouter();

  // ─── Deduplication State ───────────────────────────────────────────────
  const [dupLoading, setDupLoading] = useState(false);
  const [dupActionLoading, setDupActionLoading] = useState(false);
  const [showDupModal, setShowDupModal] = useState(false);
  const [dupData, setDupData] = useState<{
    totalScanned: number;
    duplicateCount: number;
    groups: DuplicateGroup[];
  } | null>(null);
  const [dupSuccessMsg, setDupSuccessMsg] = useState('');

  // ─── Export ────────────────────────────────────────────────────────────
  async function handleExport() {
    setExporting(true);
    try {
      const res = await fetch('/api/backup/export');
      if (!res.ok) throw new Error('Falha ao exportar');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const disposition = res.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename="(.+)"/);
      a.download = filenameMatch ? filenameMatch[1] : 'duocards-backup.duocards';
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      alert('Erro ao exportar. Tente novamente.');
    } finally {
      setExporting(false);
    }
  }

  // ─── Import: file selection ────────────────────────────────────────────
  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportStatus('reading');
    setErrorMsg('');

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data?.metadata?.app || data.metadata.app !== 'duocards') {
        throw new Error('invalid');
      }

      backupDataRef.current = data;
      setPreview({
        subjects: data.subjects?.length ?? 0,
        topics: data.topics?.length ?? 0,
        flashcards: data.flashcards?.length ?? 0,
        daily_reviews: data.daily_reviews?.length ?? 0,
        exported_at: data.metadata?.exported_at ?? 'Desconhecido',
      });
      setImportStatus('confirm');
    } catch {
      setErrorMsg('Arquivo inválido. Selecione um arquivo .duocards válido.');
      setImportStatus('error');
    }

    // Reset input so the same file can be selected again
    e.target.value = '';
  }

  // ─── Import: confirm & execute ─────────────────────────────────────────
  async function handleConfirmImport() {
    setImportStatus('importing');

    try {
      const res = await fetch('/api/backup/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backupDataRef.current),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || 'Falha ao importar');
      }

      setSuccessMsg(
        `Importado com sucesso: ${result.imported.subjects} pastas, ${result.imported.flashcards} flashcards`
      );
      setImportStatus('success');
      backupDataRef.current = null;

      setTimeout(() => {
        router.refresh();
      }, 2000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao importar dados.');
      setImportStatus('error');
    }
  }

  function handleCancel() {
    setImportStatus('idle');
    setPreview(null);
    setErrorMsg('');
    setSuccessMsg('');
    backupDataRef.current = null;
  }

  // ─── Deduplication Handlers ────────────────────────────────────────────
  async function handleScanDuplicates() {
    setDupLoading(true);
    setDupSuccessMsg('');
    try {
      const result = await scanDuplicateFlashcards();
      setDupData(result);
      setShowDupModal(true);
    } catch (err: any) {
      alert('Erro ao analisar flashcards duplicados: ' + (err.message || 'desconhecido'));
    } finally {
      setDupLoading(false);
    }
  }

  async function handleConfirmRemoveDuplicates() {
    setDupActionLoading(true);
    try {
      const result = await removeDuplicateFlashcards();
      setDupSuccessMsg(`${result.duplicatesRemoved} ${result.duplicatesRemoved === 1 ? 'card duplicado removido' : 'cards duplicados removidos'} com sucesso!`);
      setDupData((prev) => (prev ? { ...prev, duplicateCount: 0, groups: [] } : null));
      setTimeout(() => {
        router.refresh();
      }, 1500);
    } catch (err: any) {
      alert('Erro ao remover flashcards duplicados: ' + (err.message || 'desconhecido'));
    } finally {
      setDupActionLoading(false);
    }
  }

  function handleCloseDupModal() {
    if (dupActionLoading) return;
    setShowDupModal(false);
    setDupSuccessMsg('');
  }

  // ─── Confirmation Modal ────────────────────────────────────────────────
  const showModal = importStatus === 'confirm' || importStatus === 'importing';
  const showFeedback = importStatus === 'success' || importStatus === 'error';

  return (
    <>
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".duocards,.json"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {/* Export / Import buttons */}
      <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
        <button
          className="btn btn-outline"
          onClick={handleExport}
          disabled={exporting}
          style={{ flex: 1, fontSize: 13, padding: '12px 8px', gap: 8 }}
        >
          {exporting ? <Loader2 size={18} className="spin" /> : <Download size={18} />}
          {exporting ? 'EXPORTANDO...' : 'EXPORTAR BACKUP'}
        </button>

        <button
          className="btn btn-outline"
          onClick={handleImportClick}
          disabled={importStatus === 'reading' || importStatus === 'importing'}
          style={{ flex: 1, fontSize: 13, padding: '12px 8px', gap: 8 }}
        >
          {importStatus === 'reading' ? <Loader2 size={18} className="spin" /> : <Upload size={18} />}
          {importStatus === 'reading' ? 'LENDO...' : 'IMPORTAR BACKUP'}
        </button>
      </div>

      {/* Desktop only: Deduplication Button near export and import */}
      <div className="desktop-only" style={{ marginTop: 12, width: '100%' }}>
        <button
          type="button"
          onClick={handleScanDuplicates}
          disabled={dupLoading}
          className="btn btn-outline"
          style={{
            width: '100%',
            fontSize: 13,
            padding: '12px 14px',
            gap: 8,
            borderColor: '#FF9600',
            color: '#D97706',
            backgroundColor: '#FFFBEB',
          }}
        >
          {dupLoading ? <Loader2 size={18} className="spin" /> : <Layers size={18} />}
          {dupLoading ? 'ANALISANDO CARDS...' : '🧹 ANALISAR E RETIRAR DUPLICADOS'}
        </button>
      </div>

      {/* Feedback messages (success/error for backup) */}
      {showFeedback && (
        <div
          style={{
            marginTop: 12,
            padding: '12px 16px',
            borderRadius: 16,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 14,
            fontWeight: 700,
            backgroundColor: importStatus === 'success' ? '#EBF8E1' : '#FFE5E5',
            color: importStatus === 'success' ? '#3fa801' : '#d32f2f',
            border: `2px solid ${importStatus === 'success' ? '#58CC02' : '#FF4B4B'}`,
          }}
        >
          {importStatus === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          <span style={{ flex: 1 }}>{importStatus === 'success' ? successMsg : errorMsg}</span>
          <button
            onClick={handleCancel}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'inherit' }}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Deduplication Modal */}
      {showDupModal && dupData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: 24,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseDupModal();
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: 540,
              width: '100%',
              maxHeight: '85vh',
              overflowY: 'auto',
              padding: 28,
              position: 'relative',
              borderRadius: 20,
              boxShadow: '0 12px 40px rgba(0,0,0,0.3)',
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    backgroundColor: dupData.duplicateCount > 0 ? '#FFF3E0' : '#EBF8E1',
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {dupData.duplicateCount > 0 ? (
                    <AlertTriangle size={24} color="#FF9600" />
                  ) : (
                    <CheckCircle2 size={24} color="#58CC02" />
                  )}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>
                    {dupData.duplicateCount > 0 ? 'Cards Duplicados Encontrados' : 'Nenhum Duplicado'}
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-light)' }}>
                    {dupData.totalScanned} {dupData.totalScanned === 1 ? 'card analisado' : 'cards analisados'} no total
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDupModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-light)', padding: 4 }}
              >
                <X size={22} />
              </button>
            </div>

            {/* Success message after removal */}
            {dupSuccessMsg && (
              <div
                style={{
                  backgroundColor: '#EBF8E1',
                  border: '1px solid #58CC02',
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  color: '#2E7D32',
                  fontWeight: 700,
                  fontSize: 14,
                }}
              >
                <CheckCircle2 size={20} color="#58CC02" />
                <span>{dupSuccessMsg}</span>
              </div>
            )}

            {/* If zero duplicates */}
            {dupData.duplicateCount === 0 && !dupSuccessMsg && (
              <div style={{ textAlign: 'center', padding: '24px 12px' }}>
                <Sparkles size={40} color="#58CC02" style={{ margin: '0 auto 12px' }} />
                <h4 style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>Tudo limpo!</h4>
                <p style={{ color: 'var(--color-text-light)', fontSize: 14, margin: 0 }}>
                  Não foram encontradas questões ou flashcards duplicados entre as suas matérias.
                </p>
              </div>
            )}

            {/* If duplicates exist */}
            {dupData.duplicateCount > 0 && (
              <>
                <div
                  style={{
                    backgroundColor: '#FFFBEB',
                    border: '1px solid #FDE68A',
                    borderRadius: 12,
                    padding: '12px 16px',
                    marginBottom: 16,
                    fontSize: 13,
                    color: '#92400E',
                  }}
                >
                  <p style={{ margin: 0, fontWeight: 700 }}>
                    💡 Como funciona a limpeza:
                  </p>
                  <p style={{ margin: '4px 0 0', lineHeight: 1.4 }}>
                    O Duocards manterá o card original mais estudado (com maior histórico de revisões) e removerá com segurança apenas as <b>{dupData.duplicateCount} cópias repetidas</b>.
                  </p>
                </div>

                <div style={{ marginBottom: 20 }}>
                  <p style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-text-light)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                    Grupos Duplicados ({dupData.groups.length})
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto', paddingRight: 4 }}>
                    {dupData.groups.map((group, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: '#F8FAFC',
                          border: '1px solid var(--color-border)',
                          borderRadius: 10,
                          padding: '10px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--color-secondary)', textTransform: 'uppercase' }}>
                            {group.subjectName}
                          </span>
                          <p
                            style={{
                              margin: '2px 0 0',
                              fontSize: 13,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              color: 'var(--color-text)',
                            }}
                          >
                            {group.questionPreview}
                          </p>
                        </div>
                        <span
                          style={{
                            background: '#FEE2E2',
                            color: '#DC2626',
                            padding: '4px 8px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          +{group.duplicates.length} {group.duplicates.length === 1 ? 'cópia' : 'cópias'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleCloseDupModal}
                disabled={dupActionLoading}
                style={{ flex: 1, fontSize: 14, padding: '12px 8px' }}
              >
                {dupData.duplicateCount > 0 ? 'CANCELAR' : 'FECHAR'}
              </button>
              {dupData.duplicateCount > 0 && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleConfirmRemoveDuplicates}
                  disabled={dupActionLoading}
                  style={{ flex: 1.4, fontSize: 14, padding: '12px 8px', gap: 8 }}
                >
                  {dupActionLoading ? <Loader2 size={18} className="spin" /> : <Trash2 size={18} />}
                  {dupActionLoading
                    ? 'REMOVENDO...'
                    : `EXCLUIR ${dupData.duplicateCount} ${dupData.duplicateCount === 1 ? 'DUPLICADO' : 'DUPLICADOS'}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal Overlay for Backup Import */}
      {showModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 24,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && importStatus !== 'importing') handleCancel();
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: 400,
              width: '100%',
              padding: 28,
              animation: 'slideInScale 0.3s forwards cubic-bezier(0.175, 0.885, 0.32, 1.275)',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  backgroundColor: '#FFF3E0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={24} color="#FF9600" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18 }}>Importar Backup</h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-light)' }}>
                  Esta ação substituirá todos os dados atuais
                </p>
              </div>
            </div>

            {/* Preview */}
            {preview && (
              <div
                style={{
                  backgroundColor: '#F7F7F7',
                  borderRadius: 16,
                  padding: 16,
                  marginBottom: 20,
                }}
              >
                <p style={{ fontSize: 12, color: 'var(--color-text-light)', fontWeight: 700, marginBottom: 8 }}>
                  CONTEÚDO DO BACKUP
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>
                    📚 {preview.subjects} pasta{preview.subjects !== 1 ? 's' : ''}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>
                    📁 {preview.topics} tópico{preview.topics !== 1 ? 's' : ''}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>
                    🃏 {preview.flashcards} flashcard{preview.flashcards !== 1 ? 's' : ''}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>
                    📊 {preview.daily_reviews} dia{preview.daily_reviews !== 1 ? 's' : ''} de histórico
                  </div>
                </div>
                <p style={{ fontSize: 11, color: 'var(--color-text-light)', marginTop: 8, marginBottom: 0 }}>
                  Exportado em: {new Date(preview.exported_at).toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            )}

            {/* Warning */}
            <div
              style={{
                backgroundColor: '#FFF3E0',
                borderRadius: 12,
                padding: '10px 14px',
                marginBottom: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Shield size={16} color="#FF9600" style={{ flexShrink: 0 }} />
              <p style={{ margin: 0, fontSize: 12, color: '#E08500', fontWeight: 700 }}>
                Recomendamos exportar um backup dos dados atuais antes de importar.
              </p>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                className="btn btn-outline"
                onClick={handleCancel}
                disabled={importStatus === 'importing'}
                style={{ flex: 1, fontSize: 14, padding: '12px 8px' }}
              >
                CANCELAR
              </button>
              <button
                className="btn btn-danger"
                onClick={handleConfirmImport}
                disabled={importStatus === 'importing'}
                style={{ flex: 1, fontSize: 14, padding: '12px 8px', gap: 8 }}
              >
                {importStatus === 'importing' ? (
                  <>
                    <Loader2 size={18} className="spin" /> IMPORTANDO...
                  </>
                ) : (
                  'IMPORTAR'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spin animation */}
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
      `}</style>
    </>
  );
}
