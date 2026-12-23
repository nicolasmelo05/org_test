import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  CASE_STATUSES,
  PLATFORMS,
  PRIORITIES,
  type CaseInput,
  type Tag,
  type TestCase,
} from '@test-hub/shared';
import { api } from '../api';
import { folderOptions, useFolders, useTags } from '../hooks';
import { caseStatusLabel, platformLabel, priorityLabel } from '../labels';
import { useSession } from '../session';
import { CaseHistory } from './CaseHistory';
import { ErrorNote, Modal } from './ui';

type Draft = Omit<CaseInput, 'tagIds'> & { tagIds: number[] };

const blank = (folderId: number | null): Draft => ({
  folderId,
  title: '',
  scenario: '',
  preconditions: '',
  steps: '',
  expected: '',
  priority: 'medium',
  platform: 'both',
  status: 'approved',
  tagIds: [],
});

/** Cadastro e edição de um TC. Sem `testCase`, cria um novo (o ID é gerado pelo sistema). */
export function CaseModal({
  testCase,
  defaultFolderId = null,
  onClose,
}: {
  testCase?: TestCase;
  defaultFolderId?: number | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { canWrite, isAdmin } = useSession();
  const { data: folders = [] } = useFolders();
  const { data: tags = [] } = useTags();
  const [draft, setDraft] = useState<Draft>(
    testCase
      ? {
          folderId: testCase.folderId,
          title: testCase.title,
          scenario: testCase.scenario,
          preconditions: testCase.preconditions,
          steps: testCase.steps,
          expected: testCase.expected,
          priority: testCase.priority,
          platform: testCase.platform,
          status: testCase.status,
          tagIds: testCase.tags.map((t) => t.id),
        }
      : blank(defaultFolderId),
  );
  const [newTag, setNewTag] = useState('');
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const done = () => {
    void queryClient.invalidateQueries();
    onClose();
  };

  const save = useMutation({
    mutationFn: () =>
      testCase ? api.patch(`/api/cases/${testCase.id}`, draft) : api.post('/api/cases', draft),
    onSuccess: done,
  });
  const duplicate = useMutation({
    mutationFn: () => api.post(`/api/cases/${testCase?.id}/duplicate`),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => api.del(`/api/cases/${testCase?.id}`),
    onSuccess: done,
  });
  const addTag = useMutation({
    mutationFn: (name: string) => api.post<Tag>('/api/tags', { name }),
    onSuccess: (tag) => {
      set({ tagIds: [...draft.tagIds, tag.id] });
      setNewTag('');
      void queryClient.invalidateQueries({ queryKey: ['tags'] });
    },
  });

  const toggleTag = (id: number) =>
    set({
      tagIds: draft.tagIds.includes(id)
        ? draft.tagIds.filter((t) => t !== id)
        : [...draft.tagIds, id],
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  const readOnly = !canWrite;
  const error = save.error ?? duplicate.error ?? remove.error ?? addTag.error;

  return (
    <Modal title={testCase ? `${testCase.code} · Editar TC` : 'Novo TC'} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <label>
          Título
          <input
            required
            value={draft.title}
            disabled={readOnly}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Nome curto que aparece nas listas"
          />
        </label>
        <label>
          Cenário
          <textarea
            rows={2}
            value={draft.scenario}
            disabled={readOnly}
            onChange={(e) => set({ scenario: e.target.value })}
          />
        </label>
        <label>
          Pré-condição
          <textarea
            rows={2}
            value={draft.preconditions}
            disabled={readOnly}
            onChange={(e) => set({ preconditions: e.target.value })}
          />
        </label>
        <label>
          O que precisa ser feito
          <textarea
            rows={4}
            value={draft.steps}
            disabled={readOnly}
            onChange={(e) => set({ steps: e.target.value })}
          />
        </label>
        <label>
          Resultado esperado
          <textarea
            rows={2}
            value={draft.expected}
            disabled={readOnly}
            onChange={(e) => set({ expected: e.target.value })}
          />
        </label>

        <div className="form-row">
          <label>
            Prioridade
            <select
              value={draft.priority}
              disabled={readOnly}
              onChange={(e) => set({ priority: e.target.value as Draft['priority'] })}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {priorityLabel[p]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Plataforma
            <select
              value={draft.platform}
              disabled={readOnly}
              onChange={(e) => set({ platform: e.target.value as Draft['platform'] })}
            >
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {platformLabel[p]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select
              value={draft.status}
              disabled={readOnly}
              onChange={(e) => set({ status: e.target.value as Draft['status'] })}
            >
              {CASE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {caseStatusLabel[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pasta
            <select
              value={draft.folderId ?? ''}
              disabled={readOnly}
              onChange={(e) => set({ folderId: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Sem pasta</option>
              {folderOptions(folders).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset disabled={readOnly}>
          <legend>Tags</legend>
          <div className="tag-picker">
            {tags.map((tag) => (
              <button
                type="button"
                key={tag.id}
                className={`tag tag-toggle ${draft.tagIds.includes(tag.id) ? 'on' : ''}`}
                onClick={() => toggleTag(tag.id)}
              >
                {tag.name}
              </button>
            ))}
            <span className="tag-new">
              <input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Nova tag"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (newTag.trim()) addTag.mutate(newTag.trim());
                  }
                }}
              />
            </span>
          </div>
        </fieldset>

        {testCase && <CaseHistory caseId={testCase.id} />}

        <ErrorNote error={error} />

        <footer className="form-actions">
          {testCase && canWrite && (
            <button type="button" className="btn" onClick={() => duplicate.mutate()}>
              Duplicar
            </button>
          )}
          {testCase && isAdmin && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm(`Apagar ${testCase.code}? Isso não pode ser desfeito.`))
                  remove.mutate();
              }}
            >
              Apagar
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            {readOnly ? 'Fechar' : 'Cancelar'}
          </button>
          {canWrite && (
            <button type="submit" className="btn btn-primary" disabled={save.isPending}>
              Salvar
            </button>
          )}
        </footer>
      </form>
    </Modal>
  );
}
