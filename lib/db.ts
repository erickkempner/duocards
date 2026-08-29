import { createClient } from '@libsql/client';

const client = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});

export async function initDB() {
  // Create tables
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#58CC02',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS flashcards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL,
      front_text TEXT,
      front_image TEXT,
      back_answer TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      -- SM-2 SRS fields
      interval INTEGER DEFAULT 0,
      ease_factor REAL DEFAULT 2.5,
      repetitions INTEGER DEFAULT 0,
      due_date DATE DEFAULT (DATE('now')),
      card_type TEXT DEFAULT 'basic',
      FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE CASCADE
    );

    -- same-day re-queue for cards answered "Again" in current session
    CREATE TABLE IF NOT EXISTS study_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      flashcard_id INTEGER NOT NULL UNIQUE,
      session_date DATE NOT NULL,
      order_index INTEGER DEFAULT 0,
      FOREIGN KEY (flashcard_id) REFERENCES flashcards (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      total_study_seconds INTEGER DEFAULT 0
    );

    INSERT OR IGNORE INTO user_stats (id, total_study_seconds) VALUES (1, 0);
  `);

  // Migrations: add SRS columns if they don't exist (for existing DBs)
  const migrations = [
    `ALTER TABLE flashcards ADD COLUMN interval INTEGER DEFAULT 0`,
    `ALTER TABLE flashcards ADD COLUMN ease_factor REAL DEFAULT 2.5`,
    `ALTER TABLE flashcards ADD COLUMN repetitions INTEGER DEFAULT 0`,
    `ALTER TABLE flashcards ADD COLUMN due_date DATE DEFAULT (DATE('now'))`,
    `ALTER TABLE flashcards ADD COLUMN card_type TEXT DEFAULT 'basic'`,
  ];
  for (const sql of migrations) {
    try { await client.execute(sql); } catch { /* column already exists, ignore */ }
  }

  // Force recreate study_queue to apply SM-2 schema (it's temporary data anyway)
  try {
    await client.execute(`DROP TABLE IF EXISTS study_queue`);
    await client.execute(`
      CREATE TABLE study_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        flashcard_id INTEGER NOT NULL UNIQUE,
        session_date DATE NOT NULL,
        order_index INTEGER DEFAULT 0,
        FOREIGN KEY (flashcard_id) REFERENCES flashcards (id) ON DELETE CASCADE
      )
    `);
  } catch (err) {
    console.error('Error recreating study_queue:', err);
  }
}

export default client;
