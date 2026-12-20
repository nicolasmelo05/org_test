import {
  formatCaseCode,
  type CaseInput,
  type CasePatch,
  type CaseStatus,
  type Folder,
  type FolderInput,
  type Platform,
  type Priority,
  type Tag,
  type TestCase,
  type User,
} from '@test-hub/shared';
import { all, exec, get, now, transaction, type Db, type Param } from '../db';
import { HttpError, notFound } from '../http';

// ---------------------------------------------------------------------------
// Pastas
// ---------------------------------------------------------------------------

interface FolderRow {
  id: number;
  parent_id: number | null;
  name: string;
  case_count: number;
}

export function listFolders(db: Db): Folder[] {
  return all<FolderRow>(
    db,
    `SELECT f.id, f.parent_id, f.name,
            (SELECT COUNT(*) FROM test_cases c WHERE c.folder_id = f.id) AS case_count
       FROM folders f ORDER BY f.name COLLATE NOCASE`,
  ).map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    caseCount: row.case_count,
  }));
}

function assertFolderExists(db: Db, id: number | null | undefined): void {
  if (id == null) return;
  if (!get(db, 'SELECT id FROM folders WHERE id = ?', id))
    throw new HttpError(400, 'Pasta inválida.');
}

export function createFolder(db: Db, input: FolderInput): Folder {
  assertFolderExists(db, input.parentId);
  const { lastInsertRowid } = exec(
    db,
    'INSERT INTO folders (parent_id, name) VALUES (?, ?)',
    input.parentId,
    input.name,
  );
  return { id: Number(lastInsertRowid), parentId: input.parentId, name: input.name, caseCount: 0 };
}

export function updateFolder(
  db: Db,
  id: number,
  patch: { name?: string | undefined; parentId?: number | null | undefined },
): void {
  if (!get(db, 'SELECT id FROM folders WHERE id = ?', id)) throw notFound('Pasta');
  if (patch.parentId !== undefined) {
    assertFolderExists(db, patch.parentId);
    if (patch.parentId !== null) {
      const descendants = all<{ id: number }>(
        db,
        `WITH RECURSIVE sub(id) AS (
           SELECT ? UNION ALL SELECT f.id FROM folders f JOIN sub ON f.parent_id = sub.id
         ) SELECT id FROM sub`,
        id,
      );
      if (descendants.some((d) => d.id === patch.parentId)) {
        throw new HttpError(400, 'Uma pasta não pode ficar dentro dela mesma.');
      }
    }
    exec(db, 'UPDATE folders SET parent_id = ? WHERE id = ?', patch.parentId, id);
  }
  if (patch.name !== undefined)
    exec(db, 'UPDATE folders SET name = ? WHERE id = ?', patch.name, id);
}

export function deleteFolder(db: Db, id: number): void {
  if (exec(db, 'DELETE FROM folders WHERE id = ?', id).changes === 0) throw notFound('Pasta');
}

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

export function listTags(db: Db): Tag[] {
  return all<{ id: number; name: string; case_count: number }>(
    db,
    `SELECT t.id, t.name,
            (SELECT COUNT(*) FROM case_tags ct WHERE ct.tag_id = t.id) AS case_count
       FROM tags t ORDER BY t.name COLLATE NOCASE`,
  ).map((row) => ({ id: row.id, name: row.name, caseCount: row.case_count }));
}

function writeTag(action: () => void): void {
  try {
    action();
  } catch (error) {
    if (error instanceof Error && /UNIQUE/i.test(error.message)) {
      throw new HttpError(409, 'Já existe uma tag com esse nome.');
    }
    throw error;
  }
}

export function createTag(db: Db, name: string): Tag {
  let id = 0;
  writeTag(() => {
    id = Number(exec(db, 'INSERT INTO tags (name) VALUES (?)', name).lastInsertRowid);
  });
  return { id, name, caseCount: 0 };
}

export function renameTag(db: Db, id: number, name: string): void {
  writeTag(() => {
    if (exec(db, 'UPDATE tags SET name = ? WHERE id = ?', name, id).changes === 0) {
      throw notFound('Tag');
    }
  });
}

export function deleteTag(db: Db, id: number): void {
  if (exec(db, 'DELETE FROM tags WHERE id = ?', id).changes === 0) throw notFound('Tag');
}

// ---------------------------------------------------------------------------
// Casos de teste
// ---------------------------------------------------------------------------

export interface CaseRow {
  id: number;
  folder_id: number | null;
  title: string;
  scenario: string;
  preconditions: string;
  steps: string;
  expected: string;
  priority: Priority;
  platform: Platform;
  status: CaseStatus;
  created_at: string;
  updated_at: string;
}

