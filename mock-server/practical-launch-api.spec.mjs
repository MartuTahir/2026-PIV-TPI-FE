import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import {
  PROVISIONING_MS,
  SLOW_START_MS,
  registerPracticalLaunchMock,
} from './practical-launch-api.mjs';

test('launch fixtures require a session and expose preview states without a real backend', async () => {
  const app = express();
  registerPracticalLaunchMock(app, (req, res) => {
    if (req.headers.cookie === 'preview=1') return true;
    res.sendStatus(401);
    return false;
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/practical-challenge`;
  const request = (path, method = 'GET') =>
    fetch(`${base}${path}`, { method, headers: { cookie: 'preview=1' } });
  try {
    assert.equal((await fetch(`${base}/attempts/demo-launch`)).status, 401);
    assert.equal((await fetch(`${base}/attempts/demo-launch/inline`)).status, 401);
    const inlineProbe = await request('/attempts/demo-launch/inline');
    assert.equal(inlineProbe.status, 409);
    assert.equal((await inlineProbe.json()).type.split('/').pop(), 'not-inline-attempt');
    const code = await (
      await request('/assessment/attempts/demo-launch/pairing-codes', 'POST')
    ).json();
    assert.match(code.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(new URL(code.launchUri).searchParams.get('code'), code.code);
    assert.ok(Date.parse(code.expiresAt) > Date.now());
    assert.match(code.desktopImageRef, /@sha256:[a-f0-9]{64}$/);
    for (const key of ['windows_launch_command', 'unix_launch_command']) {
      assert.match(code[key], /^(irm|curl) .*https:\/\/preview\.invalid\//);
      assert.ok(code[key].includes(code.code));
    }
    const expired = await (
      await request('/assessment/attempts/demo-expired/pairing-codes', 'POST')
    ).json();
    assert.ok(expired.windows_launch_command && expired.unix_launch_command);
    const noShort = await (
      await request('/assessment/attempts/demo-no-short/pairing-codes', 'POST')
    ).json();
    assert.equal(noShort.code, code.code);
    assert.ok(!('windows_launch_command' in noShort));
    assert.ok(!('unix_launch_command' in noShort));
    const connected = await (
      await request('/assessment/attempts/demo-connected/session-status')
    ).json();
    assert.equal(connected.connection, 'ONLINE');
    const closed = await (await request('/assessment/attempts/demo-closed/session-status')).json();
    assert.equal(closed.closeReason, 'SUBMIT');
    assert.equal(
      (await request('/assessment/attempts/demo-error/pairing-codes', 'POST')).status,
      503,
    );
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('start flow fixtures: slow start, repository states and refusals', async t => {
  const app = express();
  registerPracticalLaunchMock(app, () => true);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}/api`;
  const status = async id =>
    (await fetch(`${origin}/practical-challenge/assessment/attempts/${id}/session-status`)).json();
  const start = challenge =>
    fetch(`${origin}/engine-challenge/challenges/${challenge}/intentos`, { method: 'POST' });
  try {
    const gate = await (await fetch(`${origin}/roadmap/courses/c/nodes/n/eligibility`)).json();
    assert.equal(gate.data.eligible, true);

    const startedAt = Date.now();
    const slow = await start('demo-slow');
    assert.equal(slow.status, 201);
    assert.ok(Date.now() - startedAt >= SLOW_START_MS - 100, 'the start is slow');
    assert.deepEqual(await slow.json(), {
      attempt_id: 'demo-provisioning',
      challenge_id: 'demo-slow',
      status: 'STARTED',
    });
    assert.equal((await (await start('demo-slow-failed')).json()).attempt_id, 'demo-failed');
    assert.equal((await (await start('demo-slow-no-fields')).json()).attempt_id, 'demo-launch');
    assert.equal((await start('demo-exhausted')).status, 409);
    assert.equal((await start('demo-unavailable')).status, 503);

    assert.equal((await status('demo-provisioning')).workspace_status, 'PROVISIONING');
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + PROVISIONING_MS + 1 });
    assert.equal((await status('demo-provisioning')).workspace_status, 'READY');
    assert.equal((await status('demo-failed')).workspace_status, 'FAILED');
    assert.equal((await status('demo-null')).workspace_status, null);
    assert.ok(!('workspace_status' in (await status('demo-launch'))));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
