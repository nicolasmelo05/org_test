import type { CaseSnapshot, RunItem } from '@test-hub/shared';

export interface CaseGroup {
  /** Código do TC, único dentro da execução. */
  code: string;
  caseId: number | null;
  snapshot: CaseSnapshot;
  /** Um item por plataforma. */
  items: RunItem[];
}

/** Junta os resultados de cada plataforma sob o mesmo TC, mantendo a ordem da execução. */
export function groupByCase(items: RunItem[]): CaseGroup[] {
  const groups = new Map<string, CaseGroup>();
  for (const item of items) {
    const { code } = item.snapshot;
    const group = groups.get(code);
    if (group) group.items.push(item);
    else groups.set(code, { code, caseId: item.caseId, snapshot: item.snapshot, items: [item] });
  }
  return [...groups.values()];
}
