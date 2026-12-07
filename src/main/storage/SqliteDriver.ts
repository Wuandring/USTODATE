import { createRequire } from 'node:module';

export interface SqliteStatement {
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

const nodeRequire = createRequire(import.meta.url);

export function openSqliteDatabase(dbPath: string): SqliteDatabase {
  // Node 22.14+ / Node 24+ and Electron 35+ include built-in node:sqlite
  const sqliteModule = nodeRequire('node:sqlite') as {
    DatabaseSync: new (path: string) => SqliteDatabase;
  };
  return new sqliteModule.DatabaseSync(dbPath);
}
