import type { FastifyInstance } from 'fastify';
import { planCasesInput, planInput, planPatch } from '@test-hub/shared';
import { requireAdmin, requireWriter } from '../http';
import {
  createPlan,
  deletePlan,
  getPlan,
  listPlans,
  replacePlanCases,
  updatePlan,
} from '../services/plans';
import { paramId, type Ctx } from './context';

export function planRoutes(app: FastifyInstance, { db }: Ctx): void {
  app.get('/api/plans', async () => listPlans(db));
  app.get('/api/plans/:id', async (req) => getPlan(db, paramId(req)));

  app.post('/api/plans', async (req, reply) => {
    requireWriter(db, req);
    return reply.code(201).send(createPlan(db, planInput.parse(req.body)));
  });

  app.patch('/api/plans/:id', async (req) => {
    requireWriter(db, req);
    return updatePlan(db, paramId(req), planPatch.parse(req.body));
  });

  // Substitui a lista de TCs do plano (adicionar, remover e reordenar).
  app.put('/api/plans/:id/cases', async (req) => {
    requireWriter(db, req);
    return replacePlanCases(db, paramId(req), planCasesInput.parse(req.body).caseIds);
  });

  app.delete('/api/plans/:id', async (req, reply) => {
    requireAdmin(db, req);
    deletePlan(db, paramId(req));
    return reply.code(204).send();
  });
}
