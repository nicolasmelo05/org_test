import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PlanSummary, Run, RunMode } from '@test-hub/shared';
import { api } from '../api';
import { ErrorNote, Modal } from './ui';

/** Inicia uma execução de um plano. Quem cria decide se o resultado é por plataforma ou único. */
export function NewRunModal({ planId, onClose }: { planId?: number; onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: plans = [] } = useQuery({
    queryKey: ['plans'],
    queryFn: () => api.get<PlanSummary[]>('/api/plans'),
  });
  const [selectedPlan, setSelectedPlan] = useState<number | ''>(planId ?? '');
  const [name, setName] = useState('');
  const [buildVersion, setBuildVersion] = useState('');
  const [mode, setMode] = useState<RunMode>('separate');

  const plan = plans.find((p) => p.id === selectedPlan);
  const create = useMutation({
    mutationFn: () =>
      api.post<Run>('/api/runs', {
        planId: selectedPlan,
        name: name.trim() || `${plan?.name ?? 'Execução'} ${buildVersion}`.trim(),
        buildVersion,
        mode,
      }),
    onSuccess: (run) => {
      void queryClient.invalidateQueries();
      navigate(`/runs/${run.id}`);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (selectedPlan !== '') create.mutate();
  };

  return (
    <Modal title="Nova execução" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Plano
          <select
            required
            value={selectedPlan}
            onChange={(e) => setSelectedPlan(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Escolha um plano…</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.caseCount} TCs)
              </option>
            ))}
          </select>
        </label>
        <label>
          Versão do build
          <input
            value={buildVersion}
            onChange={(e) => setBuildVersion(e.target.value)}
            placeholder="2.4.0-rc1"
          />
        </label>
        <label>
          Nome da execução
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={plan ? `${plan.name} ${buildVersion}`.trim() : 'Smoke 2.4.0'}
          />
        </label>
        <fieldset>
          <legend>Resultado</legend>
          <label className="radio">
            <input
              type="radio"
              checked={mode === 'separate'}
              onChange={() => setMode('separate')}
            />
            <span>
              <strong>Por plataforma</strong>
              <small>
                Cada TC gera um item para Android e outro para iOS, com resultados separados.
              </small>
            </span>
          </label>
          <label className="radio">
            <input type="radio" checked={mode === 'single'} onChange={() => setMode('single')} />
            <span>
              <strong>Único</strong>
              <small>Um resultado por TC, valendo para as duas plataformas.</small>
            </span>
          </label>
        </fieldset>
        <ErrorNote error={create.error} />
        <footer className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={create.isPending || selectedPlan === ''}
          >
            Iniciar execução
          </button>
        </footer>
      </form>
    </Modal>
  );
}
