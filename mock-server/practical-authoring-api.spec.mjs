import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerPracticalAuthoringMock } from './practical-authoring-api.mjs';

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
