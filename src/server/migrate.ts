import { createPool, migrate } from './db';

const pool = createPool();
try {
  await migrate(pool);
  console.log('Database schema ready.');
} finally {
  await pool.end();
}
