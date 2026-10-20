import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import express from 'express';

import { registerSandboxDryRunMock } from './sandbox-dry-run-api.mjs';

const SHA = 'a'.repeat(40);
const YAML = [
  'schemaVersion: 1',
  'profile: java21-junit',
  'suites:',
  '  - id: basicas',
  '    name: "Casos básicos"',
  '  - id: bordes',
  '    name: "Casos borde"',
  '',
].join('\n');

async function withMock(run) {
  const app = express();
  app.use(express.json());
  registerSandboxDryRunMock(app, {
    requireSession: (req, res) => {
      if (req.headers.cookie === 'preview=1') return { id: 'teacher' };
      res.sendStatus(401);
      return null;
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/sandbox/executions/dry-run`;
  const call = (path, init = {}) =>
    fetch(`${base}${path}`, {
      ...init,
      headers: { cookie: 'preview=1', 'content-type': 'application/json' },
    });
  const start = (gradingConfig = YAML) =>
    call('', {
      method: 'POST',
      body: JSON.stringify({
        grading_config: gradingConfig,
        source: { repo: 'org/solution', sha: SHA },
        tests: { repo: 'org/tests', sha: SHA, path: 'tests' },
      }),
    });
  try {
    await run({ base, call, start });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function runUntilTerminal(call, id) {
  const seen = [];
  for (let poll = 0; poll < 6; poll++) {
    const body = await (await call(`/${id}`)).json();
    seen.push(body);
    if (!['QUEUED', 'RUNNING'].includes(body.status)) break;
  }
  return seen;
}

test('dry-run endpoints require a session', async () => {
  await withMock(async ({ base }) => {
    assert.equal((await fetch(base, { method: 'POST' })).status, 401);
    assert.equal((await fetch(`${base}/any`)).status, 401);
  });
});

test('POST accepts the draft and answers the sha256 of the grading config', async () => {
  await withMock(async ({ start }) => {
    const response = await start();
    assert.equal(response.status, 202);
    const body = await response.json();
    assert.match(body.dry_run_id, /^[0-9a-f-]{36}$/);
    assert.equal(body.status, 'QUEUED');
    assert.equal(body.config_sha256, createHash('sha256').update(YAML, 'utf8').digest('hex'));
  });
});

test('POST rejects an empty config and a bad sha with a problem that names the field', async () => {
  await withMock(async ({ call, start }) => {
    const empty = await start('');
    assert.equal(empty.status, 400);
    assert.equal((await empty.json()).errors[0].field, 'grading_config');

    const badSha = await call('', {
      method: 'POST',
      body: JSON.stringify({
        grading_config: YAML,
        source: { repo: 'org/solution', sha: 'nope' },
        tests: { repo: 'org/tests', sha: SHA, path: 'tests' },
      }),
    });
    assert.equal(badSha.status, 400);
    assert.equal((await badSha.json()).errors[0].field, 'source.sha');
  });
});

test('GET goes QUEUED, RUNNING, COMPLETED by number of queries, with per-suite results', async () => {
  await withMock(async ({ call, start }) => {
    const { dry_run_id: id } = await (await start('# mock:partial\n' + YAML)).json();
    const seen = await runUntilTerminal(call, id);

    assert.deepEqual(
      seen.map(body => body.status),
      ['QUEUED', 'RUNNING', 'COMPLETED'],
    );
    const done = seen.at(-1);
    assert.deepEqual(done.score, { earned: 70, max: 100 });
    assert.equal(done.compilation.status, 'OK');
    assert.deepEqual(
      done.suites.map(suite => suite.id),
      ['basicas', 'bordes'],
    );
    assert.equal(
      done.suites.reduce((sum, suite) => sum + suite.score.earned, 0),
      70,
    );
    assert.equal(
      done.suites.reduce((sum, suite) => sum + suite.score.max, 0),
      100,
    );
    assert.ok(done.tests.every(test => 'class_name' in test && 'method_name' in test));
    assert.ok(done.tests.some(test => test.status === 'FAILED'));
    assert.ok(!('suites' in seen[0]) && !('score' in seen[0]));
  });
});

test('the full variant scores 100 of 100 and every test passes', async () => {
  await withMock(async ({ call, start }) => {
    const { dry_run_id: id } = await (await start('# mock:full\n' + YAML)).json();
    const done = (await runUntilTerminal(call, id)).at(-1);

    assert.deepEqual(done.score, { earned: 100, max: 100 });
    assert.ok(done.tests.every(test => test.status === 'PASSED'));
  });
});

test('the error variant ends INTERNAL_ERROR without score or detail', async () => {
  await withMock(async ({ call, start }) => {
    const { dry_run_id: id } = await (await start('# mock:error\n' + YAML)).json();
    const done = (await runUntilTerminal(call, id)).at(-1);

    assert.equal(done.status, 'INTERNAL_ERROR');
    assert.ok(!('score' in done) && !('suites' in done) && !('tests' in done));
  });
});

test('the rate-limit variant answers 429 with Retry-After', async () => {
  await withMock(async ({ start }) => {
    const response = await start('# mock:rate-limit\n' + YAML);
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('retry-after'), '30');
    assert.equal((await response.json()).retry_after_seconds, 30);
  });
});

test('GET of an unknown dry-run is a 404 problem', async () => {
  await withMock(async ({ call }) => {
    const response = await call('/00000000-0000-0000-0000-000000000000');
    assert.equal(response.status, 404);
  });
});
