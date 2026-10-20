import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerCommunityMock } from './community-api.mjs';

test('community mock provides active, read-only and 409 conflict scenarios', async () => {
  const app = express();
  app.use(express.json());
  registerCommunityMock(app, {
    requireSession: () => true,
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/community`;

  try {
    // 1. Normal active cohort
    const activeComm = await (await fetch(`${base}/cohorts/c-active`)).json();
    assert.equal(activeComm.status, 'ACTIVE');
    assert.equal(activeComm.archived_at, null);

    const activeMe = await (await fetch(`${base}/cohorts/c-active/me`)).json();
    assert.equal(activeMe.is_read_only, false);
    assert.equal(activeMe.permissions.can_create_posts, true);

    const forums = await (await fetch(`${base}/cohorts/c-active/forums`)).json();
    assert.equal(forums.length, 3);
    assert.equal(forums[0].title, 'General');

    // 2. Archived cohort (by name)
    const archivedComm = await (await fetch(`${base}/cohorts/c-archived`)).json();
    assert.equal(archivedComm.status, 'READ_ONLY');
    assert.ok(archivedComm.archived_at);

    const archivedMe = await (await fetch(`${base}/cohorts/c-archived/me`)).json();
    assert.equal(archivedMe.is_read_only, true);
    assert.equal(archivedMe.permissions.can_create_posts, false);

    // 3. Forced read-only via query param
    const forcedReadOnlyMe = await (
      await fetch(`${base}/cohorts/c-active/me?readonly=true`)
    ).json();
    assert.equal(forcedReadOnlyMe.is_read_only, true);

    // 4. 409 conflict scenario
    const conflictRes = await fetch(`${base}/cohorts/c-409/me`);
    assert.equal(conflictRes.status, 409);
    const problem = await conflictRes.json();
    assert.equal(problem.title, 'community-read-only');

    // 5. Post question rejected on read-only
    const writeRes = await fetch(`${base}/cohorts/c-archived/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Nueva pregunta' }),
    });
    assert.equal(writeRes.status, 409);
  } finally {
    server.close();
  }
});
