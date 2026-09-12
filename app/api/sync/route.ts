import client, { initDB } from '@/lib/db';
import { NextResponse } from 'next/server';

// Returns ALL data for full client-side sync
export async function GET() {
  await initDB();

  const [folders, subjects, flashcards, topics, userStats, dailyReviews, studyQueue] =
    await Promise.all([
      client.execute('SELECT * FROM folders'),
      client.execute('SELECT * FROM subjects'),
      client.execute('SELECT * FROM flashcards'),
      client.execute('SELECT * FROM topics'),
      client.execute('SELECT * FROM user_stats WHERE id = 1'),
      client.execute('SELECT * FROM daily_reviews'),
      client.execute('SELECT * FROM study_queue'),
    ]);

  return NextResponse.json({
    folders: folders.rows,
    subjects: subjects.rows,
    flashcards: flashcards.rows,
    topics: topics.rows,
    user_stats: userStats.rows[0] ?? null,
    daily_reviews: dailyReviews.rows,
    study_queue: studyQueue.rows,
    synced_at: Date.now(),
  });
}
