import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerPracticalLaunchMock } from './practical-launch-api.mjs';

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
    const code = await (
      await request('/assessment/attempts/demo-launch/pairing-codes', 'POST')
    ).json();
    assert.match(code.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(new URL(code.launchUri).searchParams.get('code'), code.code);
    assert.ok(Date.parse(code.expiresAt) > Date.now());
    assert.match(code.desktopImageRef, /@sha256:[a-f0-9]{64}$/);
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
