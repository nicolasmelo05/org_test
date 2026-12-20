import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db';
import type { EventHub } from '../events';

export interface Ctx {
  db: Db;
  hub: EventHub;
}

const positiveInt = z.coerce.number().int().positive();

/** Lê um parâmetro numérico da rota (ex.: `/cases/:id`). */
export function paramId(req: FastifyRequest, name = 'id'): number {
  return positiveInt.parse((req.params as Record<string, unknown>)[name]);
}

/** Aceita lista separada por vírgula na query string (ex.: `priority=highest,high`). */
export const csv = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value),
    z.array(item),
  );
