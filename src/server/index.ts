import { createApp } from './app';
import { createPool, migrate } from './db';

const pool = createPool();
const mode = process.env.QUERY_MODE === 'baseline' ? 'baseline' : 'optimized';
await migrate(pool);
const server = createApp(pool, mode).listen(Number(process.env.PORT ?? 4000), '0.0.0.0', () => {
  console.log(`Release Checklist API ready (${mode})`);
});

async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
