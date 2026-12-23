import type { CaseSnapshot } from '@test-hub/shared';
import { TagChips } from './ui';

/** Texto do TC como estava quando a execução foi criada. */
export function CaseText({ snapshot }: { snapshot: CaseSnapshot }) {
  return (
    <div>
      {snapshot.scenario && (
        <p>
          <strong>Cenário</strong>
          <br />
          {snapshot.scenario}
        </p>
      )}
      {snapshot.preconditions && (
        <p>
          <strong>Pré-condição</strong>
          <br />
          {snapshot.preconditions}
        </p>
      )}
      <p>
        <strong>O que precisa ser feito</strong>
        <br />
        <span className="pre">{snapshot.steps || '—'}</span>
      </p>
      <p>
        <strong>Resultado esperado</strong>
        <br />
        {snapshot.expected || '—'}
      </p>
      <TagChips tags={snapshot.tags} />
    </div>
  );
}
