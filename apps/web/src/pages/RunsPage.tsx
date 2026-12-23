import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RunSummary } from '@test-hub/shared';
import { api } from '../api';
import { NewRunModal } from '../components/NewRunModal';
import { Paginated } from '../components/Paginated';
import { Empty, RunPlatforms, StackedBar } from '../components/ui';
import { formatDateTime } from '../labels';
import { useSession } from '../session';

export function RunsPage() {
  const navigate = useNavigate();
  const { canWrite } = useSession();
  const [creating, setCreating] = useState(false);
  const { data: runs = [], isLoading } = useQuery({
    queryKey: ['runs'],
    queryFn: () => api.get<RunSummary[]>('/api/runs'),
  });

  return (
    <section className="panel">
      <div className="page-head">
        <h1>Execuções</h1>
        {canWrite && (
          <button className="btn btn-primary" onClick={() => setCreating(true)}>
            + Nova execução
          </button>
        )}
      </div>
      {isLoading ? (
        <Empty>Carregando…</Empty>
      ) : runs.length === 0 ? (
        <Empty>Nenhuma execução ainda. Inicie uma a partir de um plano.</Empty>
      ) : (
        <Paginated items={runs}>
          {(rows) => (
            <table className="table clickable">
              <thead>
                <tr>
                  <th>Execução</th>
                  <th>Plano</th>
                  <th>Build</th>
                  <th>Plataformas</th>
                  <th className="wide-col">Progresso</th>
                  <th>Situação</th>
                  <th>Início</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((run) => (
                  <tr key={run.id} onClick={() => navigate(`/runs/${run.id}`)}>
                    <td>
                      <strong>{run.name}</strong>
                      {run.createdBy && <div className="muted small">por {run.createdBy.name}</div>}
                    </td>
                    <td>{run.planName}</td>
                    <td className="mono">{run.buildVersion || '—'}</td>
                    <td>
                      <RunPlatforms platforms={run.platforms} />
                    </td>
                    <td>
                      <StackedBar counts={run.progress.counts} total={run.progress.total} />
                      <div className="muted small">
                        {run.progress.done} de {run.progress.total} resultados
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${run.status === 'open' ? 'st-in_progress' : 'st-passed'}`}
                      >
                        {run.status === 'open' ? 'Aberta' : 'Encerrada'}
                      </span>
                    </td>
                    <td className="muted">{formatDateTime(run.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Paginated>
      )}
      {creating && <NewRunModal onClose={() => setCreating(false)} />}
    </section>
  );
}
