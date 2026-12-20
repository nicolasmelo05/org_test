import type {
  ItemPlatform,
  Platform,
  Priority,
  ResultStatus,
  Role,
  RunMode,
} from '@test-hub/shared';

export const statusLabel: Record<ResultStatus, string> = {
  not_executed: 'Não executado',
  in_progress: 'Em andamento',
  passed: 'Passou',
  failed: 'Falhou',
  blocked: 'Bloqueado',
  skipped: 'Pulado',
  not_applicable: 'Não se aplica',
};

export const priorityLabel: Record<Priority, string> = {
  highest: 'Highest',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  lowest: 'Lowest',
};

export const platformLabel: Record<Platform | ItemPlatform, string> = {
  android: 'Android',
  ios: 'iOS',
  both: 'Android + iOS',
  any: 'Único',
};

export const roleLabel: Record<Role, string> = {
  admin: 'Admin',
  tester: 'Testador',
  viewer: 'Espectador',
};

export const modeLabel: Record<RunMode, string> = {
  separate: 'Resultado por plataforma',
  single: 'Resultado único',
};

export const caseStatusLabel = {
  draft: 'Rascunho',
  approved: 'Aprovado',
  obsolete: 'Obsoleto',
} as const;

export function formatDateTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function timeAgo(iso: string): string {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'agora há pouco';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  return formatDateTime(iso);
}
