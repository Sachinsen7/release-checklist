# Release Checklist

A single-page release management tool that tracks a fixed eight-step software release checklist. Releases are stored in PostgreSQL, and every application action goes through GraphQL.

**Live app:** https://release-checklist-two.vercel.app  
**Source:** https://github.com/Sachinsen7/release-checklist

## Getting started

### Docker

Requirements: Docker and Docker Compose.

```bash
docker compose up --build
```

Open http://localhost:4000. The UI and GraphQL API are served from the same application. PostgreSQL data persists in a named volume.

### Local development

Requirements: Node.js 22+ and PostgreSQL 16+.

```bash
npm ci
cp .env.example .env
docker compose up -d db
npm run migrate
npm run dev
```

Open http://localhost:5173. The API runs on port 4000; Vite proxies API requests. For a production-equivalent build, use `npm run build && npm start`. Run `npm test` for the automated tests.

## API

The only application API endpoint is **POST /graphql**. Send JSON with `query`, optional `variables`, and optional `operationName`.

| Endpoint | Purpose |
| --- | --- |
| GET / | React SPA |
| POST /graphql | GraphQL queries and mutations |
| GET /health | Database-backed health check |

| GraphQL operation | Returns | Description |
| --- | --- | --- |
| `releases` | `[Release!]!` | All releases, latest due date first |
| `release(id: ID!)` | `Release` | One release or null |
| `steps` | `[String!]!` | Eight fixed checklist labels |
| `createRelease(input: CreateReleaseInput!)` | `Release!` | Name, date, optional additional info |
| `setStep(id: ID!, step: Int!, completed: Boolean!)` | `Release!` | Set or clear a zero-based step |
| `updateAdditionalInfo(id: ID!, additionalInfo: String!)` | `Release!` | Replace the notes |
| `deleteRelease(id: ID!)` | `Boolean!` | Permanently remove a release |

A release exposes `id`, `name`, `date` (ISO 8601 UTC), `status`, `additionalInfo`, and `completedSteps` (zero-based indices). The API reports validation and missing resource errors through standard GraphQL errors.

Example:

```bash
curl -X POST http://localhost:4000/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"{ releases { id name date status additionalInfo completedSteps } steps }"}'
```

## Database schema

One table, `releases`:

| Column | Type | Constraints |
| --- | --- | --- |
| id | UUID | Primary key; generated UUID |
| name | VARCHAR(200) | Required, non-blank |
| date | TIMESTAMPTZ | Required |
| additional_info | VARCHAR(4000) | Default empty string |
| completed_mask | INTEGER | Default 0; check 0–255 |
| created_at | TIMESTAMPTZ | Default current timestamp |

Index: `releases_date_id_idx` on `(date DESC, id DESC)`. Schema creation is idempotent and runs at startup (also available via `npm run migrate`). See `db/schema.sql`.

## Design decisions

- **Architecture:** React and TypeScript with Vite; Node.js, Express and GraphQL; PostgreSQL using the official `pg` driver. A small repository isolates SQL from GraphQL and HTTP without unnecessary layers.
- **Single repository and deployment:** Express serves the built SPA and API on one origin, avoiding cross-origin configuration and managing two deployments. The development proxy preserves the same API URL.
- **Single model:** eight immutable checklist steps are shared constants; there is no steps table or users table. Each step corresponds to one bit in an integer column. A bitmask keeps persistence compact and supports atomic SQL updates.
- **Derived status:** no duplicated database status column. Zero bits means planned, all eight bits means done, otherwise ongoing. Status can move backwards when a step is unchecked.
- **Consistency:** step requests carry an explicit target state rather than a toggle. SQL uses atomic bitwise updates, so retries are idempotent and concurrent changes to distinct steps are not lost. Mutations return the authoritative release.
- **Validation:** required fields, valid datetime, UUID and step range checks, bounded notes, parameterized SQL and database constraints. Unexpected database errors are not returned to the client.
- **Dates:** stored as UTC-aware PostgreSQL timestamps and displayed in the browser's local timezone.
- **UX:** list table and separate checklist detail view, with a compact horizontally scrollable table on narrow screens. Clear labels, status and progress indicators, form validation, loading and error feedback, and a deletion confirmation. Filters aid navigation. Warm neutral surfaces, muted indigo accents, subtle shadows and active button feedback keep the simple UI tactile without extra visual decoration. No sign-in or user administration as requested.
- **State:** React owns the current view. A successful mutation replaces the affected release without refetching the entire list; controls are temporarily disabled while a mutation is pending so responses cannot overwrite newer local changes.
- **Tests:** Node's test runner executes GraphQL over HTTP against an embedded PostgreSQL engine (PGlite). It verifies the status transitions, create/list/update/delete flow, validation, and concurrent step changes. Production and Docker use PostgreSQL via pg.
- **Limits:** this is a shared, unauthenticated single-user demo, not a public multi-tenant production system. No private information belongs in an internet-accessible deployment. The list returns all rows as requested; pagination, query complexity limits, authentication and audit history would be future improvements for a larger system.
- **AI assistance:** ChatGPT generated and iterated on the implementation, tests and documentation. No performance results are assumed; measured results must be reported with their environment and workload.

## Deploy on Vercel with Neon

Import the GitHub repository into Vercel using the Vite framework preset. The included `vercel.json` configures two Node.js serverless handlers, rewrites the public API paths and serves the SPA from the static build output. In the Vercel project Storage tab, provision a Neon PostgreSQL database using an eligible free plan and connect it to the project. Set `DATABASE_URL` to the pooled connection string supplied by Neon (the integration can inject it automatically). Redeploy after connecting the database.

