import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db';
import { EventHub } from './events';
import { seedDemo } from './seed';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const dbPath = process.env.DB_PATH ?? `${repoRoot}data/test-hub.db`;

mkdirSync(dirname(dbPath), { recursive: true });
const db = openDb(dbPath);
seedDemo(db, new EventHub());
console.log(`Dados de exemplo gravados em ${dbPath} (se o banco estava vazio).`);
