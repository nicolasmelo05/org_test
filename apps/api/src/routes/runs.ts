import type { FastifyInstance } from 'fastify';
import { itemPatch, runInput, type LiveEvent } from '@test-hub/shared';
import { requireAdmin, requireWriter } from '../http';
import {
  closeRun,
  createRun,
  deleteRun,
  getItemHistory,
  getRun,
  listRuns,
  getCaseHistory,
  liveBoard,
  updateItem,
} from '../services/runs';
import { paramId, type Ctx } from './context';

export function runRoutes(app: FastifyInstance, { db, hub }: Ctx): void {
  app.get('/api/runs', async () => listRuns(db));
  app.get('/api/runs/:id', async (req) => getRun(db, paramId(req)));

  app.post('/api/runs', async (req, reply) => {
    const user = requireWriter(db, req);
    return reply.code(201).send(createRun(db, runInput.parse(req.body), user, hub));
  });

  app.patch('/api/runs/:id/items/:itemId', async (req) => {
    const user = requireWriter(db, req);
    return updateItem(
      db,
      paramId(req),
      paramId(req, 'itemId'),
      itemPatch.parse(req.body),
      user,
      hub,
    );
  });

  app.get('/api/runs/:id/items/:itemId/history', async (req) =>
    getItemHistory(db, paramId(req), paramId(req, 'itemId')),
  );

  app.post('/api/runs/:id/close', async (req) => {
    requireWriter(db, req);
    return closeRun(db, paramId(req), hub);
  });

  app.delete('/api/runs/:id', async (req, reply) => {
    requireAdmin(db, req);
    deleteRun(db, paramId(req), hub);
    return reply.code(204).send();
  });

  // Painel ao vivo
  app.get('/api/cases/:id/history', async (req) => getCaseHistory(db, paramId(req)));
  app.get('/api/live', async () => liveBoard(db));

  // Canal de eventos (SSE): avisa a interface quando algo muda, sem recarregar a página.
  app.get('/api/events', (req, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    const send = (event: LiveEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`);
    const unsubscribe = hub.subscribe(send);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.raw.on('close', () => {
      clearInterval(ping);
      unsubscribe();
    });
  });
}
