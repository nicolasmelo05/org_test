import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;
export type Param = null | number | bigint | string;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'tester', 'viewer'))
);

CREATE TABLE IF NOT EXISTS folders (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
  name      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE IF NOT EXISTS test_cases (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id     INTEGER REFERENCES folders(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  scenario      TEXT NOT NULL DEFAULT '',
  preconditions TEXT NOT NULL DEFAULT '',
  steps         TEXT NOT NULL DEFAULT '',
  expected      TEXT NOT NULL DEFAULT '',
  priority      TEXT NOT NULL DEFAULT 'medium',
  status        TEXT NOT NULL DEFAULT 'approved',
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS case_tags (
  case_id INTEGER NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (case_id, tag_id)
);

CREATE TABLE IF NOT EXISTS plans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plan_cases (
  plan_id  INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  case_id  INTEGER NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (plan_id, case_id)
);

-- O histórico de execuções sobrevive à exclusão de planos e TCs.
CREATE TABLE IF NOT EXISTS runs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id       INTEGER REFERENCES plans(id) ON DELETE SET NULL,
  plan_name     TEXT NOT NULL,
  name          TEXT NOT NULL,
  build_version TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL,
  closed_at     TEXT
);

CREATE TABLE IF NOT EXISTS run_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id      INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  case_id     INTEGER REFERENCES test_cases(id) ON DELETE SET NULL,
  platform    TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  snapshot    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'not_executed',
  assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  executed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  executed_at TEXT,
  notes       TEXT NOT NULL DEFAULT '',
  bug_ref     TEXT NOT NULL DEFAULT '',
  position    INTEGER NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_run_items_run ON run_items(run_id);
CREATE INDEX IF NOT EXISTS idx_run_items_case ON run_items(case_id);

CREATE TABLE IF NOT EXISTS run_item_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id     INTEGER NOT NULL REFERENCES run_items(id) ON DELETE CASCADE,
  from_status TEXT NOT NULL,
  to_status   TEXT NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  at          TEXT NOT NULL
);
`;

/**
 * Atualiza bancos de versões anteriores:
 *  - a plataforma deixou de ser do TC e passou para a execução;
 *  - o antigo resultado único ('any'), que valia para as duas plataformas, vira um resultado para
 *    Android e outro para iOS, com as mesmas anotações e histórico.
 */
function migrate(db: Db): void {
  const hasColumn = (table: string, column: string) =>
    get(db, 'SELECT 1 FROM pragma_table_info(?) WHERE name = ?', table, column) !== undefined;
  if (hasColumn('test_cases', 'platform')) db.exec('ALTER TABLE test_cases DROP COLUMN platform');
  if (hasColumn('runs', 'mode')) db.exec('ALTER TABLE runs DROP COLUMN mode');

  const single = all<{ id: number }>(db, "SELECT id FROM run_items WHERE platform = 'any'");
  if (single.length === 0) return;
  transaction(db, () => {
    for (const { id } of single) {
      exec(db, "UPDATE run_items SET platform = 'android' WHERE id = ?", id);
      const { lastInsertRowid } = exec(
        db,
        `INSERT INTO run_items (run_id, case_id, platform, snapshot, status, assignee_id,
                                executed_by, executed_at, notes, bug_ref, position, updated_at)
         SELECT run_id, case_id, 'ios', snapshot, status, assignee_id,
                executed_by, executed_at, notes, bug_ref, position, updated_at
           FROM run_items WHERE id = ?`,
        id,
      );
      exec(
        db,
        `INSERT INTO run_item_history (item_id, from_status, to_status, user_id, at)
         SELECT ?, from_status, to_status, user_id, at
           FROM run_item_history WHERE item_id = ? ORDER BY id`,
        Number(lastInsertRowid),
        id,
      );
    }
  });
}

/** Abre (e migra) o banco. Use ':memory:' nos testes. */
export function openDb(path = ':memory:'): Db {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

export const all = <T>(db: Db, sql: string, ...params: Param[]): T[] =>
  db.prepare(sql).all(...params) as T[];

export const get = <T>(db: Db, sql: string, ...params: Param[]): T | undefined =>
  db.prepare(sql).get(...params) as T | undefined;

export const exec = (db: Db, sql: string, ...params: Param[]) => db.prepare(sql).run(...params);

/** Executa `fn` dentro de uma transação; desfaz tudo se lançar erro. */
export function transaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const now = (): string => new Date().toISOString();
