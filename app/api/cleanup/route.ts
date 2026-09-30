import client, { initDB } from '@/lib/db';
import { NextResponse } from 'next/server';

// One-time cleanup: remove duplicate folders and subjects
export async function POST() {
  await initDB();

  // --- Deduplicate folders ---
  // For each group of folders with the same name, keep the one with the highest ID
  const duplicateFolders = await client.execute(`
    SELECT id, name FROM folders 
    WHERE id NOT IN (
      SELECT MAX(id) FROM folders GROUP BY LOWER(TRIM(name))
    )
  `);

  for (const dup of duplicateFolders.rows) {
    const dupId = Number(dup.id);
    const name = String(dup.name);

    // Find the keeper (max ID for this name)
    const keeper = await client.execute({
      sql: `SELECT MAX(id) as keeper_id FROM folders WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))`,
      args: [name],
    });
    const keeperId = Number(keeper.rows[0].keeper_id);

    // Reassign subjects from duplicate folder to keeper
    await client.execute({
      sql: `UPDATE subjects SET folder_id = ? WHERE folder_id = ?`,
      args: [keeperId, dupId],
    });

    // Delete the duplicate folder
    await client.execute({
      sql: `DELETE FROM folders WHERE id = ?`,
      args: [dupId],
    });
  }

  // --- Deduplicate subjects ---
  // For each group of subjects with the same name AND folder_id, keep highest ID
  const duplicateSubjects = await client.execute(`
    SELECT id, name, folder_id FROM subjects 
    WHERE id NOT IN (
      SELECT MAX(id) FROM subjects GROUP BY LOWER(TRIM(name)), COALESCE(folder_id, -999)
    )
  `);

  for (const dup of duplicateSubjects.rows) {
    const dupId = Number(dup.id);
    const name = String(dup.name);
    const folderId = dup.folder_id;

    // Find the keeper
    let keeperQuery;
    if (folderId !== null) {
      keeperQuery = await client.execute({
        sql: `SELECT MAX(id) as keeper_id FROM subjects WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND folder_id = ?`,
        args: [name, folderId],
      });
    } else {
      keeperQuery = await client.execute({
        sql: `SELECT MAX(id) as keeper_id FROM subjects WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND folder_id IS NULL`,
        args: [name],
      });
    }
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
      duplicate_folders: duplicateFolders.rows.length,
      duplicate_subjects: duplicateSubjects.rows.length,
    },
  });
}
