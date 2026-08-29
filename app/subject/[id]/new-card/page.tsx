'use client';

import { useState } from 'react';
import { createFlashcard } from '@/app/actions';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Image as ImageIcon } from 'lucide-react';

export default function NewCard({ params }: { params: { id: string } }) {
  const subjectId = parseInt(params.id);
  const router = useRouter();
  
  const [frontText, setFrontText] = useState('');
  const [backAnswer, setBackAnswer] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backAnswer.trim()) return;
    
    setLoading(true);
    
    await createFlashcard(subjectId, frontText.trim(), imagePreview, backAnswer.trim());
    
    // Voltar para a materia
    router.push(`/subject/${subjectId}`);
  };

  return (
    <div className="container">
      <Link href={`/subject/${subjectId}`} className="flex items-center gap-2 mb-8" style={{ color: 'var(--color-text-light)', textDecoration: 'none', fontWeight: 700 }}>
        <ArrowLeft size={20} /> Voltar
      </Link>
      
      <h1 className="mb-6">Adicionar Flashcard</h1>
      
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <div className="card">
          <h3 className="mb-4">Frente do Card (Pergunta)</h3>
          
          <div className="flex flex-col gap-4">
            <input 
              type="text" 
              placeholder="Digite o texto da pergunta..." 
              value={frontText} 
              onChange={e => setFrontText(e.target.value)}
            />
            
            <div>
              <label className="btn btn-outline w-full flex items-center justify-center gap-2 cursor-pointer" style={{ padding: 12 }}>
                <ImageIcon size={20} /> {imageFile ? 'Trocar Imagem' : 'Adicionar Imagem (Opcional)'}
                <input type="file" accept="image/*" className="hidden" style={{ display: 'none' }} onChange={handleImageChange} />
              </label>
              
              {imagePreview && (
                <div className="mt-4 flex justify-center">
                  <img src={imagePreview} className="image-preview" alt="Preview" />
                </div>
              )}
            </div>
          </div>
        </div>
        
        <div className="card">
          <h3 className="mb-4" style={{ color: 'var(--color-primary)' }}>Verso do Card (Resposta)</h3>
          <textarea 
            placeholder="Digite a resposta correta..." 
            value={backAnswer}
            onChange={e => setBackAnswer(e.target.value)}
            rows={3}
            required
          />
        </div>
        
        <button type="submit" className="btn btn-primary mt-4" disabled={loading || !backAnswer.trim()}>
          {loading ? 'SALVANDO...' : 'CRIAR FLASHCARD'}
        </button>
      </form>
    </div>
  );
}
