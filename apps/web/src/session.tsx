import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@test-hub/shared';
import { api, getStoredUserId, storeUserId } from './api';

interface Session {
  users: User[];
  user: User | null;
  setUserId: (id: number) => void;
  canWrite: boolean;
  isAdmin: boolean;
}

const SessionContext = createContext<Session | null>(null);

/**
 * Sessão da DEMO: a pessoa escolhe quem é no topo da tela. O servidor usa essa escolha
 * para registrar quem executou cada teste e aplicar as permissões.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<User[]>('/api/users'),
  });
  const [userId, setUserIdState] = useState<number | null>(getStoredUserId());

  // Sem escolha válida, entra como o primeiro testador (ou o primeiro usuário).
  useEffect(() => {
    if (users.length === 0) return;
    if (!users.some((u) => u.id === userId)) {
      const fallback = users.find((u) => u.role === 'tester') ?? users[0];
      if (fallback) {
        storeUserId(fallback.id);
        setUserIdState(fallback.id);
      }
    }
  }, [users, userId]);

  const value = useMemo<Session>(() => {
    const user = users.find((u) => u.id === userId) ?? null;
    return {
      users,
      user,
      setUserId: (id) => {
        storeUserId(id);
        setUserIdState(id);
      },
      canWrite: user?.role === 'admin' || user?.role === 'tester',
      isAdmin: user?.role === 'admin',
    };
  }, [users, userId]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession fora do SessionProvider');
  return session;
}
