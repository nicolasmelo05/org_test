import { useQuery } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  RESULT_STATUSES,
  type HistoryEntry,
  type ResultStatus,
  type Run,
  type RunItem,
} from '@test-hub/shared';
import { api } from '../api';
import { CaseHistory } from '../components/CaseHistory';
import { CaseText } from '../components/CaseText';
import { Paginated } from '../components/Paginated';
import {
  Empty,
  ErrorNote,
  PlatformBadge,
  PriorityBadge,
  RunPlatforms,
  StackedBar,
  StatusBadge,
  StatusLegend,
} from '../components/ui';
import { groupByCase } from '../runs';
import { formatDateTime, statusLabel, timeAgo } from '../labels';

function ItemInfo({ run, item }: { run: Run; item: RunItem }) {
  const { data: history = [] } = useQuery({
    queryKey: ['history', run.id, item.id],
    queryFn: () => api.get<HistoryEntry[]>(`/api/runs/${run.id}/items/${item.id}/history`),
  });
  return (
    <section className="platform-panel">
      <header>
        <PlatformBadge platform={item.platform} />
        <StatusBadge status={item.status} />
      </header>
      <p>
        <strong>Observações</strong>
        <br />
        <span className="pre">{item.notes || '—'}</span>
      </p>
      {item.bugRef && (
        <p>
          <strong>Bug</strong>
          <br />
          {item.bugRef}
        </p>
      )}
      {history.length > 0 && (
        <div className="history">
          <strong>Mudanças nesta execução</strong>
          <ul>
            {history.map((h) => (
              <li key={h.id}>
                {formatDateTime(h.at)} · {h.user.name}: {statusLabel[h.fromStatus]} →{' '}
                <strong>{statusLabel[h.toStatus]}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Detalhe de uma execução para acompanhar ao vivo (somente leitura). */
export function LiveRunPage() {
  const id = Number(useParams().id);
  const { data: run, error } = useQuery({
    queryKey: ['run', id],
    queryFn: () => api.get<Run>(`/api/runs/${id}`),
  });
  const [filter, setFilter] = useState<ResultStatus | 'all'>('all');
  const [openCode, setOpenCode] = useState<string | null>(null);

  if (error) return <ErrorNote error={error} />;
  if (!run) return <Empty>Carregando…</Empty>;

  const inProgress = run.items.filter((i) => i.status === 'in_progress');
  const groups = groupByCase(run.items.filter((i) => filter === 'all' || i.status === filter));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="small">
            <Link to="/live">← Painel ao vivo</Link> ·{' '}
            <Link to={`/runs/${run.id}`}>Abrir para executar</Link>
          </p>
          <h1>{run.name}</h1>
          <p className="muted small">
            Plano {run.planName} · build {run.buildVersion || '—'} · criada por{' '}
            {run.createdBy?.name ?? '—'} em {formatDateTime(run.createdAt)}
            {run.status === 'closed' && ` · encerrada em ${formatDateTime(run.closedAt)}`}
          </p>
          <RunPlatforms platforms={run.platforms} />
        </div>
        <div className="big-number">
          {run.progress.done}
          <span className="muted">/{run.progress.total}</span>
          <div className="muted small">{run.progress.percent}% cumprido</div>
        </div>
      </div>

      <section className="panel">
        <StackedBar counts={run.progress.counts} total={run.progress.total} />
        <StatusLegend counts={run.progress.counts} />

        <h3>Testando agora</h3>
        {inProgress.length === 0 ? (
          <p className="muted small">Ninguém com TC em andamento neste momento.</p>
        ) : (
          <ul className="now">
            {inProgress.map((item) => (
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

      <section className="panel">
        <h2>Testes da execução</h2>
        <div className="chips">
          <button
            className={`chip ${filter === 'all' ? 'chip-on' : ''}`}
            onClick={() => setFilter('all')}
          >
            Todos ({run.items.length})
          </button>
          {RESULT_STATUSES.map((s) => (
            <button
              key={s}
              className={`chip ${filter === s ? 'chip-on' : ''}`}
              onClick={() => setFilter(s)}
            >
              {statusLabel[s]} ({run.progress.counts[s]})
            </button>
          ))}
        </div>
        {groups.length === 0 ? (
          <Empty>Nenhum teste com esse status.</Empty>
        ) : (
          <Paginated items={groups} resetKey={filter}>
            {(rows) => (
              <table className="table clickable">
                <thead>
                  <tr>
                    <th>TC</th>
                    <th>Título</th>
                    <th>Prioridade</th>
                    <th>Resultado por plataforma</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ code, caseId, snapshot, items }) => (
                    <Fragment key={code}>
                      <tr onClick={() => setOpenCode(openCode === code ? null : code)}>
                        <td className="mono">{code}</td>
                        <td>{snapshot.title}</td>
                        <td>
                          <PriorityBadge priority={snapshot.priority} />
                        </td>
                        <td className="results">
                          {items.map((item) => (
                            <div key={item.id} className="result-line">
                              <PlatformBadge platform={item.platform} />
                              <StatusBadge status={item.status} />
                              <span className="muted small">
                                {item.executedBy
                                  ? `${item.executedBy.name} · ${timeAgo(item.executedAt ?? item.updatedAt)}`
                                  : item.assignee && `atribuído a ${item.assignee.name}`}
                              </span>
                            </div>
                          ))}
                        </td>
                      </tr>
                      {openCode === code && (
                        <tr className="details-row">
                          <td colSpan={4}>
                            <div className="details-cols">
                              <CaseText snapshot={snapshot} />
                              <div>
                                {items.map((item) => (
                                  <ItemInfo key={item.id} run={run} item={item} />
                                ))}
                              </div>
                            </div>
                            {caseId && <CaseHistory caseId={caseId} currentRunId={run.id} />}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </Paginated>
        )}
      </section>
    </div>
  );
}
