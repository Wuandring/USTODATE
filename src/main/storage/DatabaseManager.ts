import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openSqliteDatabase, type SqliteDatabase } from './SqliteDriver';

export class DatabaseManager {
  readonly db: SqliteDatabase;

  constructor(private readonly dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = openSqliteDatabase(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS academic_items (
        id TEXT PRIMARY KEY,
        external_id TEXT NOT NULL,
        source TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        raw_content TEXT NOT NULL,
        summary TEXT NOT NULL,
        course_code TEXT,
        lecturer_name TEXT,
        sender_email TEXT,
        published_at TEXT NOT NULL,
        event_start_at TEXT,
        event_end_at TEXT,
        deadline_at TEXT,
        campus TEXT NOT NULL DEFAULT 'UNKNOWN',
        location_text TEXT,
        registration_url TEXT,
        source_url TEXT,
        attachment_names TEXT NOT NULL DEFAULT '[]',
        tags TEXT NOT NULL DEFAULT '[]',
        priority_score INTEGER NOT NULL DEFAULT 50,
        is_read INTEGER NOT NULL DEFAULT 0,
        is_pinned INTEGER NOT NULL DEFAULT 0,
        is_important INTEGER NOT NULL DEFAULT 1,
        summarized_by TEXT NOT NULL DEFAULT 'LOCAL_HEURISTIC',
        content_hash TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(source, external_id)
      );

      CREATE INDEX IF NOT EXISTS idx_items_published ON academic_items(published_at DESC);
      CREATE INDEX IF NOT EXISTS idx_items_event_start ON academic_items(event_start_at);
      CREATE INDEX IF NOT EXISTS idx_items_deadline ON academic_items(deadline_at);
      CREATE INDEX IF NOT EXISTS idx_items_category ON academic_items(category);
      CREATE INDEX IF NOT EXISTS idx_items_campus ON academic_items(campus);

      CREATE VIRTUAL TABLE IF NOT EXISTS academic_items_fts USING fts5(
        item_id UNINDEXED,
        search_text,
        tokenize = 'unicode61'
      );

      CREATE TABLE IF NOT EXISTS weekly_classes (
        id TEXT PRIMARY KEY,
        course_code TEXT NOT NULL,
        course_name TEXT NOT NULL,
        day_of_week INTEGER NOT NULL,
        start_period INTEGER NOT NULL,
        end_period INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        room TEXT NOT NULL,
        campus TEXT NOT NULL,
        lecturer TEXT,
        semester TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS exam_schedules (
        id TEXT PRIMARY KEY,
        course_code TEXT NOT NULL,
        course_name TEXT NOT NULL,
        exam_date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        duration_minutes INTEGER,
        room TEXT NOT NULL,
        campus TEXT NOT NULL,
        exam_type TEXT NOT NULL,
        notes TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS course_grades (
        id TEXT PRIMARY KEY,
        semester TEXT NOT NULL,
        course_code TEXT NOT NULL,
        course_name TEXT NOT NULL,
        credits REAL NOT NULL,
        score_10 REAL NOT NULL,
        score_4 REAL NOT NULL,
        letter_grade TEXT NOT NULL,
        excluded_from_gpa INTEGER NOT NULL DEFAULT 0,
        exclude_reason TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      UPDATE OR IGNORE academic_items SET source = 'FIT_WEB'
        WHERE source = 'HCMUS_WEB' AND external_id LIKE 'fitweb-%';

      CREATE INDEX IF NOT EXISTS idx_live_deadline
        ON academic_items(julianday(deadline_at))
        WHERE is_demo = 0 AND deadline_at IS NOT NULL;

      CREATE TABLE IF NOT EXISTS deadline_reminders (
        item_id TEXT PRIMARY KEY REFERENCES academic_items(id) ON DELETE CASCADE,
        deadline_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_logs (
        source TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        connected INTEGER NOT NULL DEFAULT 0,
        last_synced_at TEXT,
        last_error TEXT,
        items_synced_last_run INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS schedule_overrides (
        id TEXT PRIMARY KEY,
        course_code TEXT NOT NULL,
        course_name TEXT,
        target_date TEXT NOT NULL,
        override_type TEXT NOT NULL,
        new_room TEXT,
        new_campus TEXT,
        start_period INTEGER,
        end_period INTEGER,
        start_time TEXT,
        end_time TEXT,
        note TEXT NOT NULL,
        source_item_id TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_overrides_date ON schedule_overrides(target_date);
    `);
  }

  close(): void {
    this.db.close();
  }
}
