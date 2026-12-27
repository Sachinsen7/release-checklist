import express from 'express';
import { graphql, GraphQLError } from 'graphql';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRepository, type Database, type QueryMode } from './repository.js';
import { createRoot, schema } from './graphql.js';

export function createApp(db: Database, mode: QueryMode = 'optimized') {
  const app = express();
  const rootValue = createRoot(createRepository(db, mode));
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', mode });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.post('/graphql', async (req, res) => {
    const { query, variables, operationName } = req.body ?? {};
    if (typeof query !== 'string') {
      res.status(400).json({ errors: [{ message: 'GraphQL query is required.' }] });
      return;
    }
    const result = await graphql({ schema, source: query, rootValue, variableValues: variables, operationName });
    const errors = result.errors?.map(error => {
      if (!error.originalError || error.originalError instanceof GraphQLError) return error;
      console.error(error.originalError);
      return { message: 'Internal server error.', extensions: { code: 'INTERNAL_SERVER_ERROR' } };
    });
    res.json({ ...result, ...(errors ? { errors } : {}) });
  });

  app.get('/graphql', (_req, res) => {
    res.status(405).set('Allow', 'POST').json({ errors: [{ message: 'Use POST /graphql.' }] });
  });

  const dist = resolve('dist');
  if (existsSync(dist)) app.use(express.static(dist));
  return app;
}
