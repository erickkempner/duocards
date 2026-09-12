'use client';

import { useState, Suspense, useEffect } from 'react';
import { createSubject, getFolders } from '@/lib/localActions';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

const COLORS = [
  '#58CC02', '#1CB0F6', '#FF4B4B', '#FFC800', '#CE82FF',
  '#FF9600', '#00C9B1', '#FF77A8', '#2B70C9', '#898989', '#8B4513',
];

type Folder = { id: number; name: string; color: string };

function NewSubjectForm() {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [folders, setFolders] = useState<Folder[]>([]);
  
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const folderIdParam = searchParams.get('folderId');
  const [folderId, setFolderId] = useState<number | null>(folderIdParam ? parseInt(folderIdParam, 10) : null);

  useEffect(() => {
    getFolders().then(setFolders).catch(console.error);
  }, []);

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

  const backUrl = folderIdParam ? `/folder/${folderIdParam}` : '/';

  return (
    <div className="container" style={{ paddingBottom: 90 }}>
      <Link href={backUrl} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      <h1 className="mb-6">Nova Pasta</h1>
      
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <div>
          <label className="mb-2 block" style={{ fontWeight: 700, color: 'var(--color-text)' }}>Nome da Pasta</label>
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

        {folders.length > 0 ? (
          <div>
            <label className="mb-2 block" style={{ fontWeight: 700, color: 'var(--color-text)' }}>Matéria</label>
            <select 
              className="input-field" 
              value={folderId || ''} 
              onChange={e => setFolderId(e.target.value ? parseInt(e.target.value) : null)}
              required
            >
              <option value="" disabled>Selecione uma Matéria...</option>
              {folders.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <p style={{ color: 'var(--color-text-light)', fontSize: 13, marginTop: 8 }}>
              Toda pasta deve pertencer a uma Matéria.
            </p>
          </div>
        ) : (
          <p style={{ color: 'var(--color-danger)', fontWeight: 'bold' }}>
            Você precisa criar uma Matéria antes de criar Pastas.
          </p>
        )}
        
        <button type="submit" className="btn btn-primary mt-4" disabled={loading || !name.trim() || (folders.length > 0 && !folderId) || folders.length === 0}>
          {loading ? 'SALVANDO...' : 'CRIAR PASTA'}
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
