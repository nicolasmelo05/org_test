import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  CASE_STATUSES,
  PLATFORMS,
  PRIORITIES,
  caseInput,
  casePatch,
  folderInput,
  folderPatch,
  tagInput,
  type User,
} from '@test-hub/shared';
import { all } from '../db';
import { requireAdmin, requireWriter } from '../http';
import {
  createCase,
  createFolder,
  createTag,
  deleteCase,
  deleteFolder,
  deleteTag,
  duplicateCase,
  getCase,
  listCases,
  listFolders,
  listTags,
  renameTag,
  updateCase,
  updateFolder,
} from '../services/catalog';
import { csv, paramId, type Ctx } from './context';

const caseQuery = z.object({
  q: z.string().trim().optional(),
  folderId: z.coerce.number().int().positive().optional(),
  tagId: z.coerce.number().int().positive().optional(),
  priority: csv(z.enum(PRIORITIES)).optional(),
  platform: z.enum(PLATFORMS).optional(),
  status: csv(z.enum(CASE_STATUSES)).optional(),
});

export function catalogRoutes(app: FastifyInstance, { db }: Ctx): void {
  app.get('/api/users', async () => all<User>(db, 'SELECT id, name, role FROM users ORDER BY id'));

  // Pastas
  app.get('/api/folders', async () => listFolders(db));
  app.post('/api/folders', async (req, reply) => {
    requireWriter(db, req);
    return reply.code(201).send(createFolder(db, folderInput.parse(req.body)));
  });
  app.patch('/api/folders/:id', async (req, reply) => {
    requireWriter(db, req);
    const patch = folderPatch.parse(req.body);
    updateFolder(db, paramId(req), patch);
    return reply.code(204).send();
  });
  app.delete('/api/folders/:id', async (req, reply) => {
    requireAdmin(db, req);
    deleteFolder(db, paramId(req));
    return reply.code(204).send();
  });

  // Tags: testador e admin criam, renomeiam e removem a qualquer momento
  app.get('/api/tags', async () => listTags(db));
  app.post('/api/tags', async (req, reply) => {
    requireWriter(db, req);
    return reply.code(201).send(createTag(db, tagInput.parse(req.body).name));
  });
  app.patch('/api/tags/:id', async (req, reply) => {
    requireWriter(db, req);
    renameTag(db, paramId(req), tagInput.parse(req.body).name);
    return reply.code(204).send();
  });
  app.delete('/api/tags/:id', async (req, reply) => {
    requireWriter(db, req);
    deleteTag(db, paramId(req));
    return reply.code(204).send();
  });

  // Casos de teste
  app.get('/api/cases', async (req) => listCases(db, caseQuery.parse(req.query)));
  app.get('/api/cases/:id', async (req) => getCase(db, paramId(req)));
  app.post('/api/cases', async (req, reply) => {
    const user = requireWriter(db, req);
    return reply.code(201).send(createCase(db, caseInput.parse(req.body), user));
  });
  app.patch('/api/cases/:id', async (req) => {
    requireWriter(db, req);
    return updateCase(db, paramId(req), casePatch.parse(req.body));
  });
  app.post('/api/cases/:id/duplicate', async (req, reply) => {
    const user = requireWriter(db, req);
    return reply.code(201).send(duplicateCase(db, paramId(req), user));
  });
  app.delete('/api/cases/:id', async (req, reply) => {
    requireAdmin(db, req);
    deleteCase(db, paramId(req));
    return reply.code(204).send();
  });
}