The serverless entry points reuse the same Express app and GraphQL repository as Docker. Each warm function instance reuses its connection pool; the default size is three in Vercel to limit connections across multiple instances. The schema is initialized once per warm instance under a PostgreSQL transaction advisory lock to prevent concurrent cold starts from racing migration statements. No credentials are committed to Git.

Set `QUERY_MODE=baseline` for the baseline deployment and `QUERY_MODE=optimized` for the final deployment, using the same hosted database and fixture. Redeploy after changing the mode. `GET /health` identifies the active query mode.

## Alternative: Deploy on Render

Create a GitHub repository and push this project. In Render, choose **New → Blueprint** and connect that repository. The included `render.yaml` declares the Docker web service and PostgreSQL database; Render injects the database connection string. Review the available instance plans and select a free plan if eligible. Once deployment finishes, open the generated HTTPS URL and verify `/health`, then send a GraphQL query as above using the deployed URL.

The real production service uses the hosted PostgreSQL database. Embedded PGlite is only a development/test and exploratory benchmark dependency.

## Performance experiment

The baseline implements a common N+1 query pattern: fetch the ordered IDs and then load each release individually. With 50 releases this executes 51 SQL queries for one list request. The optimized implementation issues one ordered SELECT for the identical GraphQL response. The connection pool and indexed ordering are kept constant across both modes.

To reproduce on your local Docker environment:

```bash
docker compose up -d db
npm run seed:benchmark
QUERY_MODE=baseline npm start
```

In another terminal:

```bash
CONCURRENCY=1,5,10,20,40,60 STAGE_SECONDS=5 BENCHMARK_OUTPUT=benchmarks/baseline.json npm run benchmark -- http://localhost:4000/graphql
```

Stop the baseline server. Start again with `QUERY_MODE=optimized npm start` and rerun against the same dataset, saving to `benchmarks/optimized.json`. The workload runs the same read-only GraphQL list query, keeping a constant number of concurrent virtual clients within each stage. A request is counted as failed if HTTP, GraphQL, network, or the configured client deadline fails. Report both failure rate and p95 latency; timeout is a client-deadline failure, not proof of an HTTP rejection.

For the hosted deployment, deploy baseline and optimized variants using the same instance type, same database dataset and same concurrency stages. Warm the service first to avoid mixing cold-start latency with steady state. Test only your own authorized deployment, keep the test bounded, and stop if the provider imposes limits. Use the real URLs in place of localhost. Do not reuse local capacity numbers as hosted capacity.

The script outputs requests, successful requests, failures, timeouts, success throughput, failure rate, median and p95 successful latency. The highest tested concurrency with acceptable latency and negligible failures is a measured lower bound, not a guaranteed maximum. For this comparison, use a 2-second client deadline and a 1% failed-request threshold; a p95 over 500 ms also indicates degradation.

## Preliminary local benchmark results

Measured against 50 seeded releases using PGlite, the embedded PostgreSQL engine, over HTTP on the same local machine. Each stage ran for three seconds with a two-second request deadline. The raw results are in the two `benchmarks/local-*.json` files. This is an exploratory comparison, not production capacity.

| Concurrent clients | Baseline p95 | Optimized p95 | Baseline failures | Optimized failures |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 39 ms | 6 ms | 0% | 0% |
| 5 | 278 ms | 19 ms | 0% | 0% |
| 10 | 425 ms | 55 ms | 0% | 0% |
| 20 | 926 ms | 104 ms | 0% | 0% |
| 40 | 971 ms | 198 ms | 0.61% | 0% |
| 60 | 1084 ms | 212 ms | 15.76% | 0.28% |

The baseline first exceeded the 500 ms p95 target at 20 concurrent clients and the 1% deadline-failure threshold at 60 clients. The optimized path stayed below both thresholds through the highest tested stage (60 clients). At 60 clients, successful throughput increased from 41.7 to 339.3 requests per second (~8.1×), and p95 latency declined by ~80%. All observed failures were client timeouts. The improvement is attributable to eliminating per-release database reads; absolute performance varies by hosting tier, dataset and hardware.

To repeat the exploratory run without Docker, execute `QUERY_MODE=baseline node --import tsx benchmarks/local.ts` and then the benchmark script in another terminal. Repeat with `QUERY_MODE=optimized`. Use hosted PostgreSQL for the final submission benchmark.

## Hosted verification

Vercel hosts the UI and GraphQL API; Neon hosts PostgreSQL. The baseline returned HTTP 200 with all 50 test releases in 6.52 seconds from the development network. The optimized deployment returned HTTP 200 with the same 50 releases in 3.83 seconds. Its health endpoint confirmed optimized mode. These are individual end-to-end requests, not statistically meaningful throughput measurements. The two-second baseline benchmark warm-up failed before a concurrent stage could run; this includes network and cold-start effects, so it cannot establish hosted server capacity. The local benchmark above remains a valid controlled comparison, not a hosted capacity claim.

## Submission checklist

- [x] List, create and delete releases
- [x] Check/uncheck fixed steps, derive status automatically
- [x] Update additional information
- [x] Responsive SPA with a simple interface
- [x] GraphQL queries and mutations
- [x] PostgreSQL schema and Docker configuration
- [x] Automated tests and local run instructions
- [x] Reproducible baseline and optimized implementation
- [x] Publish GitHub repository
- [x] Deploy and verify Vercel API, UI and Neon hosted PostgreSQL
- [ ] Run matching hosted benchmarks and record measured constraints
- [ ] Record personal screen-and-face demo and submit the form
