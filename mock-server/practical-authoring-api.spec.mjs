import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerPracticalAuthoringMock } from './practical-authoring-api.mjs';

test('inline demos load their answer keys and retain saved template files', async () => {
  const app = express();
  app.use(express.json());
  registerPracticalAuthoringMock(app, { requireSession: () => true });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/practical-challenge/challenges`;

  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    for (const path of [
      '/api/backoffice/system-settings',
      '/api/notifications/chat/channels',
      '/api/notifications/chat/conversations',
    ]) {
      assert.deepEqual(await (await fetch(`${origin}${path}`)).json(), []);
    }
    assert.deepEqual(await (await fetch(`${origin}/api/notifications/chat/unread`)).json(), {
      total: 0,
      channels: [],
    });
    assert.deepEqual(await (await fetch(`${origin}/api/notifications/unread-count`)).json(), {
      count: 0,
    });
    const languages = await (await fetch(`${origin}/api/practical-challenge/languages`)).json();
    assert.equal(languages[0].code, 'JAVA');
    for (const [id, type] of [
      ['demo-bug-hunting', 'BUG_HUNTING'],
      ['demo-code-completion', 'CODE_COMPLETION'],
    ]) {
      const detail = await (await fetch(`${base}/${id}`)).json();
      assert.equal(detail.type, type);
      assert.equal(detail.provisioning_status, 'READY');
      const files = await (await fetch(`${base}/${id}/template/files`)).json();
      const key = JSON.parse(files.find(file => file.path === 'tests/answer-key.yml').content);
      assert.equal(key.type, type);
      assert.ok(type === 'BUG_HUNTING' ? key.bugs.length : key.blanks.length);
      files.find(file => file.path === 'README.md').content = 'Updated preview';
      const saved = await fetch(`${base}/${id}/template/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files }),
      });
      assert.equal(saved.status, 200);
      assert.deepEqual(await (await fetch(`${base}/${id}/template/files`)).json(), files);
    }
  } finally {
    server.close();
  }
});

test('the ready demo challenge is linked to the AI-enabled rubric preview cohort', async () => {
  const app = express();
  app.use(express.json());
  registerPracticalAuthoringMock(app, { requireSession: () => true });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/practical-challenge/challenges/demo-ready`,
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).course_cohort_id, 'mock-course-cohort');
  } finally {
    server.close();
  }
});
