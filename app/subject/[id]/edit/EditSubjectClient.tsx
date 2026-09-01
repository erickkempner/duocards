'use client';

import { useState } from 'react';
import { editSubject, deleteSubject } from '@/app/actions';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Trash2 } from 'lucide-react';

const COLORS = [
  '#58CC02', // Green
  '#1CB0F6', // Blue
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

export default function EditSubjectClient({ 
  subjectId, 
  initialName, 
  initialColor 
}: {
  subjectId: number;
  initialName: string;
  initialColor: string;
}) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    setLoading(true);
    await editSubject(subjectId, name.trim(), color);
    router.push(`/subject/${subjectId}`);
  };

  const handleDelete = async () => {
    if (confirm('Tem certeza que deseja apagar esta matéria? Todos os cards nela também serão apagados para sempre.')) {
      setLoading(true);
      await deleteSubject(subjectId);
      router.push('/');
    }
  };

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <Link href={`/subject/${subjectId}`} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      <div className="flex justify-between items-center mb-6">
        <h1 style={{ margin: 0 }}>Editar Matéria</h1>
        <button type="button" onClick={handleDelete} className="btn btn-outline" style={{ color: 'var(--color-danger)', borderColor: 'var(--color-danger)', padding: '8px 12px' }}>
          <Trash2 size={20} />
        </button>
      </div>
      
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700, color: 'var(--color-text)' }}>Nome da Matéria</label>
          <input 
            type="text" 
            placeholder="Ex: Inglês, Biologia..." 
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
                  borderRadius: '50%',
                  border: color === c ? '4px solid var(--color-text)' : '2px solid transparent',
                  cursor: 'pointer',
                  boxShadow: '0 4px 0 rgba(0,0,0,0.1)'
                }}
              />
            ))}
          </div>
        </div>
        
        <button type="submit" className="btn btn-primary mt-4" disabled={loading || !name.trim()}>
          {loading ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
        </button>
      </form>
    </div>
  );
}
