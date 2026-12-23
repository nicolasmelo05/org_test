import {
  CASE_HISTORY_VERSIONS,
  PLATFORMS,
  RESULT_STATUSES,
  formatCaseCode,
  isDone,
  type ActivityEntry,
  type CaseSnapshot,
  type CaseVersionHistory,
  type HistoryEntry,
  type ItemPatch,
  type ItemPlatform,
  type LiveBoard,
  type PlatformProgress,
  type ResultStatus,
  type Run,
  type RunInput,
  type RunItem,
  type RunProgress,
  type RunSummary,
  type StatusCounts,
  type User,
} from '@test-hub/shared';
import { all, exec, get, now, transaction, type Db } from '../db';
import type { EventHub } from '../events';
import { HttpError, notFound } from '../http';

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

interface RunRow {
  id: number;
  plan_id: number | null;
  plan_name: string;
  name: string;
  build_version: string;
  status: 'open' | 'closed';
  created_at: string;
  closed_at: string | null;
  creator_id: number | null;
  creator_name: string | null;
}

const RUN_SELECT = `SELECT r.*, u.id AS creator_id, u.name AS creator_name
  FROM runs r LEFT JOIN users u ON u.id = r.created_by`;

const emptyCounts = (): StatusCounts =>
  Object.fromEntries(RESULT_STATUSES.map((s) => [s, 0])) as StatusCounts;

function progressFor(db: Db, runId: number): RunProgress {
  const counts = emptyCounts();
  const rows = all<{ status: ResultStatus; n: number }>(
    db,
    'SELECT status, COUNT(*) AS n FROM run_items WHERE run_id = ? GROUP BY status',
    runId,
  );
  for (const row of rows) counts[row.status] = row.n;
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const done = RESULT_STATUSES.filter(isDone).reduce((sum, s) => sum + counts[s], 0);
  return {
    total,
    done,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    counts,
    canClose: total > 0 && done === total,
  };
}

const PLATFORM_ORDER: ItemPlatform[] = [...PLATFORMS, 'any'];

function platformsFor(db: Db, runId: number): PlatformProgress[] {
  const rows = all<{ platform: ItemPlatform; status: ResultStatus; n: number }>(
    db,
    'SELECT platform, status, COUNT(*) AS n FROM run_items WHERE run_id = ? GROUP BY platform, status',
    runId,
  );
  const sum = (list: typeof rows) => list.reduce((total, row) => total + row.n, 0);
  return PLATFORM_ORDER.flatMap((platform) => {
    const own = rows.filter((row) => row.platform === platform);
    if (own.length === 0) return [];
    return [{ platform, total: sum(own), done: sum(own.filter((row) => isDone(row.status))) }];
  });
}

const toSummary = (db: Db, row: RunRow): RunSummary => ({
  id: row.id,
  planId: row.plan_id,
  planName: row.plan_name,
  name: row.name,
  buildVersion: row.build_version,
  platforms: platformsFor(db, row.id),
  status: row.status,
  createdBy:
    row.creator_id && row.creator_name ? { id: row.creator_id, name: row.creator_name } : null,
  createdAt: row.created_at,
  closedAt: row.closed_at,
  progress: progressFor(db, row.id),
});

interface ItemRow {
  id: number;
  run_id: number;
  case_id: number | null;
  platform: ItemPlatform;
  snapshot: string;
  status: ResultStatus;
  executed_at: string | null;
  notes: string;
  bug_ref: string;
  updated_at: string;
  assignee_id: number | null;
  assignee_name: string | null;
  executor_id: number | null;
  executor_name: string | null;
}

const ITEM_SELECT = `SELECT i.*, a.id AS assignee_id, a.name AS assignee_name,
    e.id AS executor_id, e.name AS executor_name
  FROM run_items i
  LEFT JOIN users a ON a.id = i.assignee_id
  LEFT JOIN users e ON e.id = i.executed_by`;

