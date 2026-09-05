import { NextRequest, NextResponse } from 'next/server';
import client, { initDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface BackupData {
  metadata: {
    version: number;
    app: string;
  };
  subjects: any[];
  topics: any[];
  flashcards: any[];
  user_stats: any | null;
  daily_reviews: any[];
}

function validateBackup(data: any): data is BackupData {
  if (!data || typeof data !== 'object') return false;
  if (!data.metadata || data.metadata.app !== 'duocards') return false;
  if (!Array.isArray(data.subjects)) return false;
  if (!Array.isArray(data.topics)) return false;
  if (!Array.isArray(data.flashcards)) return false;
  if (!Array.isArray(data.daily_reviews)) return false;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    await initDB();

    const data = await request.json();

    if (!validateBackup(data)) {
      return NextResponse.json(
        { error: 'Arquivo de backup inválido. Verifique se é um arquivo .duocards válido.' },
        { status: 400 }
      );
    }

    // --- Clear all existing data (order matters due to foreign keys) ---
    await client.executeMultiple(`
      DELETE FROM study_queue;
      DELETE FROM flashcards;
      DELETE FROM topics;
      DELETE FROM subjects;
      DELETE FROM folders;
      DELETE FROM daily_reviews;
      UPDATE user_stats SET total_study_seconds = 0, current_streak = 0, best_streak = 0, last_study_date = NULL WHERE id = 1;
    `);

    // --- Restore folders with ID remapping (if any) ---
    const folderIdMap = new Map<number, number>(); // old_id -> new_id
    
    if (Array.isArray((data as any).folders)) {
      for (const f of (data as any).folders) {
        const result = await client.execute({
          sql: 'INSERT INTO folders (name, color, created_at) VALUES (?, ?, ?)',
          args: [f.name, f.color || '#1CB0F6', f.created_at || new Date().toISOString()],
        });
        folderIdMap.set(Number(f.id), Number(result.lastInsertRowid));
      }
    }

    // --- Restore subjects with ID remapping ---
    const subjectIdMap = new Map<number, number>(); // old_id -> new_id

    for (const s of data.subjects) {
      const oldFolderId = s.folder_id ? Number(s.folder_id) : null;
      const newFolderId = oldFolderId ? (folderIdMap.get(oldFolderId) ?? null) : null;

      const result = await client.execute({
        sql: 'INSERT INTO subjects (name, color, folder_id, created_at) VALUES (?, ?, ?, ?)',
        args: [s.name, s.color || '#58CC02', newFolderId, s.created_at || new Date().toISOString()],
      });
      subjectIdMap.set(Number(s.id), Number(result.lastInsertRowid));
    }

    // --- Restore topics with ID remapping ---
    const topicIdMap = new Map<number, number>(); // old_id -> new_id

    for (const t of data.topics) {
      const newSubjectId = subjectIdMap.get(Number(t.subject_id));
      if (newSubjectId === undefined) continue; // skip orphaned topics

      const result = await client.execute({
        sql: 'INSERT INTO topics (subject_id, name, created_at) VALUES (?, ?, ?)',
        args: [newSubjectId, t.name, t.created_at || new Date().toISOString()],
      });
      topicIdMap.set(Number(t.id), Number(result.lastInsertRowid));
    }

    // --- Restore flashcards ---
    for (const f of data.flashcards) {
      const newSubjectId = subjectIdMap.get(Number(f.subject_id));
      if (newSubjectId === undefined) continue; // skip orphaned flashcards

      const newTopicId = f.topic_id ? (topicIdMap.get(Number(f.topic_id)) ?? null) : null;

      await client.execute({
        sql: `INSERT INTO flashcards 
              (subject_id, topic_id, front_text, front_image, back_answer, created_at,
               interval, ease_factor, repetitions, due_date, card_type, options, explanation)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          newSubjectId,
          newTopicId,
          f.front_text || null,
          f.front_image || null,
          f.back_answer,
          f.created_at || new Date().toISOString(),
          Number(f.interval ?? 0),
          Number(f.ease_factor ?? 2.5),
          Number(f.repetitions ?? 0),
          f.due_date || new Date().toISOString().split('T')[0],
          f.card_type || 'basic',
          f.options || null,
          f.explanation || null,
        ],
      });
    }

    // --- Restore user_stats ---
    if (data.user_stats) {
      await client.execute({
        sql: `UPDATE user_stats SET 
              total_study_seconds = ?,
              current_streak = ?,
              best_streak = ?,
              last_study_date = ?
              WHERE id = 1`,
        args: [
          Number(data.user_stats.total_study_seconds ?? 0),
          Number(data.user_stats.current_streak ?? 0),
          Number(data.user_stats.best_streak ?? 0),
          data.user_stats.last_study_date || null,
        ],
      });
    }

    // --- Restore daily_reviews ---
    for (const dr of data.daily_reviews) {
      await client.execute({
        sql: `INSERT OR REPLACE INTO daily_reviews (review_date, cards_reviewed, cards_correct, study_seconds)
              VALUES (?, ?, ?, ?)`,
        args: [
          dr.review_date,
          Number(dr.cards_reviewed ?? 0),
          Number(dr.cards_correct ?? 0),
          Number(dr.study_seconds ?? 0),
        ],
      });
    }

    return NextResponse.json({
      success: true,
      imported: {
        subjects: data.subjects.length,
        topics: data.topics.length,
        flashcards: data.flashcards.length,
        daily_reviews: data.daily_reviews.length,
      },
    });
  } catch (error) {
    console.error('Import error:', error);
    return NextResponse.json(
      { error: 'Falha ao importar dados. Verifique o arquivo e tente novamente.' },
      { status: 500 }
    );
  }
}
