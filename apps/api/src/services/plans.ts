import type { Plan, PlanSummary } from '@test-hub/shared';
import { all, exec, get, now, transaction, type Db } from '../db';
import { HttpError, notFound } from '../http';
import { hydrateCases, type CaseRow } from './catalog';

interface PlanRow {
  id: number;
  name: string;
  description: string;
  updated_at: string;
  case_count: number;
}

const toSummary = (row: PlanRow): PlanSummary => ({
  id: row.id,
  name: row.name,
  description: row.description,
  caseCount: row.case_count,
  updatedAt: row.updated_at,
});

const PLAN_SELECT = `SELECT p.id, p.name, p.description, p.updated_at,
  (SELECT COUNT(*) FROM plan_cases pc WHERE pc.plan_id = p.id) AS case_count FROM plans p`;

export function listPlans(db: Db): PlanSummary[] {
  return all<PlanRow>(db, `${PLAN_SELECT} ORDER BY p.name COLLATE NOCASE`).map(toSummary);
}

export function getPlan(db: Db, id: number): Plan {
  const row = get<PlanRow>(db, `${PLAN_SELECT} WHERE p.id = ?`, id);
  if (!row) throw notFound('Plano');
  const caseRows = all<CaseRow>(
    db,
    `SELECT c.* FROM plan_cases pc JOIN test_cases c ON c.id = pc.case_id
      WHERE pc.plan_id = ? ORDER BY pc.position`,
    id,
  );
  return { ...toSummary(row), cases: hydrateCases(db, caseRows) };
}

/** Substitui a lista de TCs do plano, preservando a ordem recebida. */
export function setPlanCases(db: Db, planId: number, caseIds: number[]): void {
  const unique = [...new Set(caseIds)];
  if (unique.length > 0) {
    const found = all<{ id: number }>(
      db,
      `SELECT id FROM test_cases WHERE id IN (${unique.map(() => '?').join(',')})`,
      ...unique,
    );
    if (found.length !== unique.length) throw new HttpError(400, 'Há TCs inválidos na lista.');
  }
  exec(db, 'DELETE FROM plan_cases WHERE plan_id = ?', planId);
  unique.forEach((caseId, position) => {
    exec(
      db,
      'INSERT INTO plan_cases (plan_id, case_id, position) VALUES (?, ?, ?)',
      planId,
      caseId,
      position,
    );
  });
  exec(db, 'UPDATE plans SET updated_at = ? WHERE id = ?', now(), planId);
}

export function createPlan(
  db: Db,
  input: { name: string; description: string; caseIds: number[] },
): Plan {
  const id = transaction(db, () => {
    const stamp = now();
    const { lastInsertRowid } = exec(
      db,
      'INSERT INTO plans (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)',
      input.name,
      input.description,
      stamp,
      stamp,
    );
    setPlanCases(db, Number(lastInsertRowid), input.caseIds);
    return Number(lastInsertRowid);
  });
  return getPlan(db, id);
}

export function updatePlan(
  db: Db,
  id: number,
  patch: { name?: string | undefined; description?: string | undefined },
): Plan {
  getPlan(db, id);
  if (patch.name !== undefined) exec(db, 'UPDATE plans SET name = ? WHERE id = ?', patch.name, id);
  if (patch.description !== undefined) {
    exec(db, 'UPDATE plans SET description = ? WHERE id = ?', patch.description, id);
  }
  exec(db, 'UPDATE plans SET updated_at = ? WHERE id = ?', now(), id);
  return getPlan(db, id);
}

export function replacePlanCases(db: Db, id: number, caseIds: number[]): Plan {
  getPlan(db, id);
  transaction(db, () => setPlanCases(db, id, caseIds));
  return getPlan(db, id);
}

export function deletePlan(db: Db, id: number): void {
  if (exec(db, 'DELETE FROM plans WHERE id = ?', id).changes === 0) throw notFound('Plano');
}