const toItem = (row: ItemRow): RunItem => ({
  id: row.id,
  runId: row.run_id,
  caseId: row.case_id,
  platform: row.platform,
  snapshot: JSON.parse(row.snapshot) as CaseSnapshot,
  status: row.status,
  assignee:
    row.assignee_id && row.assignee_name ? { id: row.assignee_id, name: row.assignee_name } : null,
  executedBy:
    row.executor_id && row.executor_name ? { id: row.executor_id, name: row.executor_name } : null,
  executedAt: row.executed_at,
  notes: row.notes,
  bugRef: row.bug_ref,
  updatedAt: row.updated_at,
});

export function listRuns(db: Db): RunSummary[] {
  return all<RunRow>(db, `${RUN_SELECT} ORDER BY r.id DESC`).map((row) => toSummary(db, row));
}

export function getRun(db: Db, id: number): Run {
  const row = get<RunRow>(db, `${RUN_SELECT} WHERE r.id = ?`, id);
  if (!row) throw notFound('Execução');
  const items = all<ItemRow>(db, `${ITEM_SELECT} WHERE i.run_id = ? ORDER BY i.position, i.id`, id);
  return { ...toSummary(db, row), items: items.map(toItem) };
}

export function getItemHistory(db: Db, runId: number, itemId: number): HistoryEntry[] {
  if (!get(db, 'SELECT id FROM run_items WHERE id = ? AND run_id = ?', itemId, runId)) {
    throw notFound('Item');
  }
  return all<{
    id: number;
    item_id: number;
    from_status: ResultStatus;
    to_status: ResultStatus;
    at: string;
    user_id: number;
    user_name: string;
  }>(
    db,
    `SELECT h.id, h.item_id, h.from_status, h.to_status, h.at, u.id AS user_id, u.name AS user_name
       FROM run_item_history h JOIN users u ON u.id = h.user_id
      WHERE h.item_id = ? ORDER BY h.id DESC`,
    itemId,
  ).map((h) => ({
    id: h.id,
    itemId: h.item_id,
    fromStatus: h.from_status,
    toStatus: h.to_status,
    at: h.at,
    user: { id: h.user_id, name: h.user_name },
  }));
}

/**
 * Últimas versões em que o TC teve resultado, da mais nova para a mais antiga.
 * Execuções com a mesma versão são agrupadas e vale o resultado mais recente de cada plataforma.
 * Sem versão informada, cada execução conta como uma versão própria.
 * Itens ainda não cumpridos (não executado, em andamento, pulado) ficam de fora.
 */
export function getCaseHistory(db: Db, caseId: number): CaseVersionHistory[] {
  if (!get(db, 'SELECT id FROM test_cases WHERE id = ?', caseId)) throw notFound('TC');
  const rows = all<ItemRow & { run_name: string; build_version: string }>(
    db,
    `SELECT i.*, NULL AS assignee_name, e.id AS executor_id, e.name AS executor_name,
            r.name AS run_name, r.build_version
       FROM run_items i
       JOIN runs r ON r.id = i.run_id
       LEFT JOIN users e ON e.id = i.executed_by
      WHERE i.case_id = ? ORDER BY i.run_id DESC, i.position`,
    caseId,
  ).filter((row) => isDone(row.status));

  const versions = new Map<string, { version: string; byPlatform: Map<ItemPlatform, ItemRow> }>();
  const runNames = new Map<number, string>();
  for (const row of rows) {
    runNames.set(row.run_id, row.run_name);
    const build = row.build_version.trim();
    const key = build ? `build:${build.toLowerCase()}` : `run:${row.run_id}`;
    let entry = versions.get(key);
    if (!entry) {
      if (versions.size === CASE_HISTORY_VERSIONS) continue;
      entry = { version: build || row.run_name, byPlatform: new Map() };
      versions.set(key, entry);
    }
    const current = entry.byPlatform.get(row.platform);
    if (!current || (row.executed_at ?? '') > (current.executed_at ?? '')) {
      entry.byPlatform.set(row.platform, row);
    }
  }

  return [...versions.values()].map(({ version, byPlatform }) => ({
    version,
    results: PLATFORM_ORDER.flatMap((platform) => {
      const row = byPlatform.get(platform);
      if (!row) return [];
      const { runId, status, executedBy, executedAt, notes, bugRef } = toItem(row);
      const runName = runNames.get(runId) ?? '';
      return [{ runId, runName, platform, status, executedBy, executedAt, notes, bugRef }];
    }),
  }));
}

