import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Filter } from 'mongodb';
import type { NewRelease, Release } from '../shared/releases.ts';
import { releaseStore } from '../server/db.ts';
import { decide } from '../server/domain.ts';
import { startHarness } from './harness.ts';

const input: NewRelease = {
  title: 'Reporting patch',
  service: 'reports',
  version: 'v1.0.1',
  environment: 'Staging',
  owner: 'Riya',
  description: 'Fix the CSV timestamp formatting.',
  rollbackTrigger: 'New timestamps differ from the source data.',
  rollbackSteps: 'Redeploy v1.0.0 and verify a fresh export.',
  checks: [
    { label: 'CSV smoke test', owner: 'Riya', required: true },
    { label: 'Notify support', owner: 'Dev', required: false },
  ],
};

let harness: Awaited<ReturnType<typeof startHarness>>;
before(async () => { harness = await startHarness(); });
after(async () => { await harness?.close(); });

async function call(path = '', method = 'GET', body?: unknown) {
  const response = await fetch(harness.base + '/api/releases' + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: response.status === 204 ? await response.text() : await response.json(),
    location: response.headers.get('location') };
}

async function create(): Promise<Release> {
  const response = await call('', 'POST', input);
  assert.equal(response.status, 201);
  assert.equal(response.location, '/api/releases/' + response.body.id);
  assert.equal(response.body._id, undefined);
  return response.body;
}

const note = { actor: 'Riya', note: 'Decision recorded for the reporting patch.' };
const pass = { status: 'passed', evidence: 'Export matched the fixture.', actor: 'Riya' };

test('deletes an untouched release and validates IDs and confirmation bodies', async () => {
  const release = await create();
  const path = '/' + release.id;
  const confirmation = { revision: 0 };

  for (const invalid of ['bad%2Fid', '%ZZ', 'a'.repeat(65)]) {
    assert.equal((await call('/' + invalid, 'DELETE', confirmation)).status, 400);
  }
  for (const invalid of [undefined, {}, { revision: '0' }, { revision: 1 }, { revision: 0, extra: true }]) {
    assert.equal((await call(path, 'DELETE', invalid)).status, 400);
  }
  assert.equal((await call('/unknown-release', 'DELETE', confirmation)).status, 404);

  const deleted = await call(path, 'DELETE', confirmation);
  assert.equal(deleted.status, 204);
  assert.equal(deleted.body, '');
  assert.equal((await call(path)).status, 404);
  assert.equal((await call(path, 'DELETE', confirmation)).status, 404);
  const list = await call();
  assert.equal(list.body.items.some((item: Release) => item.id === release.id), false);
});

test('refuses deletion after a check edit or a decision and preserves history', async () => {
  const edited = await create();
  const held = await create();
  const updates = [
    await call('/' + edited.id + '/checks/' + edited.checks[0].id, 'PATCH', { ...pass, revision: 0 }),
    await call('/' + held.id + '/decisions', 'POST', { ...note, action: 'hold', revision: 0 }),
  ];
  for (const update of updates) {
    assert.equal(update.status, 200);
    const path = '/' + update.body.id;
    const deletion = await call(path, 'DELETE', { revision: 0 });
    assert.equal(deletion.status, 409);
    assert.equal(deletion.body.code, 'stale_release');
    assert.deepEqual((await call(path)).body, update.body);
  }
});

test('preserves the decision that wins immediately before the MongoDB delete', async (context) => {
  const release = await create();
  const path = '/' + release.id;
  const originalDelete = harness.collection.deleteOne.bind(harness.collection);
  const mock = context.mock.method(harness.collection, 'deleteOne', async (filter?: Filter<Release>) => {
    const decision = await call(path + '/decisions', 'POST', { ...note, action: 'hold', revision: 0 });
    assert.equal(decision.status, 200);
    return originalDelete(filter);
  });
  try {
    const deletion = await call(path, 'DELETE', { revision: 0 });
    assert.equal(deletion.status, 409);
    assert.equal(deletion.body.code, 'stale_release');
  } finally {
    mock.mock.restore();
  }
  assert.equal(mock.mock.callCount(), 1);
  const saved = (await call(path)).body as Release;
  assert.equal(saved.revision, 1);
  assert.equal(saved.status, 'on_hold');
  assert.deepEqual(saved.activity.map((event) => event.kind), ['hold', 'created']);
  assert.equal(saved.activity[0].detail, note.note);
});

