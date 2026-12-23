import type { ResultStatus, StatusCounts } from '@test-hub/shared';
import { STATUS_ORDER, statusLabel } from '../labels';

/** Filtro por status que também serve de legenda do anel. Status sem resultado ficam de fora. */
export function StatusChips({
  counts,
  total,
  value,
  onChange,
}: {
  counts: StatusCounts;
  total: number;
  value: ResultStatus | '';
  onChange: (status: ResultStatus | '') => void;
}) {
  return (
    <div className="chips" role="group" aria-label="Filtrar por status">
      <button className="chip" aria-pressed={value === ''} onClick={() => onChange('')}>
        Todos <strong>{total}</strong>
      </button>
      {STATUS_ORDER.filter((s) => counts[s] > 0 || s === value).map((s) => (
        <button key={s} className="chip" aria-pressed={value === s} onClick={() => onChange(s)}>
          <span className={`dot part-${s}`} />
          {statusLabel[s]} <strong>{counts[s]}</strong>
        </button>
      ))}
    </div>
  );
}
