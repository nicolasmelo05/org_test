import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDb } from '../src/db';
import { getRun } from '../src/services/runs';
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
      INSERT INTO test_cases (title, platform, created_at, updated_at) VALUES ('Login', 'android', 'x', 'x');
      INSERT INTO runs (plan_name, name, mode, created_at) VALUES ('Smoke', 'smoke test', 'single', 'x');
      INSERT INTO run_items (run_id, case_id, platform, snapshot, status, position, updated_at)
        VALUES (1, 1, 'any', '{"code":"TC-0001","title":"Login"}', 'passed', 0, 'x');
    `);
    old.close();

    openDb(path).close();
    const db = openDb(path); // abrir de novo não repete a migração
    assert.equal(listCases(db)[0]?.title, 'Login');
    const run = getRun(db, 1);
    assert.deepEqual(run.platforms, [{ platform: 'any', total: 1, done: 1 }]);
    assert.equal(run.items[0]?.status, 'passed');
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
