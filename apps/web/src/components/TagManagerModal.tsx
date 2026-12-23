import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api';
import { useTags } from '../hooks';
import { useSession } from '../session';
import { Paginated } from './Paginated';
import { Empty, ErrorNote, Modal } from './ui';

/** A lista de tags é viva: testadores e admin criam, renomeiam e removem quando quiserem. */
export function TagManagerModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { canWrite } = useSession();
  const { data: tags = [] } = useTags();
  const [name, setName] = useState('');
  const refresh = () => queryClient.invalidateQueries();

  const create = useMutation({
    mutationFn: (value: string) => api.post('/api/tags', { name: value }),
    onSuccess: () => {
      setName('');
      return refresh();
    },
  });
  const rename = useMutation({
    mutationFn: (input: { id: number; name: string }) =>
      api.patch(`/api/tags/${input.id}`, { name: input.name }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/api/tags/${id}`),
    onSuccess: refresh,
  });

  return (
    <Modal title="Gerenciar tags" onClose={onClose}>
      {canWrite && (
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) create.mutate(name.trim());
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova tag" />
          <button className="btn btn-primary" type="submit">
            Criar
          </button>
        </form>
      )}
      <ErrorNote error={create.error ?? rename.error ?? remove.error} />
      {tags.length === 0 ? (
        <Empty>Nenhuma tag ainda.</Empty>
      ) : (
        <Paginated items={tags}>
          {(rows) => (
            <table className="table">
              <thead>
                <tr>
                  <th>Tag</th>
                  <th>TCs</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((tag) => (
                  <tr key={tag.id}>
                    <td>
                      <span className="tag">{tag.name}</span>
                    </td>
                    <td>{tag.caseCount}</td>
                    <td className="row-actions">
                      {canWrite && (
                        <>
                          <button
                            className="btn btn-small"
                            onClick={() => {
                              const next = window.prompt('Novo nome da tag:', tag.name);
                              if (next?.trim()) rename.mutate({ id: tag.id, name: next.trim() });
                            }}
                          >
                            Renomear
                          </button>
                          <button
                            className="btn btn-small btn-danger"
                            onClick={() => {
                              if (window.confirm(`Remover a tag "${tag.name}" de todos os TCs?`)) {
                                remove.mutate(tag.id);
                              }
                            }}
                          >
                            Remover
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Paginated>
      )}
    </Modal>
  );
}
