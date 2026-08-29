'use server';

import client, { initDB } from '@/lib/db';
import { revalidatePath } from 'next/cache';

async function ensureDB() {
  await initDB();
}

export async function getUserStats(): Promise<number> {
  await ensureDB();
  const result = await client.execute('SELECT total_study_seconds FROM user_stats WHERE id = 1');
  const row = result.rows[0] as any;
  return row ? Number(row.total_study_seconds) : 0;
}

export async function getSubjects() {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  const result = await client.execute({
    sql: `
      SELECT s.*,
        (SELECT COUNT(*) FROM study_queue sq
         JOIN flashcards f ON f.id = sq.flashcard_id
         WHERE f.subject_id = s.id AND sq.due_date = ? AND sq.status = 'pending') as pending_count,
        (SELECT COUNT(*) FROM flashcards WHERE subject_id = s.id) as total_cards
      FROM subjects s
    `,
    args: [today],
  });
  return result.rows as any[];
}

export async function createSubject(name: string, color: string) {
  await ensureDB();
  await client.execute({ sql: 'INSERT INTO subjects (name, color) VALUES (?, ?)', args: [name, color] });
  revalidatePath('/');
}

export async function getSubject(id: number) {
  await ensureDB();
  const result = await client.execute({ sql: 'SELECT * FROM subjects WHERE id = ?', args: [id] });
  return result.rows[0] as any;
}

export async function createFlashcard(subjectId: number, frontText: string, frontImageBase64: string, backAnswer: string) {
  await ensureDB();
  const result = await client.execute({
    sql: 'INSERT INTO flashcards (subject_id, front_text, front_image, back_answer) VALUES (?, ?, ?, ?)',
    args: [subjectId, frontText, frontImageBase64, backAnswer],
  });

  const today = new Date().toISOString().split('T')[0];
  await client.execute({
    sql: 'INSERT INTO study_queue (flashcard_id, due_date, status, order_index) VALUES (?, ?, ?, ?)',
    args: [result.lastInsertRowid!, today, 'pending', 0],
  });

  revalidatePath(`/subject/${subjectId}`);
  revalidatePath('/');
}

export async function getDailyQueue(subjectId: number) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  const result = await client.execute({
    sql: `
      SELECT sq.id as queue_id, sq.order_index, f.*
      FROM study_queue sq
      JOIN flashcards f ON f.id = sq.flashcard_id
      WHERE f.subject_id = ? AND sq.due_date = ? AND sq.status = 'pending'
      ORDER BY sq.order_index ASC, sq.id ASC
    `,
    args: [subjectId, today],
  });
  return result.rows as any[];
}

export async function answerCard(queueId: number, difficulty: 'easy' | 'medium' | 'hard', currentOrderIndex: number) {
  await ensureDB();
  if (difficulty === 'easy') {
    await client.execute({ sql: `UPDATE study_queue SET status = 'completed' WHERE id = ?`, args: [queueId] });
  } else if (difficulty === 'medium') {
    await client.execute({ sql: `UPDATE study_queue SET order_index = ? WHERE id = ?`, args: [currentOrderIndex + 3, queueId] });
  } else if (difficulty === 'hard') {
    await client.execute({ sql: `UPDATE study_queue SET order_index = ? WHERE id = ?`, args: [currentOrderIndex + 10, queueId] });
  }
}

export async function finishSession(subjectId: number, secondsSpent: number) {
  await ensureDB();
  await client.execute({
    sql: `UPDATE user_stats SET total_study_seconds = total_study_seconds + ? WHERE id = 1`,
    args: [secondsSpent],
  });
  revalidatePath('/');
  revalidatePath(`/subject/${subjectId}`);
}

export async function prepareDailyQueue(subjectId: number) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];

  const pendingResult = await client.execute({
    sql: `SELECT COUNT(*) as c FROM study_queue sq
          JOIN flashcards f ON f.id = sq.flashcard_id
          WHERE f.subject_id = ? AND sq.due_date = ? AND sq.status = 'pending'`,
    args: [subjectId, today],
  });
  const pendingCount = Number((pendingResult.rows[0] as any).c);

  if (pendingCount === 0) {
    const completedResult = await client.execute({
      sql: `SELECT COUNT(*) as c FROM study_queue sq
            JOIN flashcards f ON f.id = sq.flashcard_id
            WHERE f.subject_id = ? AND sq.due_date = ? AND sq.status = 'completed'`,
      args: [subjectId, today],
    });
    const completedCount = Number((completedResult.rows[0] as any).c);

    if (completedCount === 0) {
      const cards = await client.execute({
        sql: 'SELECT id FROM flashcards WHERE subject_id = ?',
        args: [subjectId],
      });

      for (let i = 0; i < cards.rows.length; i++) {
        await client.execute({
          sql: 'INSERT INTO study_queue (flashcard_id, due_date, status, order_index) VALUES (?, ?, ?, ?)',
          args: [(cards.rows[i] as any).id, today, 'pending', i],
        });
      }
    }
  }
}
