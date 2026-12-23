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
import {
  Empty,
  ErrorNote,
  PlatformBadge,
  PriorityBadge,
  StackedBar,
  StatusBadge,
  StatusLegend,
  TagChips,
} from '../components/ui';
import { formatDateTime, modeLabel, statusLabel, timeAgo } from '../labels';

function ItemInfo({ run, item }: { run: Run; item: RunItem }) {
  const { data: history = [] } = useQuery({
    queryKey: ['history', run.id, item.id],
    queryFn: () => api.get<HistoryEntry[]>(`/api/runs/${run.id}/items/${item.id}/history`),
  });
  const snap = item.snapshot;
  return (
    <div className="details">
      <div className="details-cols">
        <div>
          {snap.scenario && (
            <p>
              <strong>Cenário</strong>
              <br />
              {snap.scenario}
            </p>
          )}
          {snap.preconditions && (
            <p>
              <strong>Pré-condição</strong>
              <br />
              {snap.preconditions}
            </p>
          )}
          <p>
            <strong>O que precisa ser feito</strong>
            <br />
            <span className="pre">{snap.steps || '—'}</span>
          </p>
          <p>
            <strong>Resultado esperado</strong>
            <br />
            {snap.expected || '—'}
          </p>
          <TagChips tags={snap.tags} />
        </div>
        <div>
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
          <p>
            <strong>Mudanças nesta execução</strong>
          </p>
          {history.length === 0 ? (
            <p className="muted small">Sem alterações ainda.</p>
          ) : (
            <div className="history">
              <ul>
                {history.map((h) => (
                  <li key={h.id}>
                    <span className="muted small">{formatDateTime(h.at)}</span> {h.user.name}:{' '}
                    {statusLabel[h.fromStatus]} → <strong>{statusLabel[h.toStatus]}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      {item.caseId && <CaseHistory caseId={item.caseId} currentRunId={run.id} />}
    </div>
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
  const [openId, setOpenId] = useState<number | null>(null);

  if (error) return <ErrorNote error={error} />;
  if (!run) return <Empty>Carregando…</Empty>;

  const inProgress = run.items.filter((i) => i.status === 'in_progress');
  const rows = run.items.filter((i) => filter === 'all' || i.status === filter);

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
            Plano {run.planName} · build {run.buildVersion || '—'} · {modeLabel[run.mode]} · criada
            por {run.createdBy?.name ?? '—'} em {formatDateTime(run.createdAt)}
            {run.status === 'closed' && ` · encerrada em ${formatDateTime(run.closedAt)}`}
          </p>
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
        {rows.length === 0 ? (
          <Empty>Nenhum teste com esse status.</Empty>
        ) : (
          <table className="table clickable">
            <thead>
              <tr>
                <th>TC</th>
                <th>Título</th>
                <th>Plataforma</th>
                <th>Prioridade</th>
                <th>Status</th>
                <th>Quem testou</th>
                <th>Atualizado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <Fragment key={item.id}>
                  <tr onClick={() => setOpenId(openId === item.id ? null : item.id)}>
                    <td className="mono">{item.snapshot.code}</td>
                    <td>{item.snapshot.title}</td>
                    <td>
                      <PlatformBadge platform={item.platform} />
                    </td>
                    <td>
                      <PriorityBadge priority={item.snapshot.priority} />
                    </td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>{item.executedBy?.name ?? item.assignee?.name ?? '—'}</td>
                    <td className="muted small">
                      {item.status === 'not_executed' ? '—' : timeAgo(item.updatedAt)}
                    </td>
                  </tr>
                  {openId === item.id && (
                    <tr className="details-row">
                      <td colSpan={7}>
                        <ItemInfo run={run} item={item} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
