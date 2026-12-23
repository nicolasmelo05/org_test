import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PlanSummary, Platform, Run } from '@test-hub/shared';
import { api } from '../api';
import { ErrorNote, Modal } from './ui';

const BOTH: Platform[] = ['android', 'ios'];
const PLATFORM_CHOICES: { label: string; hint: string; value: Platform[] }[] = [
  {
    label: 'Android e iOS',
    hint: 'Cada TC recebe um resultado para cada plataforma.',
    value: BOTH,
  },
  { label: 'Só Android', hint: 'Um resultado por TC.', value: ['android'] },
  { label: 'Só iOS', hint: 'Um resultado por TC.', value: ['ios'] },
];

/** Inicia uma execução de um plano. Quem cria decide em quais plataformas ela será feita. */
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
  const [platforms, setPlatforms] = useState(BOTH);

  const plan = plans.find((p) => p.id === selectedPlan);
  const create = useMutation({
    mutationFn: () =>
      api.post<Run>('/api/runs', {
        planId: selectedPlan,
        name: name.trim() || `${plan?.name ?? 'Execução'} ${buildVersion}`.trim(),
        buildVersion,
        platforms,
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
          <legend>Onde vai ser testado</legend>
          {PLATFORM_CHOICES.map(({ label, hint, value }) => (
            <label key={label} className="radio">
              <input
                type="radio"
                name="platforms"
                checked={platforms === value}
                onChange={() => setPlatforms(value)}
              />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
            </label>
          ))}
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
