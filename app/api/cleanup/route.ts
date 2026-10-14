import client, { initDB } from '@/lib/db';
import { NextResponse } from 'next/server';

// Server cleanup: ensure folders are removed and subjects deduplicated
export async function POST() {
  await initDB();

  // Clear any leftover folders
  await client.execute('DELETE FROM folders');
  await client.execute('UPDATE subjects SET folder_id = NULL WHERE folder_id IS NOT NULL');

  // --- Deduplicate subjects by name ---
  // For each group of subjects with the same name, keep highest ID
  const duplicateSubjects = await client.execute(`
    SELECT id, name FROM subjects 
    WHERE id NOT IN (
      SELECT MAX(id) FROM subjects GROUP BY LOWER(TRIM(name))
    )
  `);

  for (const dup of duplicateSubjects.rows) {
    const dupId = Number(dup.id);
    const name = String(dup.name);

    // Find the keeper
    const keeperQuery = await client.execute({
      sql: `SELECT MAX(id) as keeper_id FROM subjects WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))`,
      args: [name],
    });
    const keeperId = Number(keeperQuery.rows[0].keeper_id);

    // Reassign flashcards and topics from duplicate to keeper
    await client.execute({
      sql: `UPDATE flashcards SET subject_id = ? WHERE subject_id = ?`,
      args: [keeperId, dupId],
    });
    await client.execute({
      sql: `UPDATE topics SET subject_id = ? WHERE subject_id = ?`,
      args: [keeperId, dupId],
    });

    // Delete the duplicate subject
    await client.execute({
      sql: `DELETE FROM subjects WHERE id = ?`,
      args: [dupId],
    });
  }

  return NextResponse.json({
    success: true,
    cleaned: {
      duplicate_subjects: duplicateSubjects.rows.length,
    },
  });
}
