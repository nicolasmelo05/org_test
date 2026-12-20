import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb } from '../src/db';
import { EventHub } from '../src/events';
import { seedDemo } from '../src/seed';
import { listCases } from '../src/services/catalog';
import { listPlans } from '../src/services/plans';
import { liveBoard } from '../src/services/runs';

test('os dados de exemplo montam um Smoke só com TCs highest e uma execução ao vivo', () => {
  const db = openDb();
  seedDemo(db, new EventHub());

  const smoke = listPlans(db).find((p) => p.name === 'Smoke');
  const highest = listCases(db, { priority: ['highest'] });
  assert.equal(smoke?.caseCount, highest.length);

  const board = liveBoard(db);
  assert.equal(board.runs.length, 1);
  assert.ok((board.runs[0]?.inProgress.length ?? 0) > 0);

  // Rodar o seed de novo não duplica nada.
  const before = listCases(db).length;
  seedDemo(db, new EventHub());
  assert.equal(listCases(db).length, before);
});