export function hydrateCases(db: Db, rows: CaseRow[]): TestCase[] {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const tagRows = all<{ case_id: number; id: number; name: string }>(
    db,
    `SELECT ct.case_id, t.id, t.name FROM case_tags ct JOIN tags t ON t.id = ct.tag_id
      WHERE ct.case_id IN (${ids.map(() => '?').join(',')}) ORDER BY t.name COLLATE NOCASE`,
    ...ids,
  );
  const byCase = new Map<number, { id: number; name: string }[]>();
  for (const tag of tagRows) {
    const list = byCase.get(tag.case_id) ?? [];
    list.push({ id: tag.id, name: tag.name });
    byCase.set(tag.case_id, list);
  }
  return rows.map((row) => ({
    id: row.id,
    code: formatCaseCode(row.id),
    folderId: row.folder_id,
    title: row.title,
    scenario: row.scenario,
    preconditions: row.preconditions,
    steps: row.steps,
    expected: row.expected,
    priority: row.priority,
    platform: row.platform,
    status: row.status,
    tags: byCase.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export interface CaseFilters {
  /** Busca por ID (ex.: TC-0012 ou 12) e por título. */
  q?: string | undefined;
  folderId?: number | undefined;
  tagId?: number | undefined;
  priority?: Priority[] | undefined;
  platform?: Platform | undefined;
  status?: CaseStatus[] | undefined;
}

export function listCases(db: Db, filters: CaseFilters = {}): TestCase[] {
  const where: string[] = [];
  const params: Param[] = [];
  let withClause = '';

  if (filters.q) {
    const like = `%${filters.q.replace(/[%_]/g, (c) => `\\${c}`)}%`;
    where.push(`(printf('TC-%04d', c.id) LIKE ? ESCAPE '\\' OR c.title LIKE ? ESCAPE '\\')`);
    params.push(like, like);
  }
  if (filters.folderId !== undefined) {
    withClause = `WITH RECURSIVE sub(id) AS (
      SELECT ? UNION ALL SELECT f.id FROM folders f JOIN sub ON f.parent_id = sub.id
    )`;
    where.push('c.folder_id IN (SELECT id FROM sub)');
  }
  if (filters.tagId !== undefined) {
    where.push('EXISTS (SELECT 1 FROM case_tags ct WHERE ct.case_id = c.id AND ct.tag_id = ?)');
    params.push(filters.tagId);
  }
  if (filters.priority?.length) {
    where.push(`c.priority IN (${filters.priority.map(() => '?').join(',')})`);
    params.push(...filters.priority);
  }
  if (filters.platform) {
    where.push(`c.platform IN (?, 'both')`);
    params.push(filters.platform);
  }
  if (filters.status?.length) {
    where.push(`c.status IN (${filters.status.map(() => '?').join(',')})`);
    params.push(...filters.status);
  }

  // O parâmetro da cláusula WITH vem antes dos demais na ordem do SQL.
  const ordered = filters.folderId !== undefined ? [filters.folderId, ...params] : params;
  const sql = `${withClause} SELECT c.* FROM test_cases c
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY c.id`;
  return hydrateCases(db, all<CaseRow>(db, sql, ...ordered));
}

export function getCase(db: Db, id: number): TestCase {
  const row = get<CaseRow>(db, 'SELECT * FROM test_cases WHERE id = ?', id);
  if (!row) throw notFound('TC');
  return hydrateCases(db, [row])[0] as TestCase;
}

function setCaseTags(db: Db, caseId: number, tagIds: number[]): void {
  const unique = [...new Set(tagIds)];
  if (unique.length > 0) {
    const found = all<{ id: number }>(
      db,
      `SELECT id FROM tags WHERE id IN (${unique.map(() => '?').join(',')})`,
      ...unique,
    );
    if (found.length !== unique.length) throw new HttpError(400, 'Tag inválida.');
  }
  exec(db, 'DELETE FROM case_tags WHERE case_id = ?', caseId);
  for (const tagId of unique) {
    exec(db, 'INSERT INTO case_tags (case_id, tag_id) VALUES (?, ?)', caseId, tagId);
  }
}

export function createCase(db: Db, input: CaseInput, user: User | null): TestCase {
  assertFolderExists(db, input.folderId);
  const id = transaction(db, () => {
    const stamp = now();
    const { lastInsertRowid } = exec(
      db,
      `INSERT INTO test_cases (folder_id, title, scenario, preconditions, steps, expected,
                               priority, platform, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.folderId,
      input.title,
      input.scenario,
      input.preconditions,
      input.steps,
      input.expected,
      input.priority,
      input.platform,
      input.status,
      user?.id ?? null,
      stamp,
      stamp,
    );
    setCaseTags(db, Number(lastInsertRowid), input.tagIds);
    return Number(lastInsertRowid);
  });
  return getCase(db, id);
}

const CASE_COLUMNS: Record<string, string> = {
  folderId: 'folder_id',
  title: 'title',
  scenario: 'scenario',
  preconditions: 'preconditions',
  steps: 'steps',
  expected: 'expected',
  priority: 'priority',
  platform: 'platform',
  status: 'status',
};

export function updateCase(db: Db, id: number, patch: CasePatch): TestCase {
  getCase(db, id);
  if (patch.folderId !== undefined) assertFolderExists(db, patch.folderId);
  transaction(db, () => {
    const sets: string[] = [];
    const params: Param[] = [];
    for (const [key, column] of Object.entries(CASE_COLUMNS)) {
      const value = patch[key as keyof CasePatch];
      if (value !== undefined) {
        sets.push(`${column} = ?`);
        params.push(value as Param);
      }
    }
    sets.push('updated_at = ?');
    params.push(now(), id);
    exec(db, `UPDATE test_cases SET ${sets.join(', ')} WHERE id = ?`, ...params);
    if (patch.tagIds) setCaseTags(db, id, patch.tagIds);
  });
  return getCase(db, id);
}

export function duplicateCase(db: Db, id: number, user: User | null): TestCase {
  const original = getCase(db, id);
  return createCase(
    db,
    {
      folderId: original.folderId,
      title: `${original.title} (cópia)`,
      scenario: original.scenario,
      preconditions: original.preconditions,
      steps: original.steps,
      expected: original.expected,
      priority: original.priority,
      platform: original.platform,
      status: 'draft',
      tagIds: original.tags.map((t) => t.id),
    },
    user,
  );
}

export function deleteCase(db: Db, id: number): void {
  if (exec(db, 'DELETE FROM test_cases WHERE id = ?', id).changes === 0) throw notFound('TC');
}
