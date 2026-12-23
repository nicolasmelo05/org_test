import type { ReactNode } from 'react';
import {
  RESULT_STATUSES,
  type ItemPlatform,
  type PlatformProgress,
  type Priority,
  type ResultStatus,
  type StatusCounts,
} from '@test-hub/shared';
import { platformLabel, priorityLabel, statusLabel } from '../labels';

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className={`modal ${wide ? 'modal-wide' : ''}`}
        role="dialog"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export const PriorityBadge = ({ priority }: { priority: Priority }) => (
  <span className={`badge prio-${priority}`}>{priorityLabel[priority]}</span>
);

export const StatusBadge = ({ status }: { status: ResultStatus }) => (
  <span className={`badge st-${status}`}>{statusLabel[status]}</span>
);

export const PlatformBadge = ({ platform }: { platform: ItemPlatform }) => (
  <span className="badge badge-plain">{platformLabel[platform]}</span>
);

/** Plataformas testadas em uma execução, com o andamento de cada uma. */
export const RunPlatforms = ({ platforms }: { platforms: PlatformProgress[] }) => (
  <span className="run-platforms">
    {platforms.map(({ platform, done, total }) => (
      <span key={platform} className="badge badge-plain" title={`${done} de ${total} cumpridos`}>
        {platformLabel[platform]}{' '}
        <strong>
          {done}/{total}
        </strong>
      </span>
    ))}
  </span>
);

export const TagChips = ({ tags }: { tags: { id?: number; name: string }[] | string[] }) => (
  <span className="tags">
    {tags.map((tag) => {
      const name = typeof tag === 'string' ? tag : tag.name;
      return (
        <span key={name} className="tag">
          {name}
        </span>
      );
    })}
  </span>
);

/** Barra empilhada: um trecho por status, proporcional à quantidade de TCs. */
export function StackedBar({ counts, total }: { counts: StatusCounts; total: number }) {
  if (total === 0) return <div className="stacked stacked-empty" />;
  return (
    <div className="stacked" role="img" aria-label={`${total} TCs`}>
      {RESULT_STATUSES.filter((status) => counts[status] > 0).map((status) => (
        <span
          key={status}
          className={`seg seg-${status}`}
          style={{ width: `${(counts[status] / total) * 100}%` }}
          title={`${statusLabel[status]}: ${counts[status]}`}
        />
      ))}
    </div>
  );
}

export function StatusLegend({ counts }: { counts: StatusCounts }) {
  return (
    <ul className="legend">
      {RESULT_STATUSES.map((status) => (
        <li key={status}>
          <span className={`dot seg-${status}`} />
          {statusLabel[status]} <strong>{counts[status]}</strong>
        </li>
      ))}
    </ul>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="error">{error instanceof Error ? error.message : String(error)}</p>;
}
