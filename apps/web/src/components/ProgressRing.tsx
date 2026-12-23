import type { RunProgress } from '@test-hub/shared';
import { STATUS_ORDER, statusLabel } from '../labels';

const RADIUS = 44;
const LENGTH = 2 * Math.PI * RADIUS;
/** Respiro entre os trechos, para os status não se confundirem. */
const GAP = 2.4;

/** Anel com um trecho por status. O que falta executar é o próprio trilho do anel. */
export function ProgressRing({ progress }: { progress: RunProgress }) {
  const { counts, total, done, percent } = progress;
  const present = STATUS_ORDER.filter((s) => s !== 'not_executed' && counts[s] > 0);
  const gap = present.length > 1 || counts.not_executed > 0 ? GAP : 0;
  let start = 0;

  return (
    <div
      className="ring"
      role="img"
      aria-label={`${done} de ${total} resultados cumpridos. ${STATUS_ORDER.filter(
        (s) => counts[s] > 0,
      )
        .map((s) => `${statusLabel[s]}: ${counts[s]}`)
        .join(', ')}`}
    >
      <svg viewBox="0 0 100 100">
        <circle className="ring-track" cx="50" cy="50" r={RADIUS} />
        {present.map((status) => {
          const size = (counts[status] / total) * LENGTH;
          const offset = start;
          start += size;
          return (
            <circle
              key={status}
              className={`ring-part part-${status}`}
              cx="50"
              cy="50"
              r={RADIUS}
              strokeDasharray={`${Math.max(size - gap, 0.8)} ${LENGTH}`}
              strokeDashoffset={-offset}
            >
              <title>{`${statusLabel[status]}: ${counts[status]}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="ring-label">
        <strong>{percent}%</strong>
        <span>
          {done} de {total}
        </span>
      </div>
    </div>
  );
}
