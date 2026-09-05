'use server';

import client, { initDB } from '@/lib/db';
import { revalidatePath } from 'next/cache';

async function ensureDB() {
  await initDB();
}

// ─── SM-2 Algorithm ──────────────────────────────────────────────────────────
// quality: 0=Again, 1=Hard, 2=Good, 3=Easy

type SRSResult = {
  interval: number;       // days until next review
  easeFactor: number;
  repetitions: number;
  dueDate: string;        // YYYY-MM-DD
  requeue: boolean;       // whether to put back in today's session
};

function sm2(
  quality: 0 | 1 | 2 | 3,
  prevInterval: number,
  prevEaseFactor: number,
  prevRepetitions: number,
): SRSResult {
  let interval = prevInterval;
  let easeFactor = prevEaseFactor;
  let repetitions = prevRepetitions;
  let requeue = false;

  if (quality === 0) {
    // Again — reset progress, comes back in same session AND tomorrow
    repetitions = 0;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    requeue = true;

  } else if (quality === 1) {
    // Hard — slightly longer, ease decreases
    if (interval === 0) interval = 1;
    else interval = Math.max(1, Math.round(interval * 1.2));
    easeFactor = Math.max(1.3, easeFactor - 0.15);
    // repetitions stays same — don't advance streak

  } else if (quality === 2) {
    // Good — standard SM-2 progression
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * easeFactor);
    repetitions += 1;

  } else if (quality === 3) {
    // Easy — fast progression, ease increases
    if (repetitions === 0) interval = 4;
    else if (repetitions === 1) interval = 10;
    else interval = Math.round(interval * easeFactor * 1.3);
    easeFactor = Math.min(3.5, easeFactor + 0.15);
    repetitions += 1;
  }

  const due = new Date();
  due.setDate(due.getDate() + interval);
  const dueDate = due.toISOString().split('T')[0];

  return { interval, easeFactor, repetitions, dueDate, requeue };
}
// ─────────────────────────────────────────────────────────────────────────────

// ─── Folders ────────────────────────────────────────────────────────────────
export async function getFolders() {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  const result = await client.execute({
    sql: `
      SELECT f.*,
        (SELECT COUNT(DISTINCT s.id) FROM subjects s WHERE s.folder_id = f.id) as total_subjects,
        (SELECT COUNT(fc.id) FROM flashcards fc JOIN subjects s ON s.id = fc.subject_id WHERE s.folder_id = f.id) as total_cards,
        (SELECT COUNT(fc.id) FROM flashcards fc JOIN subjects s ON s.id = fc.subject_id WHERE s.folder_id = f.id AND fc.due_date <= ?) as due_count
      FROM folders f
      ORDER BY f.id DESC
    `,
    args: [today],
  });
  return result.rows as any[];
}

export async function getFolder(id: number) {
  await ensureDB();
  const result = await client.execute({ sql: 'SELECT * FROM folders WHERE id = ?', args: [id] });
  return result.rows[0] as any;
}

export async function createFolder(name: string, color: string) {
  await ensureDB();
  const res = await client.execute({ sql: 'INSERT INTO folders (name, color) VALUES (?, ?) RETURNING id', args: [name, color] });
  revalidatePath('/');
  return Number(res.rows[0].id);
}

export async function deleteFolder(id: number) {
  await ensureDB();
  await client.execute({ sql: 'DELETE FROM folders WHERE id = ?', args: [id] });
  revalidatePath('/');
}

export async function updateSubjectFolder(subjectId: number, folderId: number | null) {
  await ensureDB();
  await client.execute({ sql: 'UPDATE subjects SET folder_id = ? WHERE id = ?', args: [folderId, subjectId] });
  revalidatePath('/');
  revalidatePath(`/subject/${subjectId}/edit`);
  if (folderId) revalidatePath(`/folder/${folderId}`);
}