/** Dados do painel ao vivo: execuções abertas, quem está testando o quê e atividade recente. */
export function liveBoard(db: Db): LiveBoard {
  const runs = all<RunRow>(db, `${RUN_SELECT} WHERE r.status = 'open' ORDER BY r.id DESC`).map(
    (row) => {
      const inProgress = all<ItemRow>(
        db,
        `${ITEM_SELECT} WHERE i.run_id = ? AND i.status = 'in_progress' ORDER BY i.updated_at DESC`,
        row.id,
      ).map(toItem);
      return { ...toSummary(db, row), inProgress };
    },
  );
  const activity = all<{
    at: string;
    to_status: ResultStatus;
    user_id: number;
    user_name: string;
    item_id: number;
    platform: ItemPlatform;
    snapshot: string;
    run_id: number;
    run_name: string;
  }>(
    db,
    `SELECT h.at, h.to_status, u.id AS user_id, u.name AS user_name, i.id AS item_id,
            i.platform, i.snapshot, r.id AS run_id, r.name AS run_name
       FROM run_item_history h
       JOIN run_items i ON i.id = h.item_id
       JOIN runs r ON r.id = i.run_id
       JOIN users u ON u.id = h.user_id
      ORDER BY h.id DESC LIMIT 20`,
  ).map((a): ActivityEntry => {
    const snapshot = JSON.parse(a.snapshot) as CaseSnapshot;
    return {
      at: a.at,
      runId: a.run_id,
      runName: a.run_name,
      itemId: a.item_id,
      caseCode: snapshot.code,
      caseTitle: snapshot.title,
      platform: a.platform,
      toStatus: a.to_status,
      user: { id: a.user_id, name: a.user_name },
    };
  });
  return { runs, activity };
}

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

interface PlanCaseRow {
  id: number;
  title: string;
  scenario: string;
  preconditions: string;
  steps: string;
  expected: string;
  priority: CaseSnapshot['priority'];
}

/**
 * Cria a execução de um plano. Cada TC vira um item por plataforma escolhida (Android e/ou iOS),
 * com uma cópia (snapshot) do texto naquele momento: editar o TC depois não altera execuções
 * já criadas.
 */
export function createRun(db: Db, input: RunInput, user: User, hub: EventHub): Run {
  const plan = get<{ id: number; name: string }>(
    db,
    'SELECT id, name FROM plans WHERE id = ?',
    input.planId,
  );
  if (!plan) throw new HttpError(400, 'Plano inválido.');

  const cases = all<PlanCaseRow>(
    db,
    `SELECT c.id, c.title, c.scenario, c.preconditions, c.steps, c.expected, c.priority
       FROM plan_cases pc JOIN test_cases c ON c.id = pc.case_id
      WHERE pc.plan_id = ? AND c.status != 'obsolete' ORDER BY pc.position`,
    plan.id,
  );
  if (cases.length === 0) throw new HttpError(400, 'O plano não tem TCs ativos para executar.');

  const runId = transaction(db, () => {
    const stamp = now();
    const { lastInsertRowid } = exec(
      db,
      `INSERT INTO runs (plan_id, plan_name, name, build_version, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      plan.id,
      plan.name,
      input.name,
      input.buildVersion,
      user.id,
      stamp,
    );
    const id = Number(lastInsertRowid);
    let position = 0;
    for (const c of cases) {
      const tags = all<{ name: string }>(
        db,
        `SELECT t.name FROM case_tags ct JOIN tags t ON t.id = ct.tag_id
          WHERE ct.case_id = ? ORDER BY t.name COLLATE NOCASE`,
        c.id,
      ).map((t) => t.name);
      const snapshot: CaseSnapshot = {
        code: formatCaseCode(c.id),
        title: c.title,
        scenario: c.scenario,
        preconditions: c.preconditions,
        steps: c.steps,
        expected: c.expected,
        priority: c.priority,
        tags,
      };
      for (const platform of PLATFORMS.filter((p) => input.platforms.includes(p))) {
        exec(
          db,
          `INSERT INTO run_items (run_id, case_id, platform, snapshot, position, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          id,
          c.id,
          platform,
          JSON.stringify(snapshot),
          position++,
          stamp,
        );
      }
    }
    return id;
  });
  hub.publish({ type: 'run-changed', runId });
  return getRun(db, runId);
}

