import type { ReactNode } from 'react';
import {
  PRIORITIES,
  type Platform,
  type PlatformProgress,
  type Priority,
  type ResultStatus,
  type StatusCounts,
} from '@test-hub/shared';
import { STATUS_ORDER, platformLabel, priorityLabel, statusLabel } from '../labels';
import { CloseIcon } from './icons';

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
            <CloseIcon />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/** Prioridade como nível de sinal: quanto mais barras, mais importante. */
export const PriorityBadge = ({ priority }: { priority: Priority }) => {
  const level = PRIORITIES.length - PRIORITIES.indexOf(priority);
  return (
    <span className="priority">
      <svg viewBox="0 0 18 12" aria-hidden="true">
        {PRIORITIES.map((p, i) => (
          <rect
            key={p}
            className={i < level ? 'on' : ''}
            x={i * 3.8}
            y={9 - i * 2.1}
            width="2.4"
            height={3 + i * 2.1}
            rx="0.8"
          />
        ))}
      </svg>
      {priorityLabel[priority]}
    </span>
  );
};

export const StatusBadge = ({ status }: { status: ResultStatus }) => (
  <span className={`badge st-${status}`}>{statusLabel[status]}</span>
);

export const RunStateBadge = ({ status }: { status: 'open' | 'closed' }) => (
  <span className={`badge run-${status}`}>{status === 'open' ? 'Aberta' : 'Encerrada'}</span>
);

export const PlatformBadge = ({ platform }: { platform: Platform }) => (
  <span className="platform">{platformLabel[platform]}</span>
);

/** Plataformas testadas em uma execução, com o andamento de cada uma. */
export const RunPlatforms = ({ platforms }: { platforms: PlatformProgress[] }) => (
  <span className="run-platforms">
    {platforms.map(({ platform, done, total }) => (
      <span key={platform} title={`${done} de ${total} resultados cumpridos`}>
        {platformLabel[platform]}{' '}
        <strong>
          {done}/{total}
        </strong>
      </span>
    ))}
  </span>
);

/** O mesmo andamento em barras, para o topo da execução e o painel ao vivo. */
export const PlatformBars = ({ platforms }: { platforms: PlatformProgress[] }) => (
  <dl className="platform-bars">
    {platforms.map(({ platform, done, total }) => (
      <div key={platform}>
        <dt>{platformLabel[platform]}</dt>
        <dd>
          <span className="meter">
            <span style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }} />
          </span>
          {done} de {total}
        </dd>
      </div>
    ))}
  </dl>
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

/** Barra empilhada: um trecho por status, proporcional à quantidade de resultados. */
export function StackedBar({ counts, total }: { counts: StatusCounts; total: number }) {
  const present = STATUS_ORDER.filter((status) => counts[status] > 0);
  return (
    <div
      className="stacked"
      role="img"
      aria-label={present.map((s) => `${statusLabel[s]}: ${counts[s]}`).join(', ')}
    >
      {present.map((status) => (
        <span
          key={status}
          className={`part-${status}`}
          style={{ flexGrow: counts[status] / total }}
          title={`${statusLabel[status]}: ${counts[status]}`}
        />
      ))}
    </div>
  );
}

/** Legenda das cores do anel, só com os status que já apareceram. */
export const StatusLegend = ({ counts }: { counts: StatusCounts }) => (
  <ul className="legend">
    {STATUS_ORDER.filter((s) => s !== 'not_executed' && counts[s] > 0).map((s) => (
      <li key={s}>
        <span className={`dot part-${s}`} />
        {statusLabel[s]} <strong>{counts[s]}</strong>
      </li>
    ))}
  </ul>
);

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="error">{error instanceof Error ? error.message : String(error)}</p>;
}
