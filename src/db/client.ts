import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

let _db: BetterSQLite3Database<typeof schema> | null = null;
let _sqlite: Database.Database | null = null;

/**
 * Resolves SQLite file path from DB_PATH and ensures parent directory exists.
 */
function resolveDbPath(): string {
  const raw = process.env.DB_PATH ?? "./data/gmb.db";
  const abs = path.isAbsolute(raw) ? raw : path.join(process.cwd(), raw);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  return abs;
}

/**
 * Returns a singleton Drizzle database (SQLite).
 */
export function getDb(): BetterSQLite3Database<typeof schema> {
  if (_db !== null) return _db;
  const file = resolveDbPath();
  _sqlite = new Database(file);
  _sqlite.pragma("journal_mode = WAL");
  _db = drizzle(_sqlite, { schema });
  return _db;
}

/**
 * Closes the underlying SQLite connection (for tests / shutdown).
 */
export function closeDb(): void {
  try {
    _sqlite?.close();
  } finally {
    _sqlite = null;
    _db = null;
  }
}

/**
 * Creates SQLite tables when no Drizzle migration journal is present (first run).
 */
export function ensureTables(): void {
  getDb();
  if (_sqlite === null) return;
  _sqlite.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY NOT NULL,
      url TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '[]',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      rating TEXT NOT NULL DEFAULT '0',
      total_reviews TEXT NOT NULL DEFAULT '0',
      scraped_at TEXT NOT NULL,
      raw_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'done'
    );
    CREATE INDEX IF NOT EXISTS profiles_url_idx ON profiles(url);

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL DEFAULT '',
      rating TEXT NOT NULL DEFAULT '0',
      text TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL DEFAULT '',
      owner_reply TEXT,
      photos TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS reviews_profile_idx ON reviews(profile_id);

    CREATE TABLE IF NOT EXISTS photos (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      local_path TEXT,
      uploaded_at TEXT
    );
    CREATE INDEX IF NOT EXISTS photos_profile_idx ON photos(profile_id);

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      price TEXT,
      category TEXT
    );
    CREATE INDEX IF NOT EXISTS services_profile_idx ON services(profile_id);

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      price TEXT,
      image_url TEXT
    );
    CREATE INDEX IF NOT EXISTS products_profile_idx ON products(profile_id);

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      start_date TEXT NOT NULL DEFAULT '',
      end_date TEXT,
      description TEXT,
      image_url TEXT
    );
    CREATE INDEX IF NOT EXISTS events_profile_idx ON events(profile_id);

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'update',
      text TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      published_at TEXT NOT NULL DEFAULT '',
      cta_url TEXT
    );
    CREATE INDEX IF NOT EXISTS posts_profile_idx ON posts(profile_id);

    CREATE TABLE IF NOT EXISTS qa (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      question_author TEXT NOT NULL DEFAULT '',
      question_date TEXT NOT NULL DEFAULT '',
      answers TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS qa_profile_idx ON qa(profile_id);

    CREATE TABLE IF NOT EXISTS attributes (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS attributes_profile_idx ON attributes(profile_id);

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY NOT NULL,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      price TEXT,
      schedule TEXT,
      image_url TEXT
    );
    CREATE INDEX IF NOT EXISTS courses_profile_idx ON courses(profile_id);
  `);
}

export { schema };