export async function updateFolder(id: number, name: string, color: string) {
  await ensureDB();
  await client.execute({ sql: 'UPDATE folders SET name = ?, color = ? WHERE id = ?', args: [name, color, id] });
  revalidatePath('/');
  revalidatePath(`/folder/${id}`);
}
// ────────────────────────────────────────────────────────────────────────────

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
        (SELECT COUNT(*) FROM flashcards f
         WHERE f.subject_id = s.id AND f.due_date <= ?) as due_count,
        (SELECT COUNT(*) FROM flashcards WHERE subject_id = s.id) as total_cards
      FROM subjects s
      ORDER BY s.id DESC
    `,
    args: [today],
  });
  return result.rows as any[];
}

export async function getAllDueCount() {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  const result = await client.execute({
    sql: `SELECT COUNT(*) as count FROM flashcards WHERE due_date <= ?`,
    args: [today],
  });
  return Number((result.rows[0] as any)?.count ?? 0);
}

export async function getAllDailyQueue() {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];

  const dueResult = await client.execute({
    sql: `
      SELECT f.*, s.color as subject_color, s.name as subject_name, 'due' as source
      FROM flashcards f
      JOIN subjects s ON s.id = f.subject_id
      WHERE f.due_date <= ?
      ORDER BY f.due_date ASC, f.id ASC
    `,
    args: [today],
  });

  const requeueResult = await client.execute({
    sql: `
      SELECT f.*, s.color as subject_color, s.name as subject_name, 'requeue' as source, sq.order_index
      FROM study_queue sq
      JOIN flashcards f ON f.id = sq.flashcard_id
      JOIN subjects s ON s.id = f.subject_id
      WHERE sq.session_date = ?
      ORDER BY sq.order_index ASC
    `,
    args: [today],
  });

  const dueIds = new Set(dueResult.rows.map((r: any) => r.id));
  const requeueRows = requeueResult.rows.filter((r: any) => !dueIds.has(r.id));

  return [...dueResult.rows, ...requeueRows] as any[];
}

export async function createSubject(name: string, color: string, folderId: number | null = null) {
  await ensureDB();
  await client.execute({ sql: 'INSERT INTO subjects (name, color, folder_id) VALUES (?, ?, ?)', args: [name, color, folderId] });
  revalidatePath('/');
  if (folderId) revalidatePath(`/folder/${folderId}`);
}

export async function editSubject(id: number, name: string, color: string, folderId: number | null = null) {
  await ensureDB();
  await client.execute({ sql: 'UPDATE subjects SET name = ?, color = ?, folder_id = ? WHERE id = ?', args: [name, color, folderId, id] });
  revalidatePath('/');
  revalidatePath(`/subject/${id}`);
  if (folderId) revalidatePath(`/folder/${folderId}`);
}

export async function deleteSubject(id: number) {
  await ensureDB();
  await client.execute({ sql: 'DELETE FROM subjects WHERE id = ?', args: [id] });
  revalidatePath('/');
}

export async function getFlashcards(subjectId: number) {
  await ensureDB();
  const result = await client.execute({
    sql: `SELECT f.*, t.name as topic_name 
          FROM flashcards f 
          LEFT JOIN topics t ON f.topic_id = t.id 
          WHERE f.subject_id = ? 
          ORDER BY t.name ASC, f.id ASC`,
    args: [subjectId]
  });
  return result.rows as any[];
}

export async function editFlashcard(id: number, frontText: string, backAnswer: string, topicId: number | null) {
  await ensureDB();
  await client.execute({
    sql: 'UPDATE flashcards SET front_text = ?, back_answer = ?, topic_id = ? WHERE id = ?',
    args: [frontText, backAnswer, topicId, id]
  });
  // Get subject_id for revalidation
  const card = await client.execute({ sql: 'SELECT subject_id FROM flashcards WHERE id = ?', args: [id] });
  if (card.rows[0]) {
    revalidatePath(`/subject/${(card.rows[0] as any).subject_id}`);
  }
}

export async function deleteFlashcard(id: number) {
  await ensureDB();
  const card = await client.execute({ sql: 'SELECT subject_id FROM flashcards WHERE id = ?', args: [id] });
  await client.execute({ sql: 'DELETE FROM flashcards WHERE id = ?', args: [id] });
  if (card.rows[0]) {
    revalidatePath(`/subject/${(card.rows[0] as any).subject_id}`);
  }
}

export async function getSubject(id: number) {
  await ensureDB();
  const result = await client.execute({ sql: 'SELECT * FROM subjects WHERE id = ?', args: [id] });
  return result.rows[0] as any;
}

export async function createTopic(subjectId: number, name: string) {
  await ensureDB();
  await client.execute({ sql: 'INSERT INTO topics (subject_id, name) VALUES (?, ?)', args: [subjectId, name] });
  revalidatePath(`/subject/${subjectId}`);
}

export async function editTopic(id: number, name: string) {
  await ensureDB();
  const topic = await client.execute({ sql: 'SELECT subject_id FROM topics WHERE id = ?', args: [id] });
  await client.execute({ sql: 'UPDATE topics SET name = ? WHERE id = ?', args: [name, id] });
  if (topic.rows[0]) revalidatePath(`/subject/${(topic.rows[0] as any).subject_id}`);
}

export async function deleteTopic(id: number) {
  await ensureDB();
  const topic = await client.execute({ sql: 'SELECT subject_id FROM topics WHERE id = ?', args: [id] });
  await client.execute({ sql: 'DELETE FROM topics WHERE id = ?', args: [id] });
  if (topic.rows[0]) revalidatePath(`/subject/${(topic.rows[0] as any).subject_id}`);
}

export async function getTopics(subjectId: number) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  const result = await client.execute({
    sql: `
      SELECT t.*, 
             COUNT(f.id) as total_cards,
             SUM(CASE WHEN f.due_date <= ? THEN 1 ELSE 0 END) as due_count
      FROM topics t
      LEFT JOIN flashcards f ON f.topic_id = t.id
      WHERE t.subject_id = ?
      GROUP BY t.id
      ORDER BY t.name ASC
    `,
    args: [today, subjectId]
  });
  return result.rows.map(r => ({
    id: Number(r.id),
    name: String(r.name),
    subject_id: Number(r.subject_id),
    total_cards: Number(r.total_cards ?? 0),
    due_count: Number(r.due_count ?? 0)
  }));
}

export async function createFlashcard(subjectId: number, frontText: string, frontImageBase64: string, backAnswer: string, topicId: number | null = null) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  await client.execute({
    sql: 'INSERT INTO flashcards (subject_id, topic_id, front_text, front_image, back_answer, due_date, interval, ease_factor, repetitions, card_type) VALUES (?, ?, ?, ?, ?, ?, 0, 2.5, 0, ?)',
    args: [subjectId, topicId, frontText, frontImageBase64, backAnswer, today, 'basic'],
  });
  revalidatePath(`/subject/${subjectId}`);
  revalidatePath('/');
}

export async function createClozeFlashcards(subjectId: number, text: string, imageBase64: string, topicId: number | null = null) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  
  const regex = /\{\{(.*?)\}\}/g;
  const matches = [...text.matchAll(regex)];
  
  if (matches.length === 0) {
    throw new Error('Nenhuma lacuna encontrada. Use {{palavra}} para criar omissões.');
  }

  for (let i = 0; i < matches.length; i++) {
    const targetMatch = matches[i];
    
    // Front: alvo vira [...], outras omissões são reveladas
    let frontText = text;
    frontText = frontText.substring(0, targetMatch.index) + '[...]' + frontText.substring(targetMatch.index! + targetMatch[0].length);
    frontText = frontText.replace(/\{\{(.*?)\}\}/g, '$1');
    
    // Back: alvo vira [[palavra]] (para destacar), outras omissões são reveladas
    let backAnswer = text;
    backAnswer = backAnswer.substring(0, targetMatch.index) + `[[${targetMatch[1]}]]` + backAnswer.substring(targetMatch.index! + targetMatch[0].length);
    backAnswer = backAnswer.replace(/\{\{(.*?)\}\}/g, '$1');

    await client.execute({
      sql: 'INSERT INTO flashcards (subject_id, topic_id, front_text, front_image, back_answer, due_date, interval, ease_factor, repetitions, card_type) VALUES (?, ?, ?, ?, ?, ?, 0, 2.5, 0, ?)',
      args: [subjectId, topicId, frontText, imageBase64, backAnswer, today, 'cloze'],
    });
  }
  
  revalidatePath(`/subject/${subjectId}`);
  revalidatePath('/');
}

export async function createMultipleChoiceFlashcard(
  subjectId: number,
  question: string,
  correctAnswer: string,
  wrongOptions: string[],
  imageBase64: string,
  topicId: number | null = null,
  explanation: string = ''
) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  
  // Shuffle all options
  const allOptions = [correctAnswer, ...wrongOptions];
  for (let i = allOptions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
  }

  const optionsJson = JSON.stringify(allOptions);

  await client.execute({
    sql: 'INSERT INTO flashcards (subject_id, topic_id, front_text, front_image, back_answer, options, explanation, due_date, interval, ease_factor, repetitions, card_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 2.5, 0, ?)',
    args: [subjectId, topicId, question, imageBase64, correctAnswer, optionsJson, explanation.trim() || null, today, 'multiple_choice'],
  });
  revalidatePath(`/subject/${subjectId}`);
  revalidatePath('/');
}

// Returns cards due today (from SM-2 schedule) + "Again" re-queue for this session
export async function getDailyQueue(subjectId: number, topicId: number | null = null) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];

  let topicFilter = '';
  let dueArgs: any[] = [subjectId, today];
  let requeueArgs: any[] = [today, subjectId];
  
  if (topicId) {
    topicFilter = 'AND f.topic_id = ?';
    dueArgs.push(topicId);
    requeueArgs.push(topicId);
  }

  // Cards due today from SM-2 schedule
  const dueResult = await client.execute({
    sql: `
      SELECT f.*, 'due' as source
      FROM flashcards f
      WHERE f.subject_id = ? AND f.due_date <= ? ${topicFilter}
      ORDER BY f.due_date ASC, f.id ASC
    `,
    args: dueArgs,
  });

  // Cards in same-day re-queue (answered "Again" this session)
  const requeueResult = await client.execute({
    sql: `
      SELECT f.*, 'requeue' as source, sq.order_index
      FROM study_queue sq
      JOIN flashcards f ON f.id = sq.flashcard_id
      WHERE sq.session_date = ? AND f.subject_id = ? ${topicFilter}
      ORDER BY sq.order_index ASC
    `,
    args: requeueArgs,
  });

  // Merge: due cards first, then re-queued
  const dueIds = new Set(dueResult.rows.map((r: any) => r.id));
  const requeueRows = requeueResult.rows.filter((r: any) => !dueIds.has(r.id));

  return [...dueResult.rows, ...requeueRows] as any[];
}

export async function answerCard(
  cardId: number,
  quality: 0 | 1 | 2 | 3,
  prevInterval: number,
  prevEaseFactor: number,
  prevRepetitions: number,
) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];
  const { interval, easeFactor, repetitions, dueDate, requeue } = sm2(quality, prevInterval, prevEaseFactor, prevRepetitions);

  // Update the card's SRS data
  await client.execute({
    sql: `UPDATE flashcards SET interval = ?, ease_factor = ?, repetitions = ?, due_date = ? WHERE id = ?`,
    args: [interval, easeFactor, repetitions, dueDate, cardId],
  });

  if (requeue) {
    // Put card back in today's session queue (INSERT OR REPLACE to handle duplicates)
    const maxOrder = await client.execute({
      sql: `SELECT COALESCE(MAX(order_index), 0) as m FROM study_queue WHERE session_date = ?`,
      args: [today],
    });
    const nextOrder = Number((maxOrder.rows[0] as any).m) + 1;
    await client.execute({
      sql: `INSERT OR REPLACE INTO study_queue (flashcard_id, session_date, order_index) VALUES (?, ?, ?)`,
      args: [cardId, today, nextOrder],
    });
  } else {
    // Remove from re-queue if it was there
    await client.execute({
      sql: `DELETE FROM study_queue WHERE flashcard_id = ? AND session_date = ?`,
      args: [cardId, today],
    });
  }
}

export async function finishSession(subjectId: number, secondsSpent: number, cardsReviewed: number, cardsCorrect: number) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];

  // Update total time
  await client.execute({
    sql: `UPDATE user_stats SET total_study_seconds = total_study_seconds + ? WHERE id = 1`,
    args: [secondsSpent],
  });

  // Calculate streak
  const statsRow = await client.execute('SELECT current_streak, best_streak, last_study_date FROM user_stats WHERE id = 1');
  const row = statsRow.rows[0] as any;
  const lastDate: string | null = row?.last_study_date ?? null;
  let streak = Number(row?.current_streak ?? 0);
  let bestStreak = Number(row?.best_streak ?? 0);

  if (lastDate === today) {
    // Already studied today — don't change streak
  } else {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    if (lastDate === yesterdayStr) {
      // Consecutive day — increase streak
      streak += 1;
    } else {
      // Gap — reset streak to 1
      streak = 1;
    }
    if (streak > bestStreak) bestStreak = streak;
  }

  await client.execute({
    sql: `UPDATE user_stats SET current_streak = ?, best_streak = ?, last_study_date = ? WHERE id = 1`,
    args: [streak, bestStreak, today],
  });

  // Save daily_reviews
  await client.execute({
    sql: `
      INSERT INTO daily_reviews (review_date, cards_reviewed, cards_correct, study_seconds)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(review_date) DO UPDATE SET
        cards_reviewed = cards_reviewed + excluded.cards_reviewed,
        cards_correct = cards_correct + excluded.cards_correct,
        study_seconds = study_seconds + excluded.study_seconds
    `,
    args: [today, cardsReviewed, cardsCorrect, secondsSpent],
  });

  revalidatePath('/');
  revalidatePath(`/subject/${subjectId}`);
  revalidatePath('/stats');
}

export async function getStreakData() {
  await ensureDB();
  const row = await client.execute('SELECT current_streak, best_streak, last_study_date, total_study_seconds FROM user_stats WHERE id = 1');
  const r = row.rows[0] as any;
  const today = new Date().toISOString().split('T')[0];
  const studiedToday = r?.last_study_date === today;
  return {
    currentStreak: Number(r?.current_streak ?? 0),
    bestStreak: Number(r?.best_streak ?? 0),
    studiedToday,
    totalSeconds: Number(r?.total_study_seconds ?? 0),
  };
}

export async function savePushSubscription(endpoint: string, p256dh: string, auth: string) {
  await ensureDB();
  await client.execute({
    sql: `INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?)`,
    args: [endpoint, p256dh, auth],
  });
}

export async function removePushSubscription(endpoint: string) {
  await ensureDB();
  await client.execute({
    sql: `DELETE FROM push_subscriptions WHERE endpoint = ?`,
    args: [endpoint],
  });
}

export async function getDailyHistory(days = 7) {
  await ensureDB();
  const result = await client.execute({
    sql: `
      SELECT review_date, cards_reviewed, cards_correct, study_seconds
      FROM daily_reviews
      ORDER BY review_date DESC
      LIMIT ?
    `,
    args: [days],
  });
  return result.rows as any[];
}


export async function getSubjectStats(subjectId: number) {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];

  const result = await client.execute({
    sql: `
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN due_date <= ? THEN 1 ELSE 0 END) as due_today,
        SUM(CASE WHEN due_date > ? THEN 1 ELSE 0 END) as scheduled,
        SUM(CASE WHEN repetitions = 0 THEN 1 ELSE 0 END) as new_cards,
        ROUND(AVG(ease_factor), 2) as avg_ease
      FROM flashcards WHERE subject_id = ?
    `,
    args: [today, today, subjectId],
  });
  return result.rows[0] as any;
}

export async function getGlobalStats() {
  await ensureDB();
  const today = new Date().toISOString().split('T')[0];

  // Total de cards globais por estado
  const overview = await client.execute({
    sql: `
      SELECT
        COUNT(*) as total_cards,
        SUM(CASE WHEN repetitions = 0 THEN 1 ELSE 0 END) as new_cards,
        SUM(CASE WHEN repetitions > 0 AND due_date <= ? THEN 1 ELSE 0 END) as due_today,
        SUM(CASE WHEN due_date > ? THEN 1 ELSE 0 END) as scheduled,
        SUM(CASE WHEN repetitions >= 3 THEN 1 ELSE 0 END) as mature,
        ROUND(AVG(CASE WHEN repetitions > 0 THEN ease_factor ELSE NULL END), 2) as avg_ease,
        ROUND(AVG(CASE WHEN repetitions > 0 THEN interval ELSE NULL END), 1) as avg_interval
      FROM flashcards
    `,
    args: [today, today],
  });

  // Cards por matéria (ranking)
  const bySubject = await client.execute({
    sql: `
      SELECT
        s.name, s.color,
        COUNT(f.id) as total,
        SUM(CASE WHEN f.due_date <= ? THEN 1 ELSE 0 END) as due,
        SUM(CASE WHEN f.repetitions = 0 THEN 1 ELSE 0 END) as new_cards,
        SUM(CASE WHEN f.repetitions >= 3 THEN 1 ELSE 0 END) as mature,
        ROUND(AVG(f.ease_factor), 2) as avg_ease
      FROM subjects s
      LEFT JOIN flashcards f ON f.subject_id = s.id
      GROUP BY s.id, s.name, s.color
      ORDER BY due DESC, total DESC
    `,
    args: [today],
  });

  // Próximos 7 dias de revisões agendadas
  const forecast = await client.execute({
    sql: `
      SELECT
        due_date,
        COUNT(*) as count
      FROM flashcards
      WHERE due_date >= ? AND due_date <= date(?, '+7 days')
      GROUP BY due_date
      ORDER BY due_date ASC
    `,
    args: [today, today],
  });

  // Heatmap: histórico de estudos dos últimos 140 dias (20 semanas)
  const heatmap = await client.execute({
    sql: `
      SELECT
        review_date,
        cards_reviewed
      FROM daily_reviews
      WHERE review_date >= date(?, '-140 days')
      ORDER BY review_date ASC
    `,
    args: [today],
  });

  // Total de tempo estudado + streak
  const statsRow = await client.execute('SELECT * FROM user_stats WHERE id = 1');
  const totalSeconds = Number((statsRow.rows[0] as any)?.total_study_seconds ?? 0);
  const currentStreak = Number((statsRow.rows[0] as any)?.current_streak ?? 0);
  const bestStreak = Number((statsRow.rows[0] as any)?.best_streak ?? 0);

  // Totais históricos de revisões e acurácia
  const reviewHistory = await client.execute({
    sql: `
      SELECT 
        COALESCE(SUM(cards_reviewed), 0) as total_reviews,
        COALESCE(SUM(cards_correct), 0) as total_correct,
        COUNT(*) as days_studied
      FROM daily_reviews
    `,
  });
  const totalReviews = Number((reviewHistory.rows[0] as any)?.total_reviews ?? 0);
  const totalCorrect = Number((reviewHistory.rows[0] as any)?.total_correct ?? 0);
  const daysStudied = Number((reviewHistory.rows[0] as any)?.days_studied ?? 0);
  const accuracyRate = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;

  return {
    overview: overview.rows[0] as any,
    bySubject: bySubject.rows as any[],
    forecast: forecast.rows as any[],
    heatmap: heatmap.rows as any[],
    totalSeconds,
    currentStreak,
    bestStreak,
    totalReviews,
    accuracyRate,
    daysStudied,
  };
}
