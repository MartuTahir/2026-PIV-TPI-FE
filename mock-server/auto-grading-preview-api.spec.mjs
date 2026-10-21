import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerAutoGradingPreviewMock } from './auto-grading-preview-api.mjs';

async function withMock(run) {
  const app = express();
  app.use(express.json());
  registerAutoGradingPreviewMock(app, {
    requireSession: (req, res) => {
      if (req.headers.cookie === 'preview=1') return { id: 'teacher' };
      res.sendStatus(401);
      return null;
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = path => fetch(`${origin}${path}`, { headers: { cookie: 'preview=1' } });
  try {
    await run({ origin, call });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

const CHALLENGE = '/api/practical-challenge/challenges/demo-auto-grading';

test('every endpoint requires a session', async () => {
  await withMock(async ({ origin }) => {
    const paths = [
      CHALLENGE,
      `${CHALLENGE}/template/files`,
      `${CHALLENGE}/content/status`,
      '/api/sandbox/grading/profiles',
      '/api/notifications/chat/unread',
      '/api/notifications/chat/channels',
    ];
    for (const path of paths) {
      assert.equal((await fetch(`${origin}${path}`)).status, 401, path);
    }
  });
});

test('the challenge detail has the fields of PracticalChallengeDetail and echoes any id', async () => {
  await withMock(async ({ call }) => {
    const demo = await (await call(CHALLENGE)).json();
    assert.equal(demo.id, 'demo-auto-grading');
    for (const key of ['title', 'statement', 'difficulty', 'type', 'language']) {
      assert.equal(typeof demo[key], 'string', key);
    }
    assert.match(demo.repository_url, /^https:\/\//);
    assert.match(demo.version_commit_sha, /^[0-9a-f]{40}$/);

    const other = await (await call('/api/practical-challenge/challenges/otro')).json();
    assert.equal(other.id, 'otro');
    assert.equal(other.title, demo.title);
  });
});

test('the template files are a bare array with a parseable grading.yml and Java tests', async () => {
  await withMock(async ({ call }) => {
    const files = await (await call(`${CHALLENGE}/template/files`)).json();
    assert.ok(Array.isArray(files));
    assert.ok(
      files.every(file => typeof file.path === 'string' && typeof file.content === 'string'),
    );

    const yaml = files.find(file => file.path === 'tests/grading.yml')?.content ?? '';
    assert.match(yaml, /^schemaVersion: 1$/m);
    assert.match(yaml, /^profile: java21-junit$/m);
    assert.match(yaml, /^suites:$/m);

    const tests = files.filter(
      file => file.path.startsWith('tests/src/test/java/') && file.path.endsWith('.java'),
    );
    assert.ok(tests.length >= 2);
    assert.ok(tests.every(file => file.content.includes('@Test')));
    assert.ok(files.some(file => file.path.startsWith('src/main/java/')));
    // Every class the grading.yml selects exists as a test file.
    for (const [, name] of yaml.matchAll(/^\s+- (com\.[\w.]+)$/gm)) {
      assert.ok(
        tests.some(file => file.path === `tests/src/test/java/${name.replaceAll('.', '/')}.java`),
        name,
      );
    }
  });
});

test('the content status reports a complete challenge', async () => {
  await withMock(async ({ call }) => {
    assert.deepEqual(await (await call(`${CHALLENGE}/content/status`)).json(), {
      complete: true,
      missing: [],
    });
  });
});

test('the profiles keep the snake_case wire keys and offer the card types of the editor', async () => {
  await withMock(async ({ call }) => {
    const { profiles } = await (await call('/api/sandbox/grading/profiles')).json();
    const profile = profiles.find(candidate => candidate.id === 'java21-junit');
    assert.ok(profile);
    assert.equal(typeof profile.display_name, 'string');
    assert.equal(typeof profile.image, 'string');
    assert.ok('desktop_toolchain_image' in profile);
    assert.deepEqual(
      profile.card_types.map(type => type.id),
      ['class', 'methods'],
    );
    for (const type of profile.card_types) {
      for (const selector of type.selectors) {
        for (const key of ['field', 'label', 'format', 'min', 'max']) assert.ok(key in selector);
      }
    }
    const { limits } = profile;
    assert.ok(limits.timeout_options_sec.includes(limits.default_timeout_sec));
    assert.ok(limits.memory_options_mb.includes(limits.default_memory_mb));
    assert.ok(limits.default_timeout_sec <= limits.max_timeout_sec);
    assert.ok(limits.default_memory_mb <= limits.max_memory_mb);
  });
});

test('the chat stubs answer empty', async () => {
  await withMock(async ({ call }) => {
    assert.deepEqual(await (await call('/api/notifications/chat/unread')).json(), {
      total: 0,
      channels: [],
    });
    assert.deepEqual(await (await call('/api/notifications/chat/channels')).json(), []);
  });
});
