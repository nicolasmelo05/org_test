import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { exec, openDb } from '../src/db';

export interface TestEnv {
  app: FastifyInstance;
  admin: number;
  tester: number;
  viewer: number;
  call: <T = any>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    options?: { as?: number; body?: unknown },
  ) => Promise<{ status: number; json: T }>;
}

export function setup(): TestEnv {
  const db = openDb();
  const add = (name: string, role: string) =>
    Number(exec(db, 'INSERT INTO users (name, role) VALUES (?, ?)', name, role).lastInsertRowid);
  const admin = add('Admin', 'admin');
  const tester = add('Testador', 'tester');
  const viewer = add('Espectador', 'viewer');
  const { app } = buildApp({ db });

  const call: TestEnv['call'] = async (method, url, options = {}) => {
    const response = await app.inject({
      method,
      url,
      headers: options.as ? { 'x-user-id': String(options.as) } : {},
      ...(options.body !== undefined ? { payload: options.body as object } : {}),
    });
    const text = response.body;
    return { status: response.statusCode, json: text ? JSON.parse(text) : null };
  };

  return { app, admin, tester, viewer, call };
}
