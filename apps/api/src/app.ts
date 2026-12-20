import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { Db } from './db';
import { EventHub } from './events';
import { HttpError } from './http';
import { catalogRoutes } from './routes/catalog';
import { planRoutes } from './routes/plans';
import { runRoutes } from './routes/runs';

export interface AppOptions {
  db: Db;
  hub?: EventHub;
  /** Pasta do build do front-end; se existir, a API também serve a interface. */
  webDist?: string;
  logger?: boolean;
}

export function buildApp({ db, hub = new EventHub(), webDist, logger = false }: AppOptions): {
  app: FastifyInstance;
  hub: EventHub;
} {
  const app = Fastify({ logger });

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'Dados inválidos.',
        issues: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    if (error instanceof HttpError) return reply.code(error.status).send({ error: error.message });
    app.log.error(error);
    return reply.code(500).send({ error: 'Erro interno.' });
  });

  // Toda alteração bem-sucedida avisa os clientes conectados para atualizarem as listas.
  app.addHook('onResponse', async (req, reply) => {
    if (req.method !== 'GET' && req.url.startsWith('/api/') && reply.statusCode < 400) {
      hub.publish({ type: 'data-changed' });
    }
  });

  app.get('/api/health', async () => ({ ok: true }));
  const ctx = { db, hub };
  catalogRoutes(app, ctx);
  planRoutes(app, ctx);
  runRoutes(app, ctx);

  if (webDist && existsSync(join(webDist, 'index.html'))) {
    void app.register(fastifyStatic, { root: webDist, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html');
      return reply.code(404).send({ error: 'Rota não encontrada.' });
    });
  }

  return { app, hub };
}
