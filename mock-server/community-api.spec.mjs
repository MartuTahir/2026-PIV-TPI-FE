import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';

import { registerCommunityMock } from './community-api.mjs';

describe('Community Mock API Integration', () => {
  let server;
  let base;

  before(async () => {
    const app = express();
    app.use(express.json());
    registerCommunityMock(app);

    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api/community`;
  });

  after(() => {
    server?.close();
  });

  it('GET /cohorts/:id returns active community for standard cohorts', async () => {
    const res = await fetch(`${base}/cohorts/c-active`);
    assert.equal(res.status, 200);

    const comm = await res.json();
    assert.equal(comm.id, 'comm-c-active');
    assert.equal(comm.cohort_id, 'c-active');
    assert.equal(comm.status, 'ACTIVE');
    assert.equal(comm.archived_at, null);
  });

  it('GET /cohorts/:id returns READ_ONLY for archived cohorts', async () => {
    const res = await fetch(`${base}/cohorts/c-archived`);
    assert.equal(res.status, 200);

    const comm = await res.json();
    assert.equal(comm.id, 'comm-c-archived');
    assert.equal(comm.cohort_id, 'c-archived');
    assert.equal(comm.status, 'READ_ONLY');
    assert.ok(comm.archived_at);
  });

  it('GET /cohorts/:id/me provides student permissions for active cohorts', async () => {
    const res = await fetch(`${base}/cohorts/c-active/me`);
    assert.equal(res.status, 200);

    const me = await res.json();
    assert.equal(me.is_read_only, false);
    assert.equal(me.cohort_role, 'STUDENT');
    assert.equal(me.permissions.can_create_posts, true);
    assert.equal(me.permissions.can_reply, true);
  });

  it('GET /cohorts/:id/me strips writing permissions for archived cohorts', async () => {
    const res = await fetch(`${base}/cohorts/c-archived/me`);
    assert.equal(res.status, 200);

    const me = await res.json();
    assert.equal(me.is_read_only, true);
    assert.equal(me.permissions.can_create_posts, false);
    assert.equal(me.permissions.can_reply, false);
  });

  it('GET /cohorts/:id/me forces read-only mode when ?readonly=true query param is passed', async () => {
    const res = await fetch(`${base}/cohorts/c-active/me?readonly=true`);
    assert.equal(res.status, 200);

    const me = await res.json();
    assert.equal(me.is_read_only, true);
    assert.equal(me.permissions.can_create_posts, false);
  });

  it('GET /cohorts/c-409/me returns 409 Conflict with RFC 7807 ProblemDetails', async () => {
    const res = await fetch(`${base}/cohorts/c-409/me`);
    assert.equal(res.status, 409);

    const problem = await res.json();
    assert.equal(problem.status, 409);
    assert.equal(problem.title, 'community-read-only');
    assert.ok(problem.type.endsWith('community-read-only'));
    assert.ok(problem.detail.includes('solo lectura'));
  });

  it('GET /cohorts/:id/forums lists official forums', async () => {
    const res = await fetch(`${base}/cohorts/c-active/forums`);
    assert.equal(res.status, 200);

    const forums = await res.json();
    assert.ok(Array.isArray(forums));
    assert.equal(forums.length, 3);
    assert.equal(forums[0].title, 'General');
    assert.equal(forums[0].is_official, true);
  });

  it('GET /cohorts/:id/posts returns paginated feed of posts', async () => {
    const res = await fetch(`${base}/cohorts/c-active/posts?tab=recent&page=0&size=10`);
    assert.equal(res.status, 200);

    const feed = await res.json();
    assert.ok(Array.isArray(feed.items));
    assert.equal(feed.page, 0);
    assert.equal(feed.size, 10);
    assert.ok(feed.total > 0);
    assert.ok(feed.items[0].title);
  });

  it('GET /posts/:postId returns full thread detail', async () => {
    const res = await fetch(`${base}/posts/post-1`);
    assert.equal(res.status, 200);

    const thread = await res.json();
    assert.equal(thread.id, 'post-1');
    assert.ok(thread.content_markdown);
    assert.ok(Array.isArray(thread.answers));
  });

  it('PUT /posts/:postId/vote updates vote and returns new score', async () => {
    const res = await fetch(`${base}/posts/post-1/vote`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 'UP' }),
    });
    assert.equal(res.status, 200);

    const result = await res.json();
    assert.equal(result.target_id, 'post-1');
    assert.equal(result.user_vote, 'UP');
  });

  it('POST /cohorts/:id/questions succeeds with 201 Created in active community', async () => {
    const res = await fetch(`${base}/cohorts/c-active/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '¿Cómo funciona el guard?',
        content: 'Tengo dudas sobre la resolución del 409',
        forum_id: 'f-general',
      }),
    });
    assert.equal(res.status, 201);

    const created = await res.json();
    assert.equal(created.title, '¿Cómo funciona el guard?');
    assert.ok(created.id);
  });

  it('POST /cohorts/:id/questions fails with 409 ProblemDetails in archived community', async () => {
    const res = await fetch(`${base}/cohorts/c-archived/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Intento de posteo en cohorte archivada',
      }),
    });
    assert.equal(res.status, 409);

    const problem = await res.json();
    assert.equal(problem.status, 409);
    assert.equal(problem.title, 'community-read-only');
  });

  it('POST /mock/toggle switches global mock read-only state', async () => {
    const toggle1 = await (await fetch(`${base}/mock/toggle`, { method: 'POST' })).json();
    assert.equal(toggle1.isReadOnly, true);

    const meRes = await fetch(`${base}/cohorts/c-regular/me`);
    const me = await meRes.json();
    assert.equal(me.is_read_only, true);

    const toggle2 = await (await fetch(`${base}/mock/toggle`, { method: 'POST' })).json();
    assert.equal(toggle2.isReadOnly, false);
  });
  it('GET /api/course/course-cohorts/:id/membership returns student membership', async () => {
    const origin = base.replace('/api/community', '');
    const res = await fetch(`${origin}/api/course/course-cohorts/c1/membership`);
    assert.equal(res.status, 200);
    const membership = await res.json();
    assert.equal(membership.course_cohort_id, 'c1');
    assert.equal(membership.role, 'STUDENT');
    assert.equal(membership.can_read, true);
  });

  it('GET /api/course/students/me/pending-surveys returns empty array', async () => {
    const origin = base.replace('/api/community', '');
    const res = await fetch(`${origin}/api/course/students/me/pending-surveys`);
    assert.equal(res.status, 200);
    const surveys = await res.json();
    assert.ok(Array.isArray(surveys));
    assert.equal(surveys.length, 0);
  });
});
