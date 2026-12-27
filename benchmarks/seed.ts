import { createPool, migrate } from '../src/server/db.js';

const pool = createPool();
const count = Number(process.env.BENCHMARK_ROWS ?? 50);
if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error('BENCHMARK_ROWS must be 1–1000.');
try {
  await migrate(pool);
  await pool.query("DELETE FROM releases WHERE name LIKE '[benchmark] %'");
  await pool.query(`INSERT INTO releases (name,date,additional_info,completed_mask)
    SELECT '[benchmark] Release ' || n, now() - n * interval '1 day', 'Benchmark data', n % 256
    FROM generate_series(1, $1::integer) AS n`, [count]);
  console.log(`Seeded ${count} benchmark releases.`);
} finally {
  await pool.end();
}
