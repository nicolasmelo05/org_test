import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openDb } from '../src/db';
import { EventHub } from '../src/events';
import { getItemHistory, getRun, updateItem } from '../src/services/runs';
import { listCases } from '../src/services/catalog';

test('banco criado na versão anterior (plataforma no TC, modo na execução) abre sem perder dados', () => {
  const dir = mkdtempSync(join(tmpdir(), 'test-hub-'));
  const path = join(dir, 'old.db');
  try {
    // Recria o formato antigo: as duas colunas que deixaram de existir.
    openDb(path).close();
    const old = new DatabaseSync(path);
    old.exec(`
      ALTER TABLE test_cases ADD COLUMN platform TEXT NOT NULL DEFAULT 'both';
      ALTER TABLE runs ADD COLUMN mode TEXT NOT NULL DEFAULT 'single' CHECK (mode IN ('separate', 'single'));
      DROP TABLE run_items;
      CREATE TABLE run_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        case_id INTEGER REFERENCES test_cases(id) ON DELETE SET NULL,
        platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'any')),
        snapshot TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'not_executed',
        assignee_id INTEGER, executed_by INTEGER, executed_at TEXT,
        notes TEXT NOT NULL DEFAULT '', bug_ref TEXT NOT NULL DEFAULT '',
        position INTEGER NOT NULL, updated_at TEXT NOT NULL
      );
      INSERT INTO users (name, role) VALUES ('Bruno', 'tester');
      INSERT INTO test_cases (title, platform, created_at, updated_at) VALUES ('Login', 'android', 'x', 'x');
      INSERT INTO runs (plan_name, name, mode, created_at) VALUES ('Smoke', 'smoke test', 'single', 'x');
      INSERT INTO run_items (run_id, case_id, platform, snapshot, status, executed_by, notes, position, updated_at)
        VALUES (1, 1, 'any', '{"code":"TC-0001","title":"Login"}', 'passed', 1, 'ok', 0, 'x'),
               (1, NULL, 'any', '{"code":"TC-0002","title":"Armar"}', 'not_executed', NULL, '', 1, 'x');
      INSERT INTO run_item_history (item_id, from_status, to_status, user_id, at)
        VALUES (1, 'not_executed', 'passed', 1, 'x');
    `);
    old.close();

    openDb(path).close();
    const db = openDb(path); // abrir de novo não repete a migração
    assert.equal(listCases(db)[0]?.title, 'Login');
    const run = getRun(db, 1);
    // O resultado único vira um por plataforma, com as mesmas anotações e histórico.
    assert.deepEqual(
      run.items.map((i) => [i.snapshot.code, i.platform, i.status, i.notes, i.executedBy?.name]),
      [
        ['TC-0001', 'android', 'passed', 'ok', 'Bruno'],
        ['TC-0001', 'ios', 'passed', 'ok', 'Bruno'],
        ['TC-0002', 'android', 'not_executed', '', undefined],
        ['TC-0002', 'ios', 'not_executed', '', undefined],
      ],
    );
    const [android, ios] = run.items;
    assert.ok(android && ios);
    assert.equal(getItemHistory(db, 1, ios.id).length, 1);

    // Agora uma plataforma pode falhar sem mexer na outra.
    const bruno = { id: 1, name: 'Bruno', role: 'tester' } as const;
    updateItem(db, 1, android.id, { status: 'failed' }, bruno, new EventHub());
    assert.deepEqual(
      getRun(db, 1)
        .items.slice(0, 2)
        .map((i) => i.status),
      ['failed', 'passed'],
    );
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
