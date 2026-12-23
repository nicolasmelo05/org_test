import { useQuery } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { type HistoryEntry, type ResultStatus, type Run, type RunItem } from '@test-hub/shared';
import { api } from '../api';
import { CaseHistory } from '../components/CaseHistory';
import { CaseText } from '../components/CaseText';
import { Paginated } from '../components/Paginated';
import { RunHero } from '../components/RunHero';
import { StatusChips } from '../components/StatusChips';
import { TestingNow } from '../components/TestingNow';
import { Empty, ErrorNote, PlatformBadge, PriorityBadge, StatusBadge } from '../components/ui';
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
                {formatDateTime(h.at)}, {h.user.name}: de {statusLabel[h.fromStatus]} para{' '}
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
  const [filter, setFilter] = useState<ResultStatus | ''>('');
  const [openCode, setOpenCode] = useState<string | null>(null);

  if (error) return <ErrorNote error={error} />;
  if (!run) return <Empty>Carregando…</Empty>;

  const groups = groupByCase(run.items.filter((i) => !filter || i.status === filter));

  return (
    <>
      <RunHero
        run={run}
        back={{ to: '/live', label: 'Painel ao vivo' }}
        actions={
          run.status === 'open' && (
            <Link className="btn btn-primary" to={`/runs/${run.id}`}>
              Abrir para executar
            </Link>
          )
        }
      >
        <div className="monitor-now">
          <h3>Testando agora</h3>
          <TestingNow items={run.items.filter((i) => i.status === 'in_progress')} />
        </div>
      </RunHero>

      <section className="wrap page">
        <StatusChips
          counts={run.progress.counts}
          total={run.progress.total}
          value={filter}
          onChange={setFilter}
        />
        {groups.length === 0 ? (
          <Empty>Nenhum teste com esse status.</Empty>
        ) : (
          <Paginated items={groups} resetKey={filter}>
            {(rows) => (
              <table className="table clickable">
                <thead>
                  <tr>
                    <th>ID</th>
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
                                  ? `${item.executedBy.name}, ${timeAgo(item.executedAt ?? item.updatedAt)}`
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
    </>
  );
}
