import { useState } from 'react';
import type { TestCase } from '@test-hub/shared';
import { CaseFilterBar } from '../components/CaseFilterBar';
import { CaseModal } from '../components/CaseModal';
import { FolderTree } from '../components/FolderTree';
import { TagManagerModal } from '../components/TagManagerModal';
import { Paginated } from '../components/Paginated';
import { PlusIcon } from '../components/icons';
import { Empty, PriorityBadge, TagChips } from '../components/ui';
import { emptyFilter, folderPath, useCases, useFolders, type CaseFilter } from '../hooks';
import { caseStatusLabel } from '../labels';
import { useSession } from '../session';

export function CasesPage() {
  const { canWrite } = useSession();
  const [filter, setFilter] = useState<CaseFilter>(emptyFilter);
  const [editing, setEditing] = useState<TestCase | 'new' | null>(null);
  const [managingTags, setManagingTags] = useState(false);
  const { data: folders = [] } = useFolders();
  const { data: cases = [], isLoading } = useCases(filter);
  const { data: allCases = [] } = useCases(emptyFilter);

  return (
    <div className="wrap page split">
      <FolderTree
        folders={folders}
        selectedId={filter.folderId}
        onSelect={(folderId) => setFilter({ ...filter, folderId })}
        totalCases={allCases.length}
      />
      <section>
        <div className="page-head">
          <h1>Casos de teste</h1>
          <div className="actions">
            <button className="btn" onClick={() => setManagingTags(true)}>
              Tags
            </button>
            {canWrite && (
              <button className="btn btn-primary" onClick={() => setEditing('new')}>
                <PlusIcon /> Novo TC
              </button>
            )}
          </div>
        </div>
        <CaseFilterBar filter={filter} onChange={setFilter} showFolder={false} />

        {isLoading ? (
          <Empty>Carregando…</Empty>
        ) : cases.length === 0 ? (
          <Empty>Nenhum TC encontrado com esses filtros.</Empty>
        ) : (
          <Paginated items={cases} resetKey={JSON.stringify(filter)}>
            {(rows) => (
              <table className="table clickable">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Título</th>
                    <th>Prioridade</th>
                    <th>Tags</th>
                    <th>Pasta</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((testCase) => (
                    <tr key={testCase.id} onClick={() => setEditing(testCase)}>
                      <td className="mono">{testCase.code}</td>
                      <td>
                        {testCase.title}
                        {testCase.status !== 'approved' && (
                          <span className="muted">
                            {' '}
                            ({caseStatusLabel[testCase.status].toLowerCase()})
                          </span>
                        )}
                      </td>
                      <td>
                        <PriorityBadge priority={testCase.priority} />
                      </td>
                      <td>
                        <TagChips tags={testCase.tags} />
                      </td>
                      <td className="muted">{folderPath(folders, testCase.folderId) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Paginated>
        )}
      </section>

      {editing && (
        <CaseModal
          key={editing === 'new' ? 'new' : editing.id}
          {...(editing === 'new' ? { defaultFolderId: filter.folderId } : { testCase: editing })}
          onClose={() => setEditing(null)}
        />
      )}
      {managingTags && <TagManagerModal onClose={() => setManagingTags(false)} />}
    </div>
  );
}
