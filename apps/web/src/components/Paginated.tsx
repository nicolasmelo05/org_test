import { useRef, useState, type ReactNode } from 'react';

export const PAGE_SIZE = 15;

/**
 * Mostra uma lista em páginas de até 15 linhas. `resetKey` volta para a primeira página
 * quando muda (por exemplo, ao trocar um filtro).
 */
export function Paginated<T>({
  items,
  resetKey = '',
  children,
}: {
  items: T[];
  resetKey?: string;
  children: (rows: T[]) => ReactNode;
}) {
  const top = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  // A lista pode encolher (item removido, filtro por status): nunca passa da última página.
  const page = state.key === resetKey ? Math.min(state.page, pages) : 1;
  const start = (page - 1) * PAGE_SIZE;

  const go = (next: number) => {
    setState({ key: resetKey, page: next });
    if ((top.current?.getBoundingClientRect().top ?? 0) < 0) top.current?.scrollIntoView();
  };

  return (
    <div ref={top} className="paginated">
      {children(items.slice(start, start + PAGE_SIZE))}
      {pages > 1 && (
        <nav className="pager" aria-label="Paginação">
          <span className="muted small">
            {start + 1}–{Math.min(start + PAGE_SIZE, items.length)} de {items.length}
          </span>
          <span className="spacer" />
          <button
            type="button"
            className="btn btn-small"
            disabled={page === 1}
            onClick={() => go(page - 1)}
          >
            Anterior
          </button>
          <span className="small">
            Página {page} de {pages}
          </span>
          <button
            type="button"
            className="btn btn-small"
            disabled={page === pages}
            onClick={() => go(page + 1)}
          >
            Próxima
          </button>
        </nav>
      )}
    </div>
  );
}
