import { NextResponse } from 'next/server';
import client, { initDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await initDB();

    // Fetch all data in parallel
    const [
      foldersResult,
      subjectsResult,
      topicsResult,
      flashcardsResult,
      userStatsResult,
      dailyReviewsResult,
    ] = await Promise.all([
      client.execute('SELECT * FROM folders ORDER BY id'),
      client.execute('SELECT * FROM subjects ORDER BY id'),
      client.execute('SELECT * FROM topics ORDER BY id'),
      client.execute('SELECT * FROM flashcards ORDER BY id'),
      client.execute('SELECT * FROM user_stats WHERE id = 1'),
      client.execute('SELECT * FROM daily_reviews ORDER BY review_date'),
    ]);

    const backup = {
      metadata: {
        version: 1,
        app: 'duocards',
        exported_at: new Date().toISOString(),
        counts: {
          folders: foldersResult.rows.length,
          subjects: subjectsResult.rows.length,
          topics: topicsResult.rows.length,
          flashcards: flashcardsResult.rows.length,
          daily_reviews: dailyReviewsResult.rows.length,
        },
      },
      folders: foldersResult.rows,
      subjects: subjectsResult.rows,
      topics: topicsResult.rows,
      flashcards: flashcardsResult.rows,
      user_stats: userStatsResult.rows[0] || null,
      daily_reviews: dailyReviewsResult.rows,
    };

    const json = JSON.stringify(backup, null, 2);
    const today = new Date().toISOString().split('T')[0];

    return new NextResponse(json, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="duocards-backup-${today}.duocards"`,
      },
    });
  } catch (error) {
    console.error('Export error:', error);
    return NextResponse.json(
      { error: 'Falha ao exportar dados' },
      { status: 500 }
    );
  }
}
