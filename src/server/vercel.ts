import { createApp } from './app.js';
import { createPool, migrate } from './db.js';

let appPromise: Promise<ReturnType<typeof createApp>> | undefined;

async function initialize() {
  const pool = createPool();
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(7624721)');
      await migrate(client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return createApp(pool, process.env.QUERY_MODE === 'baseline' ? 'baseline' : 'optimized');
  } catch (error) {
    await pool.end();
    throw error;
  }
}

export function getApp() {
  appPromise ??= initialize().catch(error => {
    appPromise = undefined;
    throw error;
  });
  return appPromise;
}
