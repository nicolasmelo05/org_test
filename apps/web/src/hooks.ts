import { useQuery } from '@tanstack/react-query';
import type { Folder, Platform, Priority, Tag, TestCase } from '@test-hub/shared';
import { api, queryString } from './api';

export const useFolders = () =>
  useQuery({ queryKey: ['folders'], queryFn: () => api.get<Folder[]>('/api/folders') });

export const useTags = () =>
  useQuery({ queryKey: ['tags'], queryFn: () => api.get<Tag[]>('/api/tags') });

export interface CaseFilter {
  q: string;
  folderId: number | null;
  tagId: number | null;
  priority: Priority | '';
  platform: Platform | '';
}

export const emptyFilter: CaseFilter = {
  q: '',
  folderId: null,
  tagId: null,
  priority: '',
  platform: '',
};

export const useCases = (filter: CaseFilter) =>
  useQuery({
    queryKey: ['cases', filter],
    queryFn: () =>
      api.get<TestCase[]>(
        `/api/cases${queryString({
          q: filter.q.trim(),
          folderId: filter.folderId,
          tagId: filter.tagId,
          priority: filter.priority,
          platform: filter.platform,
        })}`,
      ),
  });

/** Lista de pastas em ordem de árvore, com recuo para usar em <select>. */
export function folderOptions(folders: Folder[]): { id: number; label: string }[] {
  const byParent = new Map<number | null, Folder[]>();
  for (const folder of folders) {
    const list = byParent.get(folder.parentId) ?? [];
    list.push(folder);
    byParent.set(folder.parentId, list);
  }
  const result: { id: number; label: string }[] = [];
  const walk = (parentId: number | null, depth: number) => {
    for (const folder of byParent.get(parentId) ?? []) {
      result.push({ id: folder.id, label: `${'— '.repeat(depth)}${folder.name}` });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  return result;
}

export function folderPath(folders: Folder[], id: number | null): string {
  const names: string[] = [];
  let current = folders.find((f) => f.id === id);
  while (current) {
    names.unshift(current.name);
    const parentId: number | null = current.parentId;
    current = folders.find((f) => f.id === parentId);
  }
  return names.join(' › ');
}
