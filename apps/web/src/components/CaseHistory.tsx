import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CASE_HISTORY_VERSIONS, type CaseVersionHistory } from '@test-hub/shared';
import { api } from '../api';
import { formatDateTime } from '../labels';
import { ErrorNote, PlatformBadge, StatusBadge } from './ui';

/** Resultados de um TC nas últimas versões. `currentRunId` destaca a execução aberta na tela. */
export function CaseHistory({ caseId, currentRunId }: { caseId: number; currentRunId?: number }) {
  const { data, error } = useQuery({
    queryKey: ['case-history', caseId],
    queryFn: () => api.get<CaseVersionHistory[]>(`/api/cases/${caseId}/history`),
  });

  return (
    <section className="case-history">
      <strong>Últimas {CASE_HISTORY_VERSIONS} versões</strong>
      <ErrorNote error={error} />
      {data?.length === 0 && (
        <p className="muted small">Este TC ainda não tem resultado em nenhuma versão.</p>
      )}
      {data && data.length > 0 && (
        <ol>
          {data.map(({ version, results }) => (
            <li key={`${version}-${results[0]?.runId}`}>
              <span className="case-history-version">
                {version}
                {results.some((r) => r.runId === currentRunId) && (
                  <span className="muted small"> (esta execução)</span>
                )}
              </span>
              <div>
                {results.map((r) => (
                  <div key={r.platform} className="case-history-result">
                    <PlatformBadge platform={r.platform} />
                    <StatusBadge status={r.status} />
                    <span className="muted small">
                      {r.executedBy?.name ?? '—'} · {formatDateTime(r.executedAt)} ·{' '}
                      <Link to={`/live/${r.runId}`} target="_blank">
                        {r.runName}
                      </Link>
                    </span>
                    {(r.bugRef || r.notes) && (
                      <p className="small">
                        {r.bugRef && <strong>{r.bugRef}</strong>}
                        {r.bugRef && r.notes && ' · '}
                        {r.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
