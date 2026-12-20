import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import { openDb } from './db';
import { seedDemo } from './seed';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const dbPath = process.env.DB_PATH ?? `${repoRoot}data/test-hub.db`;
const webDist = process.env.WEB_DIST ?? `${repoRoot}apps/web/dist`;
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

mkdirSync(dirname(dbPath), { recursive: true });
const db = openDb(dbPath);
const { app, hub } = buildApp({ db, webDist, logger: true });

// Na DEMO, um banco vazio recebe dados de exemplo. Use SEED_DEMO=false para desligar.
if (process.env.SEED_DEMO !== 'false') seedDemo(db, hub);

app.listen({ port, host }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
