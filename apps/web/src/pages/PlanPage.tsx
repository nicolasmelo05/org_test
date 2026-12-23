import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Plan } from '@test-hub/shared';
import { api } from '../api';
import { CaseFilterBar } from '../components/CaseFilterBar';
import { NewRunModal } from '../components/NewRunModal';
import { Paginated } from '../components/Paginated';
import { BackIcon } from '../components/icons';
import { Empty, ErrorNote, PriorityBadge } from '../components/ui';
import { emptyFilter, useCases, type CaseFilter } from '../hooks';
import { useSession } from '../session';

export function PlanPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canWrite } = useSession();
  const [filter, setFilter] = useState<CaseFilter>(emptyFilter);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);

  const { data: plan } = useQuery({
    queryKey: ['plan', id],
    queryFn: () => api.get<Plan>(`/api/plans/${id}`),
  });
  const { data: candidates = [] } = useCases(filter);

  const refresh = () => queryClient.invalidateQueries();
  const setCases = useMutation({
    mutationFn: (caseIds: number[]) => api.put(`/api/plans/${id}/cases`, { caseIds }),
    onSuccess: () => {
      setPicked(new Set());
      return refresh();
    },
  });
  const rename = useMutation({
    mutationFn: (patch: { name?: string; description?: string }) =>
      api.patch(`/api/plans/${id}`, patch),
    onSuccess: refresh,
  });

  if (!plan) return <Empty>Carregando…</Empty>;

  const inPlan = new Set(plan.cases.map((c) => c.id));
  const available = candidates.filter((c) => !inPlan.has(c.id) && c.status !== 'obsolete');
  const currentIds = plan.cases.map((c) => c.id);
  const add = (ids: number[]) => setCases.mutate([...currentIds, ...ids]);
  // As mudanças já são salvas na hora; aqui entram os TCs marcados que ainda não foram adicionados.
  const finish = () => {
    if (picked.size === 0) navigate('/plans');
    else
      setCases.mutate([...currentIds, ...picked], {
        onSuccess: () => navigate('/plans'),
      });
  };
  const toggle = (caseId: number) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(caseId)) next.delete(caseId);
      else next.add(caseId);
      return next;
    });

  return (
    <div className="wrap page stack">
      <div className="page-head">
        <div>
          <Link to="/plans" className="back">
            <BackIcon /> Planos
          </Link>
          <h1>{plan.name}</h1>
        </div>
        {canWrite && (
          <div className="actions">
            {plan.cases.length > 0 && (
              <button className="btn" onClick={() => setRunning(true)}>
                Iniciar execução
              </button>
            )}
            <button className="btn btn-primary" disabled={setCases.isPending} onClick={finish}>
              Salvar plano
            </button>
          </div>
        )}
      </div>

      {canWrite && (
        <div className="form form-row">
          <label>
            Nome
            <input
              key={`n-${plan.updatedAt}`}
              defaultValue={plan.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== plan.name) rename.mutate({ name });
              }}
            />
          </label>
          <label className="grow">
            Descrição
            <input
              key={`d-${plan.updatedAt}`}
              defaultValue={plan.description}
              onBlur={(e) => {
                if (e.target.value !== plan.description)
                  rename.mutate({ description: e.target.value });
              }}
            />
          </label>
        </div>
      )}
      <ErrorNote error={setCases.error ?? rename.error} />

      <div className="two-cols">
        <section>
          <h2>No plano ({plan.cases.length})</h2>
          {plan.cases.length === 0 ? (
            <Empty>Nenhum TC ainda. Escolha ao lado, um a um, por pasta ou por filtro.</Empty>
          ) : (
            <Paginated items={plan.cases}>
              {(rows) => (
                <table className="table">
                  <tbody>
                    {rows.map((testCase) => (
                      <tr key={testCase.id}>
                        <td className="mono">{testCase.code}</td>
                        <td>{testCase.title}</td>
                        <td>
                          <PriorityBadge priority={testCase.priority} />
                        </td>
                        <td className="row-actions">
                          {canWrite && (
                            <button
                              className="btn btn-small"
                              onClick={() =>
                                setCases.mutate(currentIds.filter((c) => c !== testCase.id))
                              }
                            >
                              Remover
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Paginated>
          )}
        </section>

        {canWrite && (
          <section className="soft">
            <h2>Adicionar TCs</h2>
            <CaseFilterBar filter={filter} onChange={setFilter} />
            <div className="actions">
              <button
                className="btn btn-primary"
                disabled={picked.size === 0}
                onClick={() => add([...picked])}
              >
                Adicionar selecionados ({picked.size})
              </button>
              <button
                className="btn"
                disabled={available.length === 0}
                onClick={() => add(available.map((c) => c.id))}
              >
                Adicionar todos do filtro ({available.length})
              </button>
            </div>
            {available.length === 0 ? (
              <Empty>Nenhum TC disponível com esse filtro.</Empty>
            ) : (
              <Paginated items={available} resetKey={JSON.stringify(filter)}>
                {(rows) => (
                  <table className="table">
                    <tbody>
                      {rows.map((testCase) => (
                        <tr
                          key={testCase.id}
                          onClick={() => toggle(testCase.id)}
                          className="clickable-row"
                        >
                          <td>
                            <input
                              type="checkbox"
                              checked={picked.has(testCase.id)}
                              onChange={() => toggle(testCase.id)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </td>
                          <td className="mono">{testCase.code}</td>
                          <td>{testCase.title}</td>
                          <td>
                            <PriorityBadge priority={testCase.priority} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Paginated>
            )}
          </section>
        )}
      </div>
      {running && <NewRunModal planId={plan.id} onClose={() => setRunning(false)} />}
    </div>
  );
}
