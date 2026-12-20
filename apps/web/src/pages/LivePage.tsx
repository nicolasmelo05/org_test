import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { LiveBoard } from '@test-hub/shared';
import { api } from '../api';
import { Empty, PlatformBadge, StackedBar, StatusBadge, StatusLegend } from '../components/ui';
import { modeLabel, timeAgo } from '../labels';

/** Painel para QA, PO e líder acompanharem em tempo real. Atualiza sozinho via SSE. */
export function LivePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['live'],
    queryFn: () => api.get<LiveBoard>('/api/live'),
  });

  if (isLoading || !data) return <Empty>Carregando…</Empty>;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Painel ao vivo</h1>
      </div>

      {data.runs.length === 0 ? (
        <section className="panel">
          <Empty>
            Nenhuma execução aberta agora. <Link to="/runs">Inicie uma execução</Link> para
            acompanhar por aqui.
          </Empty>
        </section>
      ) : (
        <div className="cards">
          {data.runs.map((run) => (
            <section key={run.id} className="panel card">
              <div className="card-head">
                <div>
                  <Link to={`/runs/${run.id}`}>
                    <h2>{run.name}</h2>
                  </Link>
                  <p className="muted small">
                    Plano {run.planName} · build {run.buildVersion || '—'} · {modeLabel[run.mode]}
                  </p>
                </div>
                <div className="big-number">
                  {run.progress.done}
                  <span className="muted">/{run.progress.total}</span>
                  <div className="muted small">{run.progress.percent}% cumprido</div>
                </div>
              </div>
              <StackedBar counts={run.progress.counts} total={run.progress.total} />
              <StatusLegend counts={run.progress.counts} />

              <h3>Testando agora</h3>
              {run.inProgress.length === 0 ? (
                <p className="muted small">Ninguém com TC em andamento neste momento.</p>
              ) : (
                <ul className="now">
                  {run.inProgress.map((item) => (
                    <li key={item.id}>
                      <span className="avatar">{(item.executedBy?.name ?? '?').slice(0, 1)}</span>
                      <span>
                        <strong>{item.executedBy?.name ?? 'Alguém'}</strong> testa{' '}
                        <span className="mono">{item.snapshot.code}</span> {item.snapshot.title}
                      </span>
                      <PlatformBadge platform={item.platform} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      <section className="panel">
        <h2>Atividade recente</h2>
        {data.activity.length === 0 ? (
          <Empty>Sem atividade ainda.</Empty>
        ) : (
          <ul className="activity">
            {data.activity.map((entry, index) => (
              <li key={`${entry.at}-${index}`}>
                <span className="muted small">{timeAgo(entry.at)}</span>
                <span>
                  <strong>{entry.user.name}</strong> marcou{' '}
                  <span className="mono">{entry.caseCode}</span> {entry.caseTitle}
                </span>
                <PlatformBadge platform={entry.platform} />
                <StatusBadge status={entry.toStatus} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
