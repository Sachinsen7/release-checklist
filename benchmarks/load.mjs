import { performance } from 'node:perf_hooks';
import { writeFile } from 'node:fs/promises';

const endpoints = process.argv.slice(2);
if (!endpoints.length) endpoints.push('http://localhost:4000/graphql');
const stages = (process.env.CONCURRENCY ?? '1,5,10,20,40,60').split(',').map(Number);
const duration = Number(process.env.STAGE_SECONDS ?? 5) * 1000;
const timeout = Number(process.env.REQUEST_TIMEOUT_MS ?? 2000);
if (stages.some(n => !Number.isInteger(n) || n < 1 || n > 100) || duration < 1000 || duration > 30000 || timeout < 100 || timeout > 10000) throw new Error('Invalid benchmark settings.');
const payload = JSON.stringify({ query: 'query { releases { id name date status additionalInfo completedSteps } }' });

function percentile(values, fraction) {
  return values.length ? Math.round(values[Math.min(values.length - 1, Math.ceil(values.length * fraction) - 1)]) : null;
}

async function request(url) {
  const start = performance.now();
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload, signal: AbortSignal.timeout(timeout) });
    const body = await res.json();
    return { ok: res.ok && !body.errors?.length && Array.isArray(body.data?.releases), latency: performance.now() - start, timedOut: false };
  } catch (error) {
    return { ok: false, latency: performance.now() - start, timedOut: error.name === 'TimeoutError' };
  }
}

async function stage(url, users) {
  const results = [];
  const start = performance.now();
  await Promise.all(Array.from({ length: users }, async () => {
    while (performance.now() - start < duration) results.push(await request(url));
  }));
  const elapsed = (performance.now() - start) / 1000;
  const successful = results.filter(r => r.ok);
  const latencies = successful.map(r => r.latency).sort((a, b) => a - b);
  return {
    users,
    requests: results.length,
    successful: successful.length,
    failed: results.length - successful.length,
    timeouts: results.filter(r => r.timedOut).length,
    successRps: Number((successful.length / elapsed).toFixed(1)),
    errorPct: Number(((results.length - successful.length) / results.length * 100).toFixed(2)),
    p50Ms: percentile(latencies, .5),
    p95Ms: percentile(latencies, .95)
  };
}

const report = [];
for (const url of endpoints) {
  const warmup = await request(url);
  if (!warmup.ok) throw new Error(`API warm-up failed: ${url}`);
  console.log(`\nBenchmark: ${url}; ${duration / 1000}s per stage; deadline ${timeout}ms`);
  const rows = [];
  for (const users of stages) {
    const result = await stage(url, users);
    rows.push(result);
    console.table([result]);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  report.push({ url, durationMs: duration, timeoutMs: timeout, rows });
}
if (process.env.BENCHMARK_OUTPUT) await writeFile(process.env.BENCHMARK_OUTPUT, JSON.stringify(report, null, 2) + '\n');
