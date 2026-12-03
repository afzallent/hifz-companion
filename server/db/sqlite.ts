import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { hashPassword } from '../utils/password'

let dbInstance: Database.Database | null = null

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance

  const config = useRuntimeConfig()
  const dbPath = config.dbPath
    ? resolve(String(config.dbPath))
    : resolve(process.cwd(), 'data', 'hifz.sqlite')

  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      default_locale TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      username TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      track TEXT NOT NULL DEFAULT 'nazira' CHECK (track IN ('nazira', 'hifz')),
      ustad_approved_nazira INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      mode TEXT NOT NULL CHECK (mode IN ('nazira', 'sabaq', 'daura')),
      surah INTEGER NOT NULL,
      from_ayah INTEGER NOT NULL,
      to_ayah INTEGER NOT NULL,
      repeats INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'in_progress', 'completed')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS progress_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      assignment_id INTEGER REFERENCES assignments(id) ON DELETE SET NULL,
      mode TEXT NOT NULL CHECK (mode IN ('nazira', 'sabaq', 'daura')),
      surah INTEGER NOT NULL,
      from_ayah INTEGER NOT NULL,
      to_ayah INTEGER NOT NULL,
      recited_count INTEGER NOT NULL DEFAULT 0,
      mistakes_count INTEGER NOT NULL DEFAULT 0,
      hints_used INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      passed INTEGER NOT NULL DEFAULT 0,
      summary_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  // Safe migration for existing local DBs
  try {
    db.exec("ALTER TABLE teachers ADD COLUMN default_locale TEXT NOT NULL DEFAULT 'en'")
  } catch {
    // Column already exists
  }

  // Ensure a default admin (teacher/ustad) account exists for immediate login
  const adminUser = (process.env.HIFZ_ADMIN_USER || 'admin').trim().toLowerCase()
  const adminPass = process.env.HIFZ_ADMIN_PASSWORD || 'admin1234'
  const existingAdmin = db.prepare('SELECT id FROM teachers WHERE username = ?').get(adminUser)
  if (!existingAdmin) {
    db.prepare(
      'INSERT INTO teachers (username, name, password_hash, default_locale) VALUES (?, ?, ?, ?)'
    ).run(adminUser, 'Admin (Ustad)', hashPassword(adminPass), 'en')
  }

  dbInstance = db
  return db
}
