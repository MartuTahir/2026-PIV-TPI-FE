import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { DEFAULT_MOCK_PORT, resolveMockPort } from './mock-port.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('resolveMockPort accepts both preview env names, preferring MOCK_SERVER_PORT', () => {
  assert.equal(resolveMockPort({}), DEFAULT_MOCK_PORT);
  assert.equal(DEFAULT_MOCK_PORT, 8001);
  assert.equal(resolveMockPort({ MOCK_SERVER_PORT: '8302' }), 8302);
  assert.equal(resolveMockPort({ MOCK_AUTH_PORT: '8303' }), 8303);
  assert.equal(resolveMockPort({ MOCK_SERVER_PORT: '8302', MOCK_AUTH_PORT: '8303' }), 8302);
  assert.equal(resolveMockPort({ MOCK_SERVER_PORT: '' }), DEFAULT_MOCK_PORT);
  assert.equal(resolveMockPort({ MOCK_AUTH_PORT: 'not-a-port' }), DEFAULT_MOCK_PORT);
});

/** A port nothing listens on right now, so the spawned mock never collides with a preview. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => resolve(address.port));
    });
  });
}

/**
 * Starts the real mock server with one env name and waits for its `running at` line, so the port
 * the process actually listened on is the assertion (not the expression read back).
 * @param env extra environment of the child
 * @returns the listening port and a stop function
 */
function startMock(env) {
  const child = spawn(process.execPath, [path.join(__dirname, 'server.mjs')], {
    env: { ...process.env, PRACTICAL_LAUNCH_MOCK: '1', ...env },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const port = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('the mock did not start in 15 s')), 15_000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      const match = /running at http:\/\/localhost:(\d+)/.exec(chunk);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    child.once('exit', code => {
      clearTimeout(timer);
      reject(new Error(`the mock exited with ${code} before listening`));
    });
  });
  return { child, port };
}

test('the mock server honours both preview env names', async t => {
  for (const name of ['MOCK_SERVER_PORT', 'MOCK_AUTH_PORT']) {
    const wanted = await freePort();
    const { child, port } = startMock({ [name]: String(wanted) });
    try {
      assert.equal(await port, wanted, `${name} is honoured`);
      const terms = await fetch(`http://127.0.0.1:${wanted}/api/users/public/legal/terms`);
      assert.equal(terms.status, 200, `${name} serves the mock API on its port`);
    } finally {
      child.kill();
    }
  }
});
