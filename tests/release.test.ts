import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../src/server/app.js';
import { migrate } from '../src/server/db.js';
import { ALL_STEPS, completedSteps, statusOf, STEPS } from '../src/shared/releases.js';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

const db = new PGlite();
let server: Server;
let url: string;

before(async () => {
  await migrate(db);
  server = createApp(db).listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/graphql`;
});

after(async () => {
  if (server?.listening) await new Promise<void>(resolve => server.close(() => resolve()));
  await db.close();
});

async function call(query: string, variables: object = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  assert.equal(response.status, 200);
  return response.json();
}

test('status derives from completed steps and supports reversal', () => {
  assert.equal(statusOf(0), 'planned');
  assert.equal(statusOf(1), 'ongoing');
  assert.equal(statusOf(ALL_STEPS), 'done');
  assert.equal(statusOf(ALL_STEPS & ~(1 << 2)), 'ongoing');
  assert.deepEqual(completedSteps(5), [0, 2]);
});

test('GraphQL create, list, status changes, update notes and delete', async () => {
  const created = await call('mutation { createRelease(input: {name:"Release 1", date:"2026-12-27T12:00:00Z"}) { id name status completedSteps additionalInfo } }');
  assert.equal(created.errors, undefined);
  const release = created.data.createRelease;
  assert.equal(release.status, 'planned');
  assert.deepEqual(release.completedSteps, []);
  const listed = await call('query { releases { id } steps }');
  assert.equal(listed.data.releases[0].id, release.id);
  assert.equal(listed.data.steps.length, STEPS.length);
  const toggle = 'mutation($id:ID!, $step:Int!, $completed:Boolean!) { setStep(id:$id, step:$step, completed:$completed) { status completedSteps } }';
  for (let step = 0; step < STEPS.length; step++) {
    const result = await call(toggle, { id: release.id, step, completed: true });
    assert.equal(result.data.setStep.status, step === STEPS.length - 1 ? 'done' : 'ongoing');
  }
  const uncheck = await call(toggle, { id: release.id, step: 0, completed: false });
  assert.equal(uncheck.data.setStep.status, 'ongoing');
  const invalid = await call(toggle, { id: release.id, step: 99, completed: true });
  assert.equal(invalid.errors[0].extensions.code, 'BAD_USER_INPUT');
  const notes = await call('mutation($id:ID!) { updateAdditionalInfo(id:$id, additionalInfo:"Ready for QA") { additionalInfo } }', { id: release.id });
  assert.equal(notes.data.updateAdditionalInfo.additionalInfo, 'Ready for QA');
  const deleted = await call('mutation($id:ID!) { deleteRelease(id:$id) }', { id: release.id });
  assert.equal(deleted.data.deleteRelease, true);
  const end = await call('query { releases { id } }');
  assert.deepEqual(end.data.releases, []);
});

test('invalid release names are rejected', async () => {
  const result = await call('mutation { createRelease(input:{name:" ",date:"2026-12-27T12:00:00Z"}) { id } }');
  assert.equal(result.errors[0].extensions.code, 'BAD_USER_INPUT');
});

test('parallel step updates preserve both changes', async () => {
  const created = await call('mutation { createRelease(input:{name:"Concurrent",date:"2026-12-27T12:00:00Z"}) { id } }');
  const id = created.data.createRelease.id;
  const mutation = 'mutation($id: ID!, $step: Int!) { setStep(id: $id, step: $step, completed:true) { id } }';
  await Promise.all([call(mutation, { id, step: 0 }), call(mutation, { id, step: 1 })]);
  const result = await call('query($id:ID!) { release(id:$id) { completedSteps } }', { id });
  assert.deepEqual(result.data.release.completedSteps, [0, 1]);
});
