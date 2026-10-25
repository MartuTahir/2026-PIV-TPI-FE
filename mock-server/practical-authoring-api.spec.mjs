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

test('bug-fix screenshots validate each save independently and never commit rejected drafts', async () => {
  const previousDelay = process.env.PRACTICAL_BUGFIX_MOCK_DELAY_MS;
  process.env.PRACTICAL_BUGFIX_MOCK_DELAY_MS = '0';
  const app = express();
  app.use(express.json());
  registerPracticalAuthoringMock(app, {
    requireSession: (req, res) => {
      if (req.headers.cookie === 'mock=1') return true;
      res.sendStatus(401);
      return false;
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/practical-challenge/challenges`;
  const request = (id, path = '', body) =>
    fetch(`${base}/${id}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { cookie: 'mock=1', 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  try {
    assert.equal((await fetch(`${base}/demo-bugfix-valid`)).status, 401);
    for (const [scenario, status, code] of [
      ['valid', 'READY', null],
      ['invalid', 'INVALID', 'PRACTICAL_BUG_FIX_PREVIEW_INVALID'],
      ['failed', 'FAILED', 'PRACTICAL_BUG_FIX_PREVIEW_COMPILATION_FAILED'],
      ['misplaced', null, 'PRACTICAL_TEST_SOURCE_MISPLACED'],
    ]) {
      const id = `demo-bugfix-${scenario}`;
      assert.equal((await (await request(id)).json()).type, 'BUG_FIXING');
      const original = await (await request(id, '/template/files')).json();
      const files = structuredClone(original);
      files[0].content += '\n// Local screenshot edit\n';
      const previewResponse = await request(id, '/bug-fix-baseline/previews', { files });
      const saveResponse = await request(id, '/template/sync', { files });
      if (scenario === 'misplaced') {
        assert.equal(saveResponse.status, 400);
        assert.equal((await saveResponse.json()).code, code);
        assert.equal(previewResponse.status, 400);
      } else {
        const preview = await previewResponse.json();
        assert.equal(preview.status, status);
        assert.equal(saveResponse.status, 202);
        const operation = await saveResponse.json();
        assert.notEqual(operation.validation_id, preview.preview_id);
        const validation = await (
          await request(id, `/bug-fix-baseline/previews/${operation.validation_id}`)
        ).json();
        assert.equal(validation.status, status);
        const finish = await request(id, '/template/sync', {
          files,
          operation_id: operation.operation_id,
        });
        assert.equal(finish.status, scenario === 'valid' ? 200 : 409);
        if (code) assert.equal((await finish.json()).code, code);
        if (scenario === 'valid') {
          assert.equal(validation.private_tests.failing.length, 1);
          assert.equal(validation.visible_tests.passing.length, 1);
          assert.equal((await request(id, '/bug-fix-baseline')).status, 200);
        }
      }
      assert.deepEqual(
        await (await request(id, '/template/files')).json(),
        scenario === 'valid' ? files : original,
      );
    }
  } finally {
    server.close();
    if (previousDelay === undefined) delete process.env.PRACTICAL_BUGFIX_MOCK_DELAY_MS;
    else process.env.PRACTICAL_BUGFIX_MOCK_DELAY_MS = previousDelay;
  }
});
