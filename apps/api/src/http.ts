import type { FastifyRequest } from 'fastify';
import type { Role, User } from '@test-hub/shared';
import { get, type Db } from './db';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} não encontrado(a).`);

/**
 * Autenticação da DEMO: o usuário é informado no cabeçalho `x-user-id`.
 * Não é segura; serve para demonstrar as permissões (admin, testador, espectador).
 * Troque por login real (sessão/SSO) antes de usar fora da DEMO.
 */
export function currentUser(db: Db, req: FastifyRequest): User | undefined {
  const raw = req.headers['x-user-id'];
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(id) || id <= 0) return undefined;
  return get<User>(db, 'SELECT id, name, role FROM users WHERE id = ?', id);
}

const CAN_WRITE: Role[] = ['admin', 'tester'];

/** Exige usuário identificado com permissão de escrita (admin e testador). */
export function requireWriter(db: Db, req: FastifyRequest): User {
  const user = currentUser(db, req);
  if (!user) throw new HttpError(401, 'Identifique-se para continuar.');
  if (!CAN_WRITE.includes(user.role)) {
    throw new HttpError(403, 'O espectador só pode acompanhar, não alterar.');
  }
  return user;
}

/** Exige admin (apagar TCs, planos, execuções e pastas). */
export function requireAdmin(db: Db, req: FastifyRequest): User {
  const user = currentUser(db, req);
  if (!user) throw new HttpError(401, 'Identifique-se para continuar.');
  if (user.role !== 'admin') throw new HttpError(403, 'Apenas o admin pode apagar.');
  return user;
}