export function updateItem(
  db: Db,
  runId: number,
  itemId: number,
  patch: ItemPatch,
  user: User,
  hub: EventHub,
): RunItem {
  const run = get<{ status: string }>(db, 'SELECT status FROM runs WHERE id = ?', runId);
  if (!run) throw notFound('Execução');
  const item = get<{ status: ResultStatus }>(
    db,
    'SELECT status FROM run_items WHERE id = ? AND run_id = ?',
    itemId,
    runId,
  );
  if (!item) throw notFound('Item');
  if (run.status === 'closed') throw new HttpError(409, 'A execução já foi encerrada.');

  if (patch.assigneeId) {
    if (!get(db, 'SELECT id FROM users WHERE id = ?', patch.assigneeId)) {
      throw new HttpError(400, 'Responsável inválido.');
    }
  }

  transaction(db, () => {
    const stamp = now();
    if (patch.status !== undefined && patch.status !== item.status) {
      exec(
        db,
        `INSERT INTO run_item_history (item_id, from_status, to_status, user_id, at)
         VALUES (?, ?, ?, ?, ?)`,
        itemId,
        item.status,
        patch.status,
        user.id,
        stamp,
      );
      const reset = patch.status === 'not_executed';
      exec(
        db,
        'UPDATE run_items SET status = ?, executed_by = ?, executed_at = ? WHERE id = ?',
        patch.status,
        reset ? null : user.id,
        reset ? null : stamp,
        itemId,
      );
    }
    if (patch.notes !== undefined)
      exec(db, 'UPDATE run_items SET notes = ? WHERE id = ?', patch.notes, itemId);
    if (patch.bugRef !== undefined)
      exec(db, 'UPDATE run_items SET bug_ref = ? WHERE id = ?', patch.bugRef, itemId);
    if (patch.assigneeId !== undefined) {
      exec(db, 'UPDATE run_items SET assignee_id = ? WHERE id = ?', patch.assigneeId, itemId);
    }
    exec(db, 'UPDATE run_items SET updated_at = ? WHERE id = ?', stamp, itemId);
  });
  hub.publish({ type: 'run-changed', runId });

  const row = get<ItemRow>(db, `${ITEM_SELECT} WHERE i.id = ?`, itemId) as ItemRow;
  return toItem(row);
}

/** Só encerra quando todos os itens foram cumpridos (ver DONE_STATUSES). */
export function closeRun(db: Db, runId: number, hub: EventHub): Run {
  const run = get<{ status: string }>(db, 'SELECT status FROM runs WHERE id = ?', runId);
  if (!run) throw notFound('Execução');
  if (run.status === 'closed') throw new HttpError(409, 'A execução já foi encerrada.');

  const progress = progressFor(db, runId);
  if (!progress.canClose) {
    const pending = progress.total - progress.done;
    throw new HttpError(
      409,
      `Ainda faltam ${pending} resultado(s) para cumprir: ${progress.counts.not_executed} não executado(s), ` +
        `${progress.counts.in_progress} em andamento e ${progress.counts.skipped} pulado(s).`,
    );
  }
  exec(db, `UPDATE runs SET status = 'closed', closed_at = ? WHERE id = ?`, now(), runId);
  hub.publish({ type: 'run-changed', runId });
  return getRun(db, runId);
}

export function deleteRun(db: Db, runId: number, hub: EventHub): void {
  if (exec(db, 'DELETE FROM runs WHERE id = ?', runId).changes === 0) throw notFound('Execução');
  hub.publish({ type: 'run-changed', runId });
}
