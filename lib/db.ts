import { createClient } from '@libsql/client';

const client = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});

export async function initDB() {
  // Core tables
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#1CB0F6',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#58CC02',
      folder_id INTEGER DEFAULT NULL REFERENCES folders(id) ON DELETE SET NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS flashcards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL,
      front_text TEXT,
      front_image TEXT,
      back_answer TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      interval INTEGER DEFAULT 0,
      ease_factor REAL DEFAULT 2.5,
      repetitions INTEGER DEFAULT 0,
      due_date DATE DEFAULT (DATE('now')),
      card_type TEXT DEFAULT 'basic',
      FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      flashcard_id INTEGER NOT NULL UNIQUE,
      session_date DATE NOT NULL,
      order_index INTEGER DEFAULT 0,
      FOREIGN KEY (flashcard_id) REFERENCES flashcards (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      total_study_seconds INTEGER DEFAULT 0,
      current_streak INTEGER DEFAULT 0,
      best_streak INTEGER DEFAULT 0,
      last_study_date DATE DEFAULT NULL
    );

    INSERT OR IGNORE INTO user_stats (id) VALUES (1);

    CREATE TABLE IF NOT EXISTS daily_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_date DATE NOT NULL UNIQUE,
      cards_reviewed INTEGER DEFAULT 0,
      cards_correct INTEGER DEFAULT 0,
      study_seconds INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE CASCADE
    );
  `);

  // Safe migrations — only add columns that may not exist yet
  const migrations = [
    `ALTER TABLE flashcards ADD COLUMN interval INTEGER DEFAULT 0`,
    `ALTER TABLE flashcards ADD COLUMN ease_factor REAL DEFAULT 2.5`,
    `ALTER TABLE flashcards ADD COLUMN repetitions INTEGER DEFAULT 0`,
    `ALTER TABLE flashcards ADD COLUMN due_date DATE DEFAULT (DATE('now'))`,
    `ALTER TABLE flashcards ADD COLUMN card_type TEXT DEFAULT 'basic'`,
    `ALTER TABLE flashcards ADD COLUMN topic_id INTEGER DEFAULT NULL REFERENCES topics(id) ON DELETE SET NULL`,
    `ALTER TABLE flashcards ADD COLUMN options TEXT DEFAULT NULL`,
    `ALTER TABLE flashcards ADD COLUMN explanation TEXT DEFAULT NULL`,
    `ALTER TABLE flashcards ADD COLUMN card_state TEXT DEFAULT 'new'`,
    `ALTER TABLE flashcards ADD COLUMN learning_step INTEGER DEFAULT 0`,
    `ALTER TABLE flashcards ADD COLUMN lapses INTEGER DEFAULT 0`,
    `ALTER TABLE flashcards ADD COLUMN due_timestamp INTEGER DEFAULT 0`,
    `ALTER TABLE user_stats ADD COLUMN current_streak INTEGER DEFAULT 0`,
    `ALTER TABLE user_stats ADD COLUMN best_streak INTEGER DEFAULT 0`,
    `ALTER TABLE user_stats ADD COLUMN last_study_date DATE DEFAULT NULL`,
    `ALTER TABLE subjects ADD COLUMN folder_id INTEGER DEFAULT NULL REFERENCES folders(id) ON DELETE SET NULL`,
  ];
  for (const sql of migrations) {
    try { await client.execute(sql); } catch { /* already exists */ }
  }

  // Migrate existing data: cards with repetitions > 0 are already in review state
  try {
    await client.execute(`UPDATE flashcards SET card_state = 'review' WHERE repetitions > 0 AND (card_state IS NULL OR card_state = 'new')`);
  } catch { /* ignore */ }
}

export default client;
