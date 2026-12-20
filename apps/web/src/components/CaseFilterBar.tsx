import { PLATFORMS, PRIORITIES } from '@test-hub/shared';
import { folderOptions, useFolders, useTags, type CaseFilter } from '../hooks';
import { platformLabel, priorityLabel } from '../labels';

/** Busca por ID e título, com filtros de pasta, tag, prioridade e plataforma. */
export function CaseFilterBar({
  filter,
  onChange,
  showFolder = true,
}: {
  filter: CaseFilter;
  onChange: (filter: CaseFilter) => void;
  showFolder?: boolean;
}) {
  const { data: tags = [] } = useTags();
  const { data: folders = [] } = useFolders();
  const set = (patch: Partial<CaseFilter>) => onChange({ ...filter, ...patch });

  return (
    <div className="filters">
      <input
        type="search"
        placeholder="Buscar por ID ou título…"
        value={filter.q}
        onChange={(event) => set({ q: event.target.value })}
      />
      {showFolder && (
        <select
          value={filter.folderId ?? ''}
          onChange={(event) =>
            set({ folderId: event.target.value ? Number(event.target.value) : null })
          }
        >
          <option value="">Todas as pastas</option>
          {folderOptions(folders).map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      <select
        value={filter.tagId ?? ''}
        onChange={(event) => set({ tagId: event.target.value ? Number(event.target.value) : null })}
      >
        <option value="">Todas as tags</option>
        {tags.map((tag) => (
          <option key={tag.id} value={tag.id}>
            {tag.name}
          </option>
        ))}
      </select>
      <select
        value={filter.priority}
        onChange={(event) => set({ priority: event.target.value as CaseFilter['priority'] })}
      >
        <option value="">Qualquer prioridade</option>
        {PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {priorityLabel[priority]}
          </option>
        ))}
      </select>
      <select
        value={filter.platform}
        onChange={(event) => set({ platform: event.target.value as CaseFilter['platform'] })}
      >
        <option value="">Qualquer plataforma</option>
        {PLATFORMS.filter((p) => p !== 'both').map((platform) => (
          <option key={platform} value={platform}>
            {platformLabel[platform]}
          </option>
        ))}
      </select>
    </div>
  );
}
