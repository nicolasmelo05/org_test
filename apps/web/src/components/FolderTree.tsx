import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Folder } from '@test-hub/shared';
import { api } from '../api';
import { useSession } from '../session';
import { PencilIcon, PlusIcon, TrashIcon } from './icons';

export function FolderTree({
  folders,
  selectedId,
  onSelect,
  totalCases,
}: {
  folders: Folder[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  totalCases: number;
}) {
  const queryClient = useQueryClient();
  const { canWrite, isAdmin } = useSession();
  const refresh = () => queryClient.invalidateQueries();

  const create = useMutation({
    mutationFn: (input: { name: string; parentId: number | null }) =>
      api.post('/api/folders', input),
    onSuccess: refresh,
  });
  const rename = useMutation({
    mutationFn: (input: { id: number; name: string }) =>
      api.patch(`/api/folders/${input.id}`, { name: input.name }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/api/folders/${id}`),
    onSuccess: (_data, id) => {
      if (id === selectedId) onSelect(null);
      return refresh();
    },
  });

  const addFolder = (parentId: number | null) => {
    const name = window.prompt(parentId ? 'Nome da subpasta:' : 'Nome da nova pasta:');
    if (name?.trim()) create.mutate({ name: name.trim(), parentId });
  };

  /** Total de TCs da pasta, incluindo as subpastas. */
  const subtotal = (id: number): number =>
    (folders.find((f) => f.id === id)?.caseCount ?? 0) +
    folders.filter((f) => f.parentId === id).reduce((sum, child) => sum + subtotal(child.id), 0);

  const renderLevel = (parentId: number | null) =>
    folders
      .filter((folder) => folder.parentId === parentId)
      .map((folder) => (
        <li key={folder.id}>
          <div className={`folder-row ${selectedId === folder.id ? 'selected' : ''}`}>
            <button className="folder-name" onClick={() => onSelect(folder.id)}>
              {folder.name} <span className="muted">{subtotal(folder.id)}</span>
            </button>
            {canWrite && (
              <span className="folder-actions">
                <button title="Nova subpasta" onClick={() => addFolder(folder.id)}>
                  <PlusIcon />
                </button>
                <button
                  title="Renomear"
                  onClick={() => {
                    const name = window.prompt('Novo nome:', folder.name);
                    if (name?.trim()) rename.mutate({ id: folder.id, name: name.trim() });
                  }}
                >
                  <PencilIcon />
                </button>
                {isAdmin && (
                  <button
                    title="Apagar pasta (as subpastas também)"
                    onClick={() => {
                      if (window.confirm(`Apagar a pasta "${folder.name}" e suas subpastas?`)) {
                        remove.mutate(folder.id);
                      }
                    }}
                  >
                    <TrashIcon />
                  </button>
                )}
              </span>
            )}
          </div>
          <ul>{renderLevel(folder.id)}</ul>
        </li>
      ));

  return (
    <aside className="folder-tree">
      <div className="folder-tree-head">
        <h3>Pastas</h3>
        {canWrite && (
          <button className="btn btn-small" onClick={() => addFolder(null)}>
            <PlusIcon /> Pasta
          </button>
        )}
      </div>
      <ul>
        <li>
          <div className={`folder-row ${selectedId === null ? 'selected' : ''}`}>
            <button className="folder-name" onClick={() => onSelect(null)}>
              Todos os TCs <span className="muted">{totalCases}</span>
            </button>
          </div>
        </li>
        {renderLevel(null)}
      </ul>
    </aside>
  );
}
