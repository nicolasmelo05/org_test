import type { RunItem } from '@test-hub/shared';
import { platformLabel } from '../labels';

/** Quem está com um TC em andamento neste momento. */
export function TestingNow({ items }: { items: RunItem[] }) {
  if (items.length === 0) return <p className="muted small">Ninguém testando neste momento.</p>;
  return (
    <ul className="now">
      {items.map((item) => (
        <li key={item.id}>
          <span className="avatar">{(item.executedBy?.name ?? '?').slice(0, 1)}</span>
          <span className="now-text">
            <strong>{item.executedBy?.name ?? 'Alguém'}</strong>
            <span>
              {item.snapshot.code} {item.snapshot.title}
            </span>
          </span>
          <span className="now-platform">{platformLabel[item.platform]}</span>
        </li>
      ))}
    </ul>
  );
}
