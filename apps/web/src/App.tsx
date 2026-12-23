import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ROLES } from '@test-hub/shared';
import { Brand } from './components/Brand';
import { roleLabel } from './labels';
import { CasesPage } from './pages/CasesPage';
import { LivePage } from './pages/LivePage';
import { LiveRunPage } from './pages/LiveRunPage';
import { PlanPage } from './pages/PlanPage';
import { PlansPage } from './pages/PlansPage';
import { RunPage } from './pages/RunPage';
import { RunsPage } from './pages/RunsPage';
import { useSession } from './session';

/** Mantém um canal SSE aberto; qualquer mudança no servidor atualiza as telas sem F5. */
function useLiveConnection(): boolean {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource('/api/events');
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = () => void queryClient.invalidateQueries();
    return () => source.close();
  }, [queryClient]);

  return connected;
}

export function App() {
  const connected = useLiveConnection();
  const { users, user, setUserId } = useSession();

  return (
    <div className="shell">
      <header className="topbar">
        <Brand />
        <nav>
          <NavLink to="/live">Painel ao vivo</NavLink>
          <NavLink to="/runs">Execuções</NavLink>
          <NavLink to="/plans">Planos</NavLink>
          <NavLink to="/cases">Casos de teste</NavLink>
        </nav>
        <div className="topbar-right">
          <span className={`live-pill ${connected ? 'on' : 'off'}`}>
            {connected ? 'Conectado' : 'Reconectando…'}
          </span>
          <label className="user-picker">
            Você é
            <select
              value={user?.id ?? ''}
              onChange={(event) => setUserId(Number(event.target.value))}
            >
              {ROLES.map((role) => (
                <optgroup key={role} label={roleLabel[role]}>
                  {users
                    .filter((u) => u.role === role)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<Navigate to="/live" replace />} />
          <Route path="/live" element={<LivePage />} />
          <Route path="/live/:id" element={<LiveRunPage />} />
          <Route path="/runs" element={<RunsPage />} />
          <Route path="/runs/:id" element={<RunPage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/plans/:id" element={<PlanPage />} />
          <Route path="/cases" element={<CasesPage />} />
          <Route path="*" element={<Navigate to="/live" replace />} />
        </Routes>
      </main>
    </div>
  );
}
