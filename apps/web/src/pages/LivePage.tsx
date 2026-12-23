import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { LiveBoard } from '@test-hub/shared';
import { api } from '../api';
import { ProgressRing } from '../components/ProgressRing';
import { TestingNow } from '../components/TestingNow';
import { PlatformBars, StatusLegend } from '../components/ui';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Painel para QA, PO e líder acompanharem em tempo real. Atualiza sozinho via SSE. */
export function LivePage() {
  const { data } = useQuery({
    queryKey: ['live'],
    queryFn: () => api.get<LiveBoard>('/api/live'),
  });
  const runs = data?.runs ?? [];
  const testers = new Set(runs.flatMap((r) => r.inProgress.map((i) => i.executedBy?.id)));

  return (
    <div className="night night-full">
      <div className="wrap">
        <div className="page-head">
          <h1>Painel ao vivo</h1>
          {runs.length > 0 && (
            <p className="muted">
              {plural(runs.length, 'execução aberta', 'execuções abertas')},{' '}
              {plural(testers.size, 'pessoa testando', 'pessoas testando')}
            </p>
          )}
        </div>

        {!data ? (
          <p className="muted">Carregando…</p>
        ) : runs.length === 0 ? (
          <div className="night-empty">
            <p>Nenhuma execução aberta agora.</p>
            <Link className="btn btn-primary" to="/plans">
              Escolher um plano para executar
            </Link>
          </div>
        ) : (
          <div className="monitors">
            {runs.map((run) => (
              <article key={run.id} className="monitor">
                <ProgressRing progress={run.progress} />
                <div className="monitor-text">
                  <h2>
                    <Link to={`/live/${run.id}`}>{run.name}</Link>
                  </h2>
                  <p className="muted small">
                    {run.buildVersion ? `Versão ${run.buildVersion}` : 'Versão não informada'},
                    plano {run.planName}
                  </p>
                  <PlatformBars platforms={run.platforms} />
                </div>
                {run.progress.total > run.progress.counts.not_executed && (
                  <StatusLegend counts={run.progress.counts} />
                )}
                <div className="monitor-now">
                  <h3>Testando agora</h3>
                  <TestingNow items={run.inProgress} />
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