test('validates release and evidence, and handles missing records and malformed JSON', async () => {
  assert.equal((await call('', 'POST', { ...input, title: '   ' })).status, 400);
  assert.equal((await call('', 'POST', { ...input, checks: [input.checks[1]] })).status, 400);
  assert.equal((await call('', 'POST', { ...input, checks: [input.checks[0], input.checks[0]] })).status, 400);
  assert.equal((await call('?page=0')).status, 400);
  assert.equal((await call('/missing')).status, 404);
  const release = await create();
  const checkPath = '/' + release.id + '/checks/';
  assert.equal((await call(checkPath + 'missing', 'PATCH', { ...pass, revision: 0 })).status, 404);
  assert.equal((await call(checkPath + release.checks[0].id, 'PATCH', { ...pass, evidence: ' ', revision: 0 })).status, 400);
  const malformed = await fetch(harness.base + '/api/releases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(malformed.status, 400);
});

test('supports no-go, resolution, go, and rollback with persisted evidence and history', async () => {
  const release = await create();
  const path = '/' + release.id;
  const checkPath = path + '/checks/' + release.checks[0].id;
  const decisionPath = path + '/decisions';

  const premature = await call(decisionPath, 'POST', { ...note, action: 'approve', revision: 0 });
  assert.equal(premature.status, 409);
  assert.equal(premature.body.code, 'checks_incomplete');
  assert.match(premature.body.message, /CSV smoke test/);
  assert.equal((await call(decisionPath, 'POST', { ...note, action: 'rollback', revision: 0 })).status, 409);

  const blocked = await call(checkPath, 'PATCH', { ...pass, status: 'blocked', evidence: 'Timestamp is wrong.', revision: 0 });
  assert.equal(blocked.status, 200);
  assert.equal((await call(decisionPath, 'POST', { ...note, action: 'approve', revision: 1 })).status, 409);
  const held = await call(decisionPath, 'POST', { ...note, action: 'hold', revision: 1 });
  assert.equal(held.status, 200);
  assert.equal(held.body.status, 'on_hold');

  const resolved = await call(checkPath, 'PATCH', { ...pass, revision: 2 });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.body.checks[1].status, 'pending');
  const approved = await call(decisionPath, 'POST', { ...note, action: 'approve', revision: 3 });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.status, 'approved');
  assert.equal((await call(checkPath, 'PATCH', { ...pass, status: 'blocked', revision: 4 })).status, 409);

  const rollback = await call(decisionPath, 'POST', { ...note, action: 'rollback', revision: 4 });
  assert.equal(rollback.status, 200);
  assert.equal(rollback.body.status, 'rolled_back');
  const saved = await call(path);
  assert.equal(saved.body.revision, 5);
  assert.equal(saved.body.checks[0].evidence, pass.evidence);
  assert.deepEqual(saved.body.activity.map((event: { kind: string }) => event.kind),
    ['rollback', 'approve', 'check', 'hold', 'check', 'created']);

  const list = await call();
  const summary = list.body.items.find((item: Release) => item.id === release.id);
  assert.equal(summary.status, 'rolled_back');
  assert.equal(summary.activity, undefined);
});

test('rejects stale revisions and keeps concurrent approval and check edits consistent', async () => {
  const release = await create();
  const path = '/' + release.id;
  const checkPath = path + '/checks/' + release.checks[0].id;
  const decisionPath = path + '/decisions';
  assert.equal((await call(checkPath, 'PATCH', { ...pass, revision: 0 })).status, 200);
  const stale = await call(decisionPath, 'POST', { ...note, action: 'approve', revision: 0 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 'stale_release');

  const results = await Promise.all([
    call(checkPath, 'PATCH', { ...pass, status: 'blocked', revision: 1 }),
    call(decisionPath, 'POST', { ...note, action: 'approve', revision: 1 }),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  const saved = (await call(path)).body as Release;
  assert.equal(saved.revision, 2);
  assert.equal(saved.activity.length, 3);
  assert.equal(saved.status === 'approved' ? 'passed' : 'blocked', saved.checks[0].status);
});

test('checks the MongoDB revision again after reading the approval snapshot', async (context) => {
  const release = await create();
  const passed = await call('/' + release.id + '/checks/' + release.checks[0].id, 'PATCH', { ...pass, revision: 0 });
  const store = releaseStore(harness.collection);
  const originalFind = harness.collection.findOne.bind(harness.collection);
  // Intercept one read so a conflicting MongoDB write lands before the approval write.
  const mock = context.mock.method(harness.collection, 'findOne', async () => {
    const snapshot = await originalFind({ id: release.id });
    await harness.collection.updateOne({ id: release.id, revision: 1 }, {
      $set: { 'checks.0.status': 'blocked' }, $inc: { revision: 1 },
    });
    return snapshot;
  });
  try {
    await assert.rejects(store.change(release.id, passed.body.revision, (current) =>
      decide(current, { ...note, action: 'approve' })), { code: 'stale_release' });
  } finally {
    mock.mock.restore();
  }
  const saved = (await call('/' + release.id)).body as Release;
  assert.equal(saved.status, 'reviewing');
  assert.equal(saved.checks[0].status, 'blocked');
  assert.equal(saved.activity.length, 2);
});
