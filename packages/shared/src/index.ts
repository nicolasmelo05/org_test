import { z } from 'zod';

// ---------------------------------------------------------------------------
// Constantes de domínio (usadas pela API e pela interface)
// ---------------------------------------------------------------------------

export const PRIORITIES = ['highest', 'high', 'medium', 'low', 'lowest'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** O TC vale para as duas plataformas; quais serão testadas é decidido em cada execução. */
export const PLATFORMS = ['android', 'ios'] as const;
export type Platform = (typeof PLATFORMS)[number];

/**
 * Plataforma de um item de execução. `any` só existe em execuções antigas, de quando
 * era possível registrar um resultado único para Android e iOS.
 */
export type ItemPlatform = Platform | 'any';

export const CASE_STATUSES = ['draft', 'approved', 'obsolete'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const RESULT_STATUSES = [
  'not_executed',
  'in_progress',
  'passed',
  'failed',
  'blocked',
  'skipped',
  'not_applicable',
] as const;
export type ResultStatus = (typeof RESULT_STATUSES)[number];

/**
 * Status que contam como "cumprido" para poder encerrar a execução.
 * Não executado, Em andamento e Pulado impedem o encerramento.
 */
export const DONE_STATUSES: readonly ResultStatus[] = [
  'passed',
  'failed',
  'blocked',
  'not_applicable',
];

export const ROLES = ['admin', 'tester', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const isDone = (status: ResultStatus): boolean => DONE_STATUSES.includes(status);

export const formatCaseCode = (id: number): string => `TC-${String(id).padStart(4, '0')}`;

// ---------------------------------------------------------------------------
// Schemas de entrada (validação com Zod)
// ---------------------------------------------------------------------------

const text = (max = 5000) => z.string().trim().max(max);

export const folderInput = z.object({
  name: text(120).min(1),
  parentId: z.number().int().positive().nullable().default(null),
});
export type FolderInput = z.infer<typeof folderInput>;

export const folderPatch = z.object({
  name: text(120).min(1).optional(),
  parentId: z.number().int().positive().nullable().optional(),
});

export const tagInput = z.object({ name: text(40).min(1) });

export const caseInput = z.object({
  folderId: z.number().int().positive().nullable().default(null),
  title: text(200).min(1),
  scenario: text().default(''),
  preconditions: text().default(''),
  steps: text().default(''),
  expected: text().default(''),
  priority: z.enum(PRIORITIES).default('medium'),
  status: z.enum(CASE_STATUSES).default('approved'),
  tagIds: z.array(z.number().int().positive()).default([]),
});
export type CaseInput = z.infer<typeof caseInput>;

// Atenção: em Zod 4, `.partial()` mantém os defaults, o que sobrescreveria campos
// não enviados. Por isso o patch é declarado à parte, sem defaults.
export const casePatch = z.object({
  folderId: z.number().int().positive().nullable().optional(),
  title: text(200).min(1).optional(),
  scenario: text().optional(),
  preconditions: text().optional(),
  steps: text().optional(),
  expected: text().optional(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(CASE_STATUSES).optional(),
  tagIds: z.array(z.number().int().positive()).optional(),
});
export type CasePatch = z.infer<typeof casePatch>;

export const planInput = z.object({
  name: text(120).min(1),
  description: text(1000).default(''),
  caseIds: z.array(z.number().int().positive()).default([]),
});
export type PlanInput = z.infer<typeof planInput>;

export const planPatch = z.object({
  name: text(120).min(1).optional(),
  description: text(1000).optional(),
});

export const planCasesInput = z.object({ caseIds: z.array(z.number().int().positive()) });

export const runInput = z.object({
  planId: z.number().int().positive(),
  name: text(120).min(1),
  buildVersion: text(60).default(''),
  platforms: z
    .array(z.enum(PLATFORMS))
    .min(1, 'Escolha ao menos uma plataforma.')
    .default([...PLATFORMS]),
});
export type RunInput = z.infer<typeof runInput>;

export const itemPatch = z.object({
  status: z.enum(RESULT_STATUSES).optional(),
  notes: text(5000).optional(),
  bugRef: text(200).optional(),
  assigneeId: z.number().int().positive().nullable().optional(),
});
export type ItemPatch = z.infer<typeof itemPatch>;

// ---------------------------------------------------------------------------
// Tipos de saída da API
// ---------------------------------------------------------------------------

export interface User {
  id: number;
  name: string;
  role: Role;
}

export interface Folder {
  id: number;
  parentId: number | null;
  name: string;
  caseCount: number;
}

export interface Tag {
  id: number;
  name: string;
  caseCount: number;
}

export interface TestCase {
  id: number;
  code: string;
  folderId: number | null;
  title: string;
  scenario: string;
  preconditions: string;
  steps: string;
  expected: string;
  priority: Priority;
  status: CaseStatus;
  tags: { id: number; name: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanSummary {
  id: number;
  name: string;
  description: string;
  caseCount: number;
  updatedAt: string;
}

export interface Plan extends PlanSummary {
  cases: TestCase[];
}

export interface CaseSnapshot {
  code: string;
  title: string;
  scenario: string;
  preconditions: string;
  steps: string;
  expected: string;
  priority: Priority;
  tags: string[];
}

export interface RunItem {
  id: number;
  runId: number;
  caseId: number | null;
  platform: ItemPlatform;
  snapshot: CaseSnapshot;
  status: ResultStatus;
  assignee: { id: number; name: string } | null;
  executedBy: { id: number; name: string } | null;
  executedAt: string | null;
  notes: string;
  bugRef: string;
  updatedAt: string;
}

export interface HistoryEntry {
  id: number;
  itemId: number;
  fromStatus: ResultStatus;
  toStatus: ResultStatus;
  user: { id: number; name: string };
  at: string;
}

/** Quantas versões do app aparecem no histórico de um TC. */
export const CASE_HISTORY_VERSIONS = 5;

/** Resultado mais recente de um TC em uma plataforma, dentro de uma versão. */
export interface CaseVersionResult {
  runId: number;
  runName: string;
  platform: ItemPlatform;
  status: ResultStatus;
  executedBy: { id: number; name: string } | null;
  executedAt: string | null;
  notes: string;
  bugRef: string;
}

export interface CaseVersionHistory {
  /** Versão (build) da execução ou, se ela não foi informada, o nome da execução. */
  version: string;
  results: CaseVersionResult[];
}

export type StatusCounts = Record<ResultStatus, number>;

export interface RunProgress {
  total: number;
  done: number;
  percent: number;
  counts: StatusCounts;
  canClose: boolean;
}

export interface PlatformProgress {
  platform: ItemPlatform;
  total: number;
  done: number;
}

export interface RunSummary {
  id: number;
  planId: number | null;
  planName: string;
  name: string;
  buildVersion: string;
  /** Plataformas testadas nesta execução, com o andamento de cada uma. */
  platforms: PlatformProgress[];
  status: 'open' | 'closed';
  createdBy: { id: number; name: string } | null;
  createdAt: string;
  closedAt: string | null;
  progress: RunProgress;
}

export interface Run extends RunSummary {
  items: RunItem[];
}

export interface ActivityEntry {
  at: string;
  runId: number;
  runName: string;
  itemId: number;
  caseCode: string;
  caseTitle: string;
  platform: ItemPlatform;
  toStatus: ResultStatus;
  user: { id: number; name: string };
}

export interface LiveRun extends RunSummary {
  inProgress: RunItem[];
}

export interface LiveBoard {
  runs: LiveRun[];
  activity: ActivityEntry[];
}

/** Evento enviado pelo canal ao vivo (SSE). */
export interface LiveEvent {
  type: 'run-changed' | 'data-changed';
  runId?: number;
}
