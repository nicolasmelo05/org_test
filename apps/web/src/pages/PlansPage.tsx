import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Plan, PlanSummary } from '@test-hub/shared';
import { api } from '../api';
import { NewRunModal } from '../components/NewRunModal';
import { Paginated } from '../components/Paginated';
import { Empty, ErrorNote, Modal } from '../components/ui';
import { formatDateTime } from '../labels';
import { useSession } from '../session';

function NewPlanModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const create = useMutation({
    mutationFn: (_next: 'close' | 'choose') =>
      api.post<Plan>('/api/plans', { name, description, caseIds: [] }),
    onSuccess: (plan, next) => {
      void queryClient.invalidateQueries();
      if (next === 'choose') navigate(`/plans/${plan.id}`);
      else onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate('choose');
  };
  return (
    <Modal title="Novo plano" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Nome
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Smoke"
          />
        </label>
        <label>
          Descrição
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <ErrorNote error={create.error} />
        <footer className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn"
            disabled={create.isPending}
            onClick={(e) => {
              if (e.currentTarget.form?.reportValidity()) create.mutate('close');
            }}
          >
            Só criar
          </button>
          <button type="submit" className="btn btn-primary" disabled={create.isPending}>
            Criar e escolher TCs
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export function PlansPage() {
  const queryClient = useQueryClient();
  const { canWrite, isAdmin } = useSession();
  const [creating, setCreating] = useState(false);
  const [running, setRunning] = useState<number | null>(null);
  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['plans'],
    queryFn: () => api.get<PlanSummary[]>('/api/plans'),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/api/plans/${id}`),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  return (
    <section className="panel">
      <div className="page-head">
        <h1>Planos de teste</h1>
        {canWrite && (
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            + Novo plano
          </button>
        )}
      </div>
      <p className="muted">
        Os planos ficam salvos e podem ser reaproveitados a cada versão: é só iniciar uma nova
        execução.
      </p>
      <ErrorNote error={remove.error} />
      {isLoading ? (
        <Empty>Carregando…</Empty>
      ) : plans.length === 0 ? (
        <Empty>Nenhum plano ainda. Crie o primeiro (por exemplo, Smoke ou Regressão).</Empty>
      ) : (
        <Paginated items={plans}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th>Plano</th>
                  <th>TCs</th>
                  <th>Atualizado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((plan) => (
                  <tr key={plan.id}>
                    <td>
                      <Link to={`/plans/${plan.id}`}>
                        <strong>{plan.name}</strong>
                      </Link>
                      {plan.description && <div className="muted small">{plan.description}</div>}
                    </td>
                    <td>{plan.caseCount}</td>
                    <td className="muted">{formatDateTime(plan.updatedAt)}</td>
                    <td className="row-actions">
                      {canWrite && plan.caseCount > 0 && (
                        <button
                          className="btn btn-small btn-primary"
                          onClick={() => setRunning(plan.id)}
                        >
                          Iniciar execução
                        </button>
                      )}
                      <Link className="btn btn-small" to={`/plans/${plan.id}`}>
                        {canWrite ? 'Editar' : 'Ver'}
                      </Link>
                      {isAdmin && (
                        <button
                          className="btn btn-small btn-danger"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Apagar o plano "${plan.name}"? As execuções já feitas continuam.`,
                              )
                            ) {
                              remove.mutate(plan.id);
                            }
                          }}
                        >
                          Apagar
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
      {creating && <NewPlanModal onClose={() => setCreating(false)} />}
      {running !== null && <NewRunModal planId={running} onClose={() => setRunning(null)} />}
    </section>
  );
}
