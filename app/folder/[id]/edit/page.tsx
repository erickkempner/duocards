'use client';

import { useState, useEffect, use } from 'react';
import { getFolder, updateFolder, deleteFolder } from '@/lib/localActions';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Trash2 } from 'lucide-react';

const COLORS = [
  '#1CB0F6', // Blue
  '#58CC02', // Green
  '#FF4B4B', // Red
  '#FFC800', // Yellow
  '#CE82FF', // Purple
  '#FF9600', // Orange
  '#00C9B1', // Teal/Cyan
  '#FF77A8', // Pink
  '#2B70C9', // Dark Blue
  '#898989', // Gray
  '#8B4513', // Brown
];

export default function EditFolder({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const folderId = parseInt(resolvedParams.id, 10);
  
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  
  const router = useRouter();

  useEffect(() => {
    getFolder(folderId).then(folder => {
      if (folder) {
        setName(folder.name);
        setColor(folder.color);
      }
      setLoading(false);
    });
  }, [folderId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    setSaving(true);
    await updateFolder(folderId, name.trim(), color);
    router.push(`/folder/${folderId}`);
  };

  const handleDelete = async () => {
    setSaving(true);
    await deleteFolder(folderId);
    router.push('/');
  };

  if (loading) {
    return <div className="container"><p>Carregando...</p></div>;
  }

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <Link href={`/folder/${folderId}`} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      <h1 className="mb-6">Editar Matéria</h1>
      
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700, color: 'var(--color-text)' }}>Nome da Matéria</label>
          <input 
            type="text" 
            value={name} 
            onChange={e => setName(e.target.value)}
            maxLength={30}
            required
            className="input-field"
          />
        </div>
        
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700, color: 'var(--color-text)' }}>Cor</label>
          <div className="flex gap-4" style={{ flexWrap: 'wrap' }}>
            {COLORS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{
                  backgroundColor: c,
                  width: 48,
                  height: 48,
                  borderRadius: '16px',
                  border: color === c ? '4px solid var(--color-text)' : '2px solid transparent',
                  cursor: 'pointer',
                  boxShadow: '0 4px 0 rgba(0,0,0,0.1)'
                }}
              />
            ))}
          </div>
        </div>
        
        <button type="submit" className="btn btn-primary mt-4" disabled={saving || !name.trim()}>
          {saving ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
        </button>
      </form>

      <div className="mt-12 p-6" style={{ border: '2px dashed var(--color-danger)', borderRadius: 16 }}>
        <h3 style={{ color: 'var(--color-danger)', marginTop: 0 }}>Excluir Matéria</h3>
        <p style={{ color: 'var(--color-text-light)', fontSize: 14 }}>
          Isso excluirá a matéria. As pastas dentro dela <strong>não</strong> serão excluídas, elas apenas ficarão soltas na tela inicial.
        </p>
        
        {showDeleteConfirm ? (
          <div className="flex gap-2 mt-4">
            <button onClick={handleDelete} className="btn" style={{ flex: 1, backgroundColor: 'var(--color-danger)', color: 'white' }} disabled={saving}>
              SIM, EXCLUIR
            </button>
            <button onClick={() => setShowDeleteConfirm(false)} className="btn btn-outline" style={{ flex: 1 }} disabled={saving}>
              CANCELAR
            </button>
          </div>
        ) : (
          <button onClick={() => setShowDeleteConfirm(true)} className="btn btn-outline mt-4 w-full flex items-center justify-center gap-2" style={{ color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}>
            <Trash2 size={18} /> EXCLUIR MATÉRIA
          </button>
        )}
      </div>
    </div>
  );
}
