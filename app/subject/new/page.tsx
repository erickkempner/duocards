'use client';

import { useState, Suspense } from 'react';
import { createSubject } from '@/app/actions';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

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

function NewSubjectForm() {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [loading, setLoading] = useState(false);
  
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const folderIdParam = searchParams.get('folderId');
  const folderId = folderIdParam ? parseInt(folderIdParam, 10) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    
    setLoading(true);
    await createSubject(name.trim(), color, folderId);
    
    if (folderId) {
      router.push(`/folder/${folderId}`);
    } else {
      router.push('/');
    }
  };

  const backUrl = folderId ? `/folder/${folderId}` : '/';

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <Link href={backUrl} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      <h1 className="mb-6">Nova Matéria</h1>
      
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700, color: 'var(--color-text)' }}>Nome da Matéria</label>
          <input 
            type="text" 
            placeholder="Ex: Inglês, Biologia..." 
            value={name} 
            onChange={e => setName(e.target.value)}
            maxLength={30}
            autoFocus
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
          {loading ? 'SALVANDO...' : 'CRIAR MATÉRIA'}
        </button>
      </form>
    </div>
  );
}

export default function NewSubject() {
  return (
    <Suspense fallback={<div className="container"><p>Carregando...</p></div>}>
      <NewSubjectForm />
    </Suspense>
  );
}
