// Client-side actions that mirror app/actions.ts
// All reads/writes go to IndexedDB — works offline
// Mutations also queue a server sync for when online

import {
  dbGet, dbGetAll, dbGetAllByIndex, dbPut, dbDelete,
  getNextTempId, queueSync, getToday,
} from './localDB';

// ─── SM-2 Algorithm (copied from server) ────────────────────────────

type SRSResult = {
  interval: number;
  easeFactor: number;
  repetitions: number;
  dueDate: string;
  requeue: boolean;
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
    repetitions = 0;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    requeue = true;
  } else if (quality === 1) {
    if (interval === 0) interval = 1;
    else interval = Math.max(1, Math.round(interval * 1.2));
    easeFactor = Math.max(1.3, easeFactor - 0.15);
  } else if (quality === 2) {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * easeFactor);
    repetitions += 1;
  } else if (quality === 3) {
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

// ─── Types ──────────────────────────────────────────────────────────

export type Folder = {
  id: number;
  name: string;
  color: string;
  created_at?: string;
};

export type Subject = {
  id: number;
  name: string;
  color: string;
  folder_id: number | null;
  created_at?: string;
};

export type Flashcard = {
  id: number;
  subject_id: number;
  topic_id: number | null;
  front_text: string | null;
  front_image: string | null;
  back_answer: string;
  created_at?: string;
  interval: number;
  ease_factor: number;
  repetitions: number;
  due_date: string;
  card_type: string;
  options: string | null;
  explanation: string | null;
};

export type Topic = {
  id: number;
  subject_id: number;
  name: string;
  created_at?: string;
};

export type UserStats = {
  id: number;
  total_study_seconds: number;
  current_streak: number;
  best_streak: number;
  last_study_date: string | null;
};

export type DailyReview = {
  id: number;
  review_date: string;
  cards_reviewed: number;
  cards_correct: number;
  study_seconds: number;
};

export type StudyQueueItem = {
  id: number;
  flashcard_id: number;
  session_date: string;
  order_index: number;
};

// ─── Read Operations ────────────────────────────────────────────────

export async function getFolders() {
  const today = getToday();
  const folders = await dbGetAll<Folder>('folders');
  const subjects = await dbGetAll<Subject>('subjects');
  const flashcards = await dbGetAll<Flashcard>('flashcards');

  return folders
    .map(f => {
      const folderSubjects = subjects.filter(s => s.folder_id === f.id);
      const folderSubjectIds = new Set(folderSubjects.map(s => s.id));
      const folderCards = flashcards.filter(c => folderSubjectIds.has(c.subject_id));
      return {
        ...f,
        total_subjects: folderSubjects.length,
        total_cards: folderCards.length,
        due_count: folderCards.filter(c => c.due_date <= today).length,
      };
    })
    .sort((a, b) => b.id - a.id);
}

export async function getFolder(id: number) {
  return dbGet<Folder>('folders', id);
}

export async function getSubjects() {
  const today = getToday();
  const subjects = await dbGetAll<Subject>('subjects');
  const flashcards = await dbGetAll<Flashcard>('flashcards');

  return subjects
    .map(s => {
      const cards = flashcards.filter(c => c.subject_id === s.id);
      return {
        ...s,
        due_count: cards.filter(c => c.due_date <= today).length,
        total_cards: cards.length,
      };
    })
    .sort((a, b) => b.id - a.id);
}

export async function getSubject(id: number) {
  return dbGet<Subject>('subjects', id);
}

export async function getFlashcards(subjectId: number) {
  const cards = await dbGetAllByIndex<Flashcard>('flashcards', 'subject_id', subjectId);
  const topics = await dbGetAllByIndex<Topic>('topics', 'subject_id', subjectId);
  const topicMap = new Map(topics.map(t => [t.id, t.name]));

  return cards
    .map(c => ({
      ...c,
      topic_name: c.topic_id ? topicMap.get(c.topic_id) ?? null : null,
    }))
    .sort((a, b) => {
      const tn = (a.topic_name ?? '').localeCompare(b.topic_name ?? '');
      return tn !== 0 ? tn : a.id - b.id;
    });
}

export async function getTopics(subjectId: number) {
  const today = getToday();
  const topics = await dbGetAllByIndex<Topic>('topics', 'subject_id', subjectId);
  const cards = await dbGetAllByIndex<Flashcard>('flashcards', 'subject_id', subjectId);

  return topics
    .map(t => ({
      id: t.id,
      name: t.name,
      subject_id: t.subject_id,
      total_cards: cards.filter(c => c.topic_id === t.id).length,
      due_count: cards.filter(c => c.topic_id === t.id && c.due_date <= today).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getAllDueCount() {
  const today = getToday();
  const cards = await dbGetAll<Flashcard>('flashcards');
  return cards.filter(c => c.due_date <= today).length;
}

export async function getDailyQueue(subjectId: number, topicId: number | null = null) {
  const today = getToday();
  const allCards = await dbGetAllByIndex<Flashcard>('flashcards', 'subject_id', subjectId);
  const studyQueue = await dbGetAll<StudyQueueItem>('study_queue');

  let dueCards = allCards.filter(c => c.due_date <= today);
  if (topicId) dueCards = dueCards.filter(c => c.topic_id === topicId);
  dueCards.sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id - b.id);
  const dueWithSource = dueCards.map(c => ({ ...c, source: 'due' as const }));

  const dueIds = new Set(dueCards.map(c => c.id));
  let requeueItems = studyQueue
    .filter(sq => sq.session_date === today)
    .sort((a, b) => a.order_index - b.order_index);

  const requeueCards: (Flashcard & { source: 'requeue'; order_index: number })[] = [];
  for (const sq of requeueItems) {
    if (dueIds.has(sq.flashcard_id)) continue;
    const card = allCards.find(c => c.id === sq.flashcard_id);
    if (!card) continue;
    if (topicId && card.topic_id !== topicId) continue;
    requeueCards.push({ ...card, source: 'requeue', order_index: sq.order_index });
  }

  return [...dueWithSource, ...requeueCards];
}

export async function getAllDailyQueue() {
  const today = getToday();
  const allCards = await dbGetAll<Flashcard>('flashcards');
  const allSubjects = await dbGetAll<Subject>('subjects');
  const studyQueue = await dbGetAll<StudyQueueItem>('study_queue');
  const subjectMap = new Map(allSubjects.map(s => [s.id, s]));

  const dueCards = allCards
    .filter(c => c.due_date <= today)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id - b.id)
    .map(c => {
      const s = subjectMap.get(c.subject_id);
      return { ...c, subject_color: s?.color ?? '#58CC02', subject_name: s?.name ?? '', source: 'due' as const };
    });

  const dueIds = new Set(dueCards.map(c => c.id));
  const requeueItems = studyQueue
    .filter(sq => sq.session_date === today)
    .sort((a, b) => a.order_index - b.order_index);

  const requeueCards: (Flashcard & { subject_color: string; subject_name: string; source: 'requeue' })[] = [];
  for (const sq of requeueItems) {
    if (dueIds.has(sq.flashcard_id)) continue;
    const card = allCards.find(c => c.id === sq.flashcard_id);
    if (!card) continue;
    const s = subjectMap.get(card.subject_id);
    requeueCards.push({
      ...card,
      subject_color: s?.color ?? '#58CC02',
      subject_name: s?.name ?? '',
      source: 'requeue' as const,
    });
  }

  return [...dueCards, ...requeueCards];
}

export async function getStreakData() {
  const stats = await dbGet<UserStats>('user_stats', 1);
  const today = getToday();
  return {
    currentStreak: stats?.current_streak ?? 0,
    bestStreak: stats?.best_streak ?? 0,
    studiedToday: stats?.last_study_date === today,
    totalSeconds: stats?.total_study_seconds ?? 0,
  };
}

export async function getUserStats(): Promise<number> {
  const stats = await dbGet<UserStats>('user_stats', 1);
  return stats?.total_study_seconds ?? 0;
}

export async function getSubjectStats(subjectId: number) {
  const today = getToday();
  const cards = await dbGetAllByIndex<Flashcard>('flashcards', 'subject_id', subjectId);
  return {
    total: cards.length,
    due_today: cards.filter(c => c.due_date <= today).length,
    scheduled: cards.filter(c => c.due_date > today).length,
    new_cards: cards.filter(c => c.repetitions === 0).length,
    avg_ease: cards.length > 0 ? +(cards.reduce((s, c) => s + c.ease_factor, 0) / cards.length).toFixed(2) : 2.5,
  };
}

export async function getDailyHistory(days = 7) {
  const reviews = await dbGetAll<DailyReview>('daily_reviews');
  return reviews
    .sort((a, b) => b.review_date.localeCompare(a.review_date))
    .slice(0, days);
}

export async function getGlobalStats() {
  const today = getToday();
  const cards = await dbGetAll<Flashcard>('flashcards');
  const subjects = await dbGetAll<Subject>('subjects');
  const reviews = await dbGetAll<DailyReview>('daily_reviews');
  const stats = await dbGet<UserStats>('user_stats', 1);

  const reviewed = cards.filter(c => c.repetitions > 0);
  const overview = {
    total_cards: cards.length,
    new_cards: cards.filter(c => c.repetitions === 0).length,
    due_today: cards.filter(c => c.repetitions > 0 && c.due_date <= today).length + cards.filter(c => c.repetitions === 0 && c.due_date <= today).length,
    scheduled: cards.filter(c => c.due_date > today).length,
    mature: cards.filter(c => c.repetitions >= 3).length,
    avg_ease: reviewed.length > 0 ? +(reviewed.reduce((s, c) => s + c.ease_factor, 0) / reviewed.length).toFixed(2) : 2.5,
    avg_interval: reviewed.length > 0 ? +(reviewed.reduce((s, c) => s + c.interval, 0) / reviewed.length).toFixed(1) : 0,
  };

  const bySubject = subjects.map(s => {
    const sCards = cards.filter(c => c.subject_id === s.id);
    return {
      name: s.name,
      color: s.color,
      total: sCards.length,
      due: sCards.filter(c => c.due_date <= today).length,
      new_cards: sCards.filter(c => c.repetitions === 0).length,
      mature: sCards.filter(c => c.repetitions >= 3).length,
      avg_ease: sCards.length > 0 ? +(sCards.reduce((sum, c) => sum + c.ease_factor, 0) / sCards.length).toFixed(2) : 2.5,
    };
  }).sort((a, b) => b.due - a.due || b.total - a.total);

  // Forecast: next 7 days
  const forecast: { due_date: string; count: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const count = cards.filter(c => c.due_date === dateStr).length;
    if (count > 0) forecast.push({ due_date: dateStr, count });
  }

  // Heatmap: last 140 days
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 140);
  const cutoffStr = cutoff.toISOString().split('T')[0];
  const heatmap = reviews
    .filter(r => r.review_date >= cutoffStr)
    .map(r => ({ review_date: r.review_date, cards_reviewed: r.cards_reviewed }))
    .sort((a, b) => a.review_date.localeCompare(b.review_date));

  const totalReviews = reviews.reduce((s, r) => s + r.cards_reviewed, 0);
  const totalCorrect = reviews.reduce((s, r) => s + r.cards_correct, 0);
  const daysStudied = reviews.length;
  const accuracyRate = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;

  return {
    overview,
    bySubject,
    forecast,
    heatmap,
    totalSeconds: stats?.total_study_seconds ?? 0,
    currentStreak: stats?.current_streak ?? 0,
    bestStreak: stats?.best_streak ?? 0,
    totalReviews,
    accuracyRate,
    daysStudied,
  };
}

// ─── Write Operations (Local + Queue Sync) ──────────────────────────

export async function createFolder(name: string, color: string): Promise<number> {
  const id = await getNextTempId();
  await dbPut('folders', { id, name, color, created_at: new Date().toISOString() });
  await queueSync({ action: 'createFolder', args: [name, color], tempId: id, createdAt: Date.now() });
  return id;
}

export async function updateFolder(id: number, name: string, color: string) {
  const folder = await dbGet<Folder>('folders', id);
  if (folder) {
    await dbPut('folders', { ...folder, name, color });
  }
  await queueSync({ action: 'updateFolder', args: [id, name, color], createdAt: Date.now() });
}

export async function deleteFolder(id: number) {
  await dbDelete('folders', id);
  // Unset folder_id on subjects in this folder
  const subjects = await dbGetAll<Subject>('subjects');
  for (const s of subjects) {
    if (s.folder_id === id) {
      await dbPut('subjects', { ...s, folder_id: null });
    }
  }
  await queueSync({ action: 'deleteFolder', args: [id], createdAt: Date.now() });
}

export async function createSubject(name: string, color: string, folderId: number | null = null): Promise<number> {
  const id = await getNextTempId();
  await dbPut('subjects', { id, name, color, folder_id: folderId, created_at: new Date().toISOString() });
  await queueSync({ action: 'createSubject', args: [name, color, folderId], tempId: id, createdAt: Date.now() });
  return id;
}

export async function editSubject(id: number, name: string, color: string, folderId: number | null = null) {
  const subject = await dbGet<Subject>('subjects', id);
  if (subject) {
    await dbPut('subjects', { ...subject, name, color, folder_id: folderId });
  }
  await queueSync({ action: 'editSubject', args: [id, name, color, folderId], createdAt: Date.now() });
}

export async function deleteSubject(id: number) {
  await dbDelete('subjects', id);
  // Cascade delete flashcards and topics
  const cards = await dbGetAllByIndex<Flashcard>('flashcards', 'subject_id', id);
  for (const c of cards) await dbDelete('flashcards', c.id);
  const topics = await dbGetAllByIndex<Topic>('topics', 'subject_id', id);
  for (const t of topics) await dbDelete('topics', t.id);
  await queueSync({ action: 'deleteSubject', args: [id], createdAt: Date.now() });
}

export async function updateSubjectFolder(subjectId: number, folderId: number | null) {
  const subject = await dbGet<Subject>('subjects', subjectId);
  if (subject) {
    await dbPut('subjects', { ...subject, folder_id: folderId });
  }
  await queueSync({ action: 'updateSubjectFolder', args: [subjectId, folderId], createdAt: Date.now() });
}

export async function createTopic(subjectId: number, name: string): Promise<number> {
  const id = await getNextTempId();
  await dbPut('topics', { id, subject_id: subjectId, name, created_at: new Date().toISOString() });
  await queueSync({ action: 'createTopic', args: [subjectId, name], tempId: id, createdAt: Date.now() });
  return id;
}

export async function editTopic(id: number, name: string) {
  const topic = await dbGet<Topic>('topics', id);
  if (topic) {
    await dbPut('topics', { ...topic, name });
  }
  await queueSync({ action: 'editTopic', args: [id, name], createdAt: Date.now() });
}

export async function deleteTopic(id: number) {
  // Unset topic_id on flashcards
  const topic = await dbGet<Topic>('topics', id);
  if (topic) {
    const cards = await dbGetAllByIndex<Flashcard>('flashcards', 'subject_id', topic.subject_id);
    for (const c of cards) {
      if (c.topic_id === id) {
        await dbPut('flashcards', { ...c, topic_id: null });
      }
    }
  }
  await dbDelete('topics', id);
  await queueSync({ action: 'deleteTopic', args: [id], createdAt: Date.now() });
}

export async function createFlashcard(
  subjectId: number,
  frontText: string,
  frontImageBase64: string,
  backAnswer: string,
  topicId: number | null = null,
): Promise<number> {
  const id = await getNextTempId();
  const today = getToday();
  await dbPut('flashcards', {
    id,
    subject_id: subjectId,
    topic_id: topicId,
    front_text: frontText,
    front_image: frontImageBase64 || null,
    back_answer: backAnswer,
    created_at: new Date().toISOString(),
    interval: 0,
    ease_factor: 2.5,
    repetitions: 0,
    due_date: today,
    card_type: 'basic',
    options: null,
    explanation: null,
  });
  await queueSync({
    action: 'createFlashcard',
    args: [subjectId, frontText, frontImageBase64, backAnswer, topicId],
    tempId: id,
    createdAt: Date.now(),
  });
  return id;
}

export async function createClozeFlashcards(
  subjectId: number,
  text: string,
  imageBase64: string,
  topicId: number | null = null,
) {
  const today = getToday();
  const regex = /\{\{(.*?)\}\}/g;
  const matches = [...text.matchAll(regex)];

  if (matches.length === 0) {
    throw new Error('Nenhuma lacuna encontrada. Use {{palavra}} para criar omissões.');
  }

  for (let i = 0; i < matches.length; i++) {
    const targetMatch = matches[i];
    let frontText = text;
    frontText = frontText.substring(0, targetMatch.index) + '[...]' + frontText.substring(targetMatch.index! + targetMatch[0].length);
    frontText = frontText.replace(/\{\{(.*?)\}\}/g, '$1');

    let backAnswer = text;
    backAnswer = backAnswer.substring(0, targetMatch.index) + `[[${targetMatch[1]}]]` + backAnswer.substring(targetMatch.index! + targetMatch[0].length);
    backAnswer = backAnswer.replace(/\{\{(.*?)\}\}/g, '$1');

    const id = await getNextTempId();
    await dbPut('flashcards', {
      id,
      subject_id: subjectId,
      topic_id: topicId,
      front_text: frontText,
      front_image: imageBase64 || null,
      back_answer: backAnswer,
      created_at: new Date().toISOString(),
      interval: 0,
      ease_factor: 2.5,
      repetitions: 0,
      due_date: today,
      card_type: 'cloze',
      options: null,
      explanation: null,
    });
  }
  await queueSync({
    action: 'createClozeFlashcards',
    args: [subjectId, text, imageBase64, topicId],
    createdAt: Date.now(),
  });
}

export async function createMultipleChoiceFlashcard(
  subjectId: number,
  question: string,
  correctAnswer: string,
  wrongOptions: string[],
  imageBase64: string,
  topicId: number | null = null,
  explanation: string = '',
) {
  const id = await getNextTempId();
  const today = getToday();

  const allOptions = [correctAnswer, ...wrongOptions];
  for (let i = allOptions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
  }

  await dbPut('flashcards', {
    id,
    subject_id: subjectId,
    topic_id: topicId,
    front_text: question,
    front_image: imageBase64 || null,
    back_answer: correctAnswer,
    created_at: new Date().toISOString(),
    interval: 0,
    ease_factor: 2.5,
    repetitions: 0,
    due_date: today,
    card_type: 'multiple_choice',
    options: JSON.stringify(allOptions),
    explanation: explanation.trim() || null,
  });
  await queueSync({
    action: 'createMultipleChoiceFlashcard',
    args: [subjectId, question, correctAnswer, wrongOptions, imageBase64, topicId, explanation],
    tempId: id,
    createdAt: Date.now(),
  });
}

export async function editFlashcard(id: number, frontText: string, backAnswer: string, topicId: number | null) {
  const card = await dbGet<Flashcard>('flashcards', id);
  if (card) {
    await dbPut('flashcards', { ...card, front_text: frontText, back_answer: backAnswer, topic_id: topicId });
  }
  await queueSync({ action: 'editFlashcard', args: [id, frontText, backAnswer, topicId], createdAt: Date.now() });
}

export async function deleteFlashcard(id: number) {
  await dbDelete('flashcards', id);
  await queueSync({ action: 'deleteFlashcard', args: [id], createdAt: Date.now() });
}

export async function answerCard(
  cardId: number,
  quality: 0 | 1 | 2 | 3,
  prevInterval: number,
  prevEaseFactor: number,
  prevRepetitions: number,
) {
  const today = getToday();
  const { interval, easeFactor, repetitions, dueDate, requeue } = sm2(quality, prevInterval, prevEaseFactor, prevRepetitions);

  const card = await dbGet<Flashcard>('flashcards', cardId);
  if (card) {
    await dbPut('flashcards', {
      ...card,
      interval,
      ease_factor: easeFactor,
      repetitions,
      due_date: dueDate,
    });
  }

  if (requeue) {
    const queue = await dbGetAll<StudyQueueItem>('study_queue');
    const todayQueue = queue.filter(q => q.session_date === today);
    const maxOrder = todayQueue.reduce((m, q) => Math.max(m, q.order_index), 0);
    // Remove existing entry for this card if any
    const existing = queue.find(q => q.flashcard_id === cardId);
    if (existing) await dbDelete('study_queue', existing.id);
    const sqId = await getNextTempId();
    await dbPut('study_queue', {
      id: sqId,
      flashcard_id: cardId,
      session_date: today,
      order_index: maxOrder + 1,
    });
  } else {
    const queue = await dbGetAll<StudyQueueItem>('study_queue');
    const existing = queue.find(q => q.flashcard_id === cardId && q.session_date === today);
    if (existing) await dbDelete('study_queue', existing.id);
  }

  await queueSync({
    action: 'answerCard',
    args: [cardId, quality, prevInterval, prevEaseFactor, prevRepetitions],
    createdAt: Date.now(),
  });
}

export async function finishSession(subjectId: number, secondsSpent: number, cardsReviewed: number, cardsCorrect: number) {
  const today = getToday();

  // Update total time
  let stats = await dbGet<UserStats>('user_stats', 1);
  if (!stats) {
    stats = { id: 1, total_study_seconds: 0, current_streak: 0, best_streak: 0, last_study_date: null };
  }

  stats.total_study_seconds += secondsSpent;

  // Calculate streak
  const lastDate = stats.last_study_date;
  let streak = stats.current_streak;
  let bestStreak = stats.best_streak;

  if (lastDate === today) {
    // Already studied today
  } else {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    if (lastDate === yesterdayStr) {
      streak += 1;
    } else {
      streak = 1;
    }
    if (streak > bestStreak) bestStreak = streak;
  }

  stats.current_streak = streak;
  stats.best_streak = bestStreak;
  stats.last_study_date = today;
  await dbPut('user_stats', stats);

  // Update daily_reviews
  const reviews = await dbGetAll<DailyReview>('daily_reviews');
  const existing = reviews.find(r => r.review_date === today);
  if (existing) {
    existing.cards_reviewed += cardsReviewed;
    existing.cards_correct += cardsCorrect;
    existing.study_seconds += secondsSpent;
    await dbPut('daily_reviews', existing);
  } else {
    const id = await getNextTempId();
    await dbPut('daily_reviews', {
      id,
      review_date: today,
      cards_reviewed: cardsReviewed,
      cards_correct: cardsCorrect,
      study_seconds: secondsSpent,
    });
  }

  await queueSync({
    action: 'finishSession',
    args: [subjectId, secondsSpent, cardsReviewed, cardsCorrect],
    createdAt: Date.now(),
  });
}

export async function savePushSubscription(endpoint: string, p256dh: string, auth: string) {
  await queueSync({ action: 'savePushSubscription', args: [endpoint, p256dh, auth], createdAt: Date.now() });
}

export async function removePushSubscription(endpoint: string) {
  await queueSync({ action: 'removePushSubscription', args: [endpoint], createdAt: Date.now() });
}
