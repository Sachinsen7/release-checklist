import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';

export function createPool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.POOL_MAX ?? 10),
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
    idleTimeoutMillis: 30000
  });
}

export async function migrate(pool: { query: (sql: string) => Promise<unknown> }) {
  const sql = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8');
  for (const statement of sql.split(';').map(value => value.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
}
