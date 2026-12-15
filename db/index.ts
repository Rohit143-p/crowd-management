import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { runBootstrapIfNeeded } from './bootstrap';
import * as schema from './schema';

const { Pool } = pg;

let cachedPool: pg.Pool | null = null;
let cachedDb: NodePgDatabase<typeof schema> | null = null;
let readyPromise: Promise<void> | null = null;

export function getDatabaseUrl(): string {
  const fromNetlify =
    typeof Netlify !== 'undefined' && Netlify?.env
      ? Netlify.env.get('DATABASE_URL') || Netlify.env.get('NETLIFY_DB_URL')
      : undefined;

  return (
    fromNetlify ||
    process.env['DATABASE_URL'] ||
    process.env['NETLIFY_DB_URL'] ||
    ''
  ).trim();
}

function getOrCreatePool(): pg.Pool {
  if (cachedPool) {
    return cachedPool;
  }
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.');
  }
  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  cachedPool = new Pool({
    connectionString,
    max: 5,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  return cachedPool;
}

export const db: NodePgDatabase<typeof schema> = new Proxy(
  {} as NodePgDatabase<typeof schema>,
  {
    get(_target, prop, receiver) {
      if (!cachedDb) {
        cachedDb = drizzle({ client: getOrCreatePool(), schema });
      }
      return Reflect.get(cachedDb, prop, receiver);
    },
  },
);

export async function ensureDatabaseReady(): Promise<void> {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured in environment variables.');
  }
  if (!readyPromise) {
    readyPromise = runBootstrapIfNeeded(getOrCreatePool()).catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
}

export * from './schema';
