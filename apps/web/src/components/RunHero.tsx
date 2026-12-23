import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { RunSummary } from '@test-hub/shared';
import { formatDateTime } from '../labels';
import { BackIcon } from './icons';
import { ProgressRing } from './ProgressRing';
import { PlatformBars, RunStateBadge } from './ui';

/** Topo de uma execução: o anel de progresso, a identificação e o andamento por plataforma. */
export function RunHero({
  run,
  back,
  actions,
  children,
}: {
  run: RunSummary;
  back: { to: string; label: string };
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="night">
      <div className="wrap">
        <Link to={back.to} className="back">
          <BackIcon /> {back.label}
        </Link>
        <div className="run-hero">
          <ProgressRing progress={run.progress} />
          <div className="run-hero-text">
            <h1>
              {run.name} <RunStateBadge status={run.status} />
            </h1>
            <p className="muted">
              {run.buildVersion ? `Versão ${run.buildVersion}` : 'Versão não informada'}, plano{' '}
              {run.planName}
            </p>
            <p className="muted small">
              Iniciada {run.createdBy && `por ${run.createdBy.name} `}em{' '}
              {formatDateTime(run.createdAt)}
              {run.closedAt && ` e encerrada em ${formatDateTime(run.closedAt)}`}
            </p>
            <PlatformBars platforms={run.platforms} />
          </div>
          {actions && <div className="actions">{actions}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}
