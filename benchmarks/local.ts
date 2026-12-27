import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../src/server/app.js';
import { migrate } from '../src/server/db.js';

const db = new PGlite();
await migrate(db);
await db.query(`INSERT INTO releases (name,date,additional_info,completed_mask)
  SELECT 'Release ' || n, now() - n * interval '1 day', 'Benchmark data', n % 256
  FROM generate_series(1, 50) AS n`);
const mode = process.env.QUERY_MODE === 'baseline' ? 'baseline' : 'optimized';
const server = createApp(db, mode).listen(4000, '127.0.0.1', () => console.log(`Local PostgreSQL engine: ${mode}`));
process.on('SIGTERM', () => server.close(async () => { await db.close(); process.exit(0); }));
