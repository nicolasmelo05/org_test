import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  RESULT_STATUSES,
  type HistoryEntry,
  type ItemPatch,
  type Platform,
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
import { formatDateTime, platformLabel, statusLabel } from '../labels';
import { groupByCase } from '../runs';
import { useSession } from '../session';

interface Action {
  status: ResultStatus;
  label: string;
  className?: string;
  title?: string;
}

/** Botões que ficam sempre à mão, na linha de cada plataforma. */
const QUICK_ACTIONS: Action[] = [
  { status: 'in_progress', label: 'Iniciar', className: 'btn-start' },
  { status: 'passed', label: 'Passou', className: 'btn-pass' },
  { status: 'failed', label: 'Falhou', className: 'btn-fail' },
  { status: 'not_applicable', label: 'N/A', title: 'Não se aplica nesta plataforma' },
];
const OTHER_ACTIONS: Action[] = [
  { status: 'blocked', label: 'Bloqueado' },
  { status: 'skipped', label: 'Pular' },
  { status: 'not_executed', label: 'Zerar' },
];

/** Anotações e demais resultados de um TC em uma plataforma. */
function ItemPanel({
  run,
  item,
  editable,
  onApply,
}: {
  run: Run;
  item: RunItem;
  editable: boolean;
  onApply: (item: RunItem, status: ResultStatus) => void;
}) {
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

  return (
    <section className="platform-panel">
      <header>
        <PlatformBadge platform={item.platform} />
        <StatusBadge status={item.status} />
        <span className="spacer" />
        {editable &&
          OTHER_ACTIONS.map((action) => (
            <button
              key={action.status}
              className="btn btn-small"
              disabled={item.status === action.status}
              onClick={() => onApply(item, action.status)}
            >
              {action.label}
            </button>
          ))}
      </header>
      <div className="form">
        <label>
          Observações
          <textarea
            ref={notesRef}
            rows={3}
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
    </section>
  );
}

export function RunPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, canWrite, isAdmin } = useSession();
  const [statusFilter, setStatusFilter] = useState<ResultStatus | ''>('');
  const [platformFilter, setPlatformFilter] = useState<Platform | ''>('');
  const [q, setQ] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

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
  const visible = run.items.filter(
    (item) =>
      (!statusFilter || item.status === statusFilter) &&
      (!platformFilter || item.platform === platformFilter) &&
      (!term ||
        item.snapshot.title.toLowerCase().includes(term) ||
        item.snapshot.code.toLowerCase().includes(term)),
  );

  const groups = groupByCase(visible);
  const toggle = (code: string) => setExpanded(expanded === code ? null : code);

  const apply = (item: RunItem, status: ResultStatus) => {
    // Aviso de conflito: outra pessoa já está executando este mesmo TC.
    const other =
      item.status === 'in_progress' && item.executedBy && item.executedBy.id !== user?.id;
    if (
      other &&
      !window.confirm(
        `${item.executedBy?.name} já está executando este TC no ${platformLabel[item.platform]}. Continuar mesmo assim?`,
      )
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
            Plano {run.planName} · build {run.buildVersion || '—'} · início{' '}
            {formatDateTime(run.createdAt)}
            {run.closedAt && ` · encerrada ${formatDateTime(run.closedAt)}`}
          </p>
          <RunPlatforms platforms={run.platforms} />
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
          <span className="muted">resultados cumpridos ({progress.percent}%)</span>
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
          {run.platforms.length > 1 && (
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as Platform | '')}
            >
              <option value="">Android e iOS</option>
              <option value="android">{platformLabel.android}</option>
              <option value="ios">{platformLabel.ios}</option>
            </select>
          )}
        </div>

        {groups.length === 0 ? (
          <Empty>Nenhum TC com esses filtros.</Empty>
        ) : (
          <Paginated items={groups} resetKey={`${statusFilter}|${platformFilter}|${term}`}>
            {(rows) => (
              <table className="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Título</th>
                    <th>Prioridade</th>
                    <th>Resultado por plataforma</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ code, caseId, snapshot, items }) => (
                    <Fragment key={code}>
                      <tr className={expanded === code ? 'row-open' : ''}>
                        <td className="mono">{code}</td>
                        <td>
                          <button className="link" onClick={() => toggle(code)}>
                            {snapshot.title}
                          </button>
                        </td>
                        <td>
                          <PriorityBadge priority={snapshot.priority} />
                        </td>
                        <td className="results">
                          {items.map((item) => (
                            <div key={item.id} className="result-line">
                              <PlatformBadge platform={item.platform} />
                              <StatusBadge status={item.status} />
                              <span className="muted small">
                                {item.executedBy ? (
                                  <>
                                    {item.executedBy.name}
                                    <br />
                                    {formatDateTime(item.executedAt)}
                                  </>
                                ) : (
                                  item.assignee && <>atribuído a {item.assignee.name}</>
                                )}
                                {item.notes && <span title={item.notes}> 📝</span>}
                              </span>
                              {editable && (
                                <span className="row-actions quick">
                                  {QUICK_ACTIONS.map((action) => (
                                    <button
                                      key={action.status}
                                      className={`btn btn-small ${action.className ?? ''}`}
                                      title={action.title}
                                      aria-label={`${action.title ?? action.label}: ${code} ${platformLabel[item.platform]}`}
                                      disabled={item.status === action.status}
                                      onClick={() => apply(item, action.status)}
                                    >
                                      {action.label}
                                    </button>
                                  ))}
                                </span>
                              )}
                            </div>
                          ))}
                        </td>
                        <td className="row-actions">
                          <button className="btn btn-small" onClick={() => toggle(code)}>
                            {expanded === code ? 'Fechar' : 'Detalhes'}
                          </button>
                        </td>
                      </tr>
                      {expanded === code && (
                        <tr className="details-row">
                          <td colSpan={5}>
                            <div className="details-cols">
                              <CaseText snapshot={snapshot} />
                              <div>
                                {items.map((item) => (
                                  <ItemPanel
                                    key={item.id}
                                    run={run}
                                    item={item}
                                    editable={editable}
                                    onApply={apply}
                                  />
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
