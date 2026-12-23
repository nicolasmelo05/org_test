import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  RESULT_STATUSES,
  type HistoryEntry,
  type ItemPatch,
  type ItemPlatform,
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
import { formatDateTime, modeLabel, platformLabel, statusLabel } from '../labels';
import { useSession } from '../session';

const ACTIONS: { status: ResultStatus; label: string; className: string }[] = [
  { status: 'in_progress', label: 'Iniciar', className: 'btn-start' },
  { status: 'passed', label: 'Passou', className: 'btn-pass' },
  { status: 'failed', label: 'Falhou', className: 'btn-fail' },
  { status: 'blocked', label: 'Bloqueado', className: '' },
  { status: 'not_applicable', label: 'Não se aplica', className: '' },
  { status: 'skipped', label: 'Pular', className: '' },
  { status: 'not_executed', label: 'Zerar', className: '' },
];

function ItemDetails({ run, item, editable }: { run: Run; item: RunItem; editable: boolean }) {
  const queryClient = useQueryClient();
  const { users } = useSession();
  const [notes, setNotes] = useState(item.notes);
  const [bugRef, setBugRef] = useState(item.bugRef);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  // Atualiza os campos quando outra pessoa altera, sem atropelar quem está digitando.
  useEffect(() => {
    if (document.activeElement !== notesRef.current) setNotes(item.notes);
    setBugRef(item.bugRef);
  }, [item.notes, item.bugRef]);

  const patch = useMutation({
    mutationFn: (body: ItemPatch) => api.patch(`/api/runs/${run.id}/items/${item.id}`, body),
    onSuccess: () => queryClient.invalidateQueries(),
  });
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
        <div className="form">
          <label>
            Observações
            <textarea
              ref={notesRef}
              rows={4}
              value={notes}
              disabled={!editable}
              placeholder="Anotações sobre este teste"
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== item.notes && patch.mutate({ notes })}
            />
          </label>
          <div className="form-row">
            <label>
              ID do bug (texto livre)
              <input
                value={bugRef}
                disabled={!editable}
                onChange={(e) => setBugRef(e.target.value)}
                onBlur={() => bugRef !== item.bugRef && patch.mutate({ bugRef })}
                placeholder="BUG-123"
              />
            </label>
            <label>
              Responsável
              <select
                value={item.assignee?.id ?? ''}
                disabled={!editable}
                onChange={(e) =>
                  patch.mutate({ assigneeId: e.target.value ? Number(e.target.value) : null })
                }
              >
                <option value="">Ninguém</option>
                {users
                  .filter((u) => u.role !== 'viewer')
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <ErrorNote error={patch.error} />
        </div>
      </div>
      {history.length > 0 && (
        <div className="history">
          <strong>Mudanças nesta execução</strong>
          <ul>
            {history.map((entry) => (
              <li key={entry.id}>
                {formatDateTime(entry.at)} · {entry.user.name}: {statusLabel[entry.fromStatus]} →{' '}
                <strong>{statusLabel[entry.toStatus]}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
      {item.caseId && <CaseHistory caseId={item.caseId} currentRunId={run.id} />}
    </div>
  );
}

export function RunPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, canWrite, isAdmin } = useSession();
  const [statusFilter, setStatusFilter] = useState<ResultStatus | ''>('');
  const [platformFilter, setPlatformFilter] = useState<ItemPlatform | ''>('');
  const [q, setQ] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  const { data: run, error } = useQuery({
    queryKey: ['run', id],
    queryFn: () => api.get<Run>(`/api/runs/${id}`),
  });

  const change = useMutation({
    mutationFn: (input: { itemId: number; status: ResultStatus }) =>
      api.patch(`/api/runs/${id}/items/${input.itemId}`, { status: input.status }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const close = useMutation({
    mutationFn: () => api.post(`/api/runs/${id}/close`),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const remove = useMutation({
    mutationFn: () => api.del(`/api/runs/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      navigate('/runs');
    },
  });

  if (error) return <ErrorNote error={error} />;
  if (!run) return <Empty>Carregando…</Empty>;

  const open = run.status === 'open';
  const editable = open && canWrite;
  const { progress } = run;
  const term = q.trim().toLowerCase();
  const items = run.items.filter(
    (item) =>
      (!statusFilter || item.status === statusFilter) &&
      (!platformFilter || item.platform === platformFilter) &&
      (!term ||
        item.snapshot.title.toLowerCase().includes(term) ||
        item.snapshot.code.toLowerCase().includes(term)),
  );

  const apply = (item: RunItem, status: ResultStatus) => {
    // Aviso de conflito: outra pessoa já está executando este mesmo TC.
    const other =
      item.status === 'in_progress' && item.executedBy && item.executedBy.id !== user?.id;
    if (
      other &&
      !window.confirm(`${item.executedBy?.name} já está executando este TC. Continuar mesmo assim?`)
    ) {
      return;
    }
    change.mutate({ itemId: item.id, status });
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <Link to="/runs" className="muted small">
            ← Execuções
          </Link>
          <h1>
            {run.name}{' '}
            <span className={`badge ${open ? 'st-in_progress' : 'st-passed'}`}>
              {open ? 'Aberta' : 'Encerrada'}
            </span>
          </h1>
          <p className="muted">
            Plano {run.planName} · build {run.buildVersion || '—'} · {modeLabel[run.mode]} · início{' '}
            {formatDateTime(run.createdAt)}
            {run.closedAt && ` · encerrada ${formatDateTime(run.closedAt)}`}
          </p>
        </div>
        <div className="actions">
          {isAdmin && (
            <button
              className="btn btn-danger"
              onClick={() =>
                window.confirm('Apagar esta execução e seu histórico?') && remove.mutate()
              }
            >
              Apagar
            </button>
          )}
          {editable && (
            <button
              className="btn btn-primary"
              disabled={!progress.canClose || close.isPending}
              title={
                progress.canClose
                  ? 'Encerrar a execução'
                  : 'Só é possível encerrar quando todos os TCs foram cumpridos'
              }
              onClick={() => close.mutate()}
            >
              Encerrar execução
            </button>
          )}
        </div>
      </div>

      <section className="panel">
        <div className="progress-head">
          <strong className="big">
            {progress.done} de {progress.total}
          </strong>
          <span className="muted">cumpridos ({progress.percent}%)</span>
          {open && !progress.canClose && (
            <span className="muted small">
              · faltam {progress.total - progress.done} para poder encerrar (Não executado, Em
              andamento e Pulado ainda contam como pendentes)
            </span>
          )}
        </div>
        <StackedBar counts={progress.counts} total={progress.total} />
        <StatusLegend counts={progress.counts} />
        <ErrorNote error={close.error ?? change.error ?? remove.error} />
      </section>

      <section className="panel">
        <div className="filters">
          <input
            type="search"
            placeholder="Buscar por ID ou título…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ResultStatus | '')}
          >
            <option value="">Qualquer status</option>
            {RESULT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel[s]}
              </option>
            ))}
          </select>
          {run.mode === 'separate' && (
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as ItemPlatform | '')}
            >
              <option value="">Android e iOS</option>
              <option value="android">{platformLabel.android}</option>
              <option value="ios">{platformLabel.ios}</option>
            </select>
          )}
        </div>

        {items.length === 0 ? (
          <Empty>Nenhum TC com esses filtros.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Título</th>
                <th>Prioridade</th>
                <th>Plataforma</th>
                <th>Status</th>
                <th>Executado por</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <Fragment key={item.id}>
                  <tr className={expanded === item.id ? 'row-open' : ''}>
                    <td className="mono">{item.snapshot.code}</td>
                    <td>
                      <button
                        className="link"
                        onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                      >
                        {item.snapshot.title}
                      </button>
                      {item.notes && <span title={item.notes}> 📝</span>}
                    </td>
                    <td>
                      <PriorityBadge priority={item.snapshot.priority} />
                    </td>
                    <td>
                      <PlatformBadge platform={item.platform} />
                    </td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="muted small">
                      {item.executedBy ? (
                        <>
                          {item.executedBy.name}
                          <br />
                          {formatDateTime(item.executedAt)}
                        </>
                      ) : (
                        item.assignee && <>atribuído a {item.assignee.name}</>
                      )}
                    </td>
                    <td className="row-actions quick">
                      {editable &&
                        ACTIONS.slice(0, 3).map((action) => (
                          <button
                            key={action.status}
                            className={`btn btn-small ${action.className}`}
                            disabled={item.status === action.status}
                            onClick={() => apply(item, action.status)}
                          >
                            {action.label}
                          </button>
                        ))}
                      <button
                        className="btn btn-small"
                        onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                      >
                        {expanded === item.id ? 'Fechar' : 'Detalhes'}
                      </button>
                    </td>
                  </tr>
                  {expanded === item.id && (
                    <tr className="details-row">
                      <td colSpan={7}>
                        {editable && (
                          <div className="more-actions">
                            <span className="muted small">Outros resultados:</span>
                            {ACTIONS.slice(3).map((action) => (
                              <button
                                key={action.status}
                                className="btn btn-small"
                                disabled={item.status === action.status}
                                onClick={() => apply(item, action.status)}
                              >
                                {action.label}
                              </button>
                            ))}
                          </div>
                        )}
                        <ItemDetails run={run} item={item} editable={editable} />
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
