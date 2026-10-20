import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import {
  registerAutoGradingMock,
  VALID_GRADING_YAML,
  SUM_90_GRADING_YAML,
  OVERLAP_GRADING_YAML,
  validateGradingYamlText,
} from './auto-grading-api.mjs';

test('validateGradingYamlText verifies points sum and overlap rules', () => {
  const valid = validateGradingYamlText(VALID_GRADING_YAML);
  assert.equal(valid.status, 200);
  assert.equal(valid.body.valid, true);

  const sum90 = validateGradingYamlText(SUM_90_GRADING_YAML);
  assert.equal(sum90.status, 422);
  assert.equal(sum90.body.errors[0].params.rule, 'POINTS_SUM');
  assert.equal(sum90.body.errors[0].params.actual, 90);
  assert.equal(sum90.body.errors[0].params.expected, 100);

  const overlap = validateGradingYamlText(OVERLAP_GRADING_YAML);
  assert.equal(overlap.status, 422);
  assert.equal(overlap.body.errors[0].params.rule, 'OVERLAP');
  assert.equal(overlap.body.errors[0].params.otherSuiteIndex, 0);
});

test('auto-grading mock endpoints require session and handle variants', async () => {
  const app = express();
  app.use(express.json());
  registerAutoGradingMock(app, (req, res) => {
    if (req.headers.cookie === 'preview=1') return true;
    res.sendStatus(401);
    return false;
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, method = 'GET', body = null, headers = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { cookie: 'preview=1', 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : null,
    });

  try {
    // 401 without cookie
    assert.equal((await fetch(`${base}/api/sandbox/grading/profiles`)).status, 401);

    // 1. GET profiles
    const profilesRes = await request('/api/sandbox/grading/profiles');
    assert.equal(profilesRes.status, 200);
    const profiles = await profilesRes.json();
    assert.equal(profiles.profiles[0].id, 'java21-junit');
    assert.equal(profiles.profiles[0].card_types.length, 2);
    assert.equal(profiles.profiles[0].card_types[0].id, 'class');
    assert.equal(profiles.profiles[0].card_types[1].id, 'methods');

    // 2. POST validate
    const validateOk = await request('/api/sandbox/grading/config/validate', 'POST', {
      grading_config: VALID_GRADING_YAML,
    });
    assert.equal(validateOk.status, 200);

    const validateSum90 = await request('/api/sandbox/grading/config/validate', 'POST', {
      grading_config: SUM_90_GRADING_YAML,
    });
    assert.equal(validateSum90.status, 422);
    const sum90Body = await validateSum90.json();
    assert.equal(sum90Body.errors[0].params.rule, 'POINTS_SUM');

    // 3. Challenge template files variants
    const filesOk = await (
      await request('/api/practical-challenge/challenges/authoring-ok/template/files')
    ).json();
    assert.ok(
      filesOk.some(f => f.path === 'tests/grading.yml' && f.content.includes('Casos Base')),
    );

    const filesSum90 = await (
      await request('/api/practical-challenge/challenges/authoring-sum-90/template/files')
    ).json();
    assert.ok(
      filesSum90.some(f => f.path === 'tests/grading.yml' && f.content.includes('points: 40')),
    );

    const filesOverlap = await (
      await request('/api/practical-challenge/challenges/authoring-overlap/template/files')
    ).json();
    assert.ok(
      filesOverlap.some(
        f => f.path === 'tests/grading.yml' && f.content.includes('duplicate-suite'),
      ),
    );

    const res403 = await request(
      '/api/practical-challenge/challenges/authoring-403/template/files',
    );
    assert.equal(res403.status, 403);

    const res500 = await request(
      '/api/practical-challenge/challenges/authoring-500/template/files',
    );
    assert.equal(res500.status, 500);

    // 4. POST template sync
    const syncRes = await request(
      '/api/practical-challenge/challenges/authoring-ok/template/sync',
      'POST',
      {
        files: [{ path: 'tests/grading.yml', content: SUM_90_GRADING_YAML }],
      },
    );
    assert.equal(syncRes.status, 200);
    const syncData = await syncRes.json();
    assert.ok(syncData.commitSha);

    // Verify sync persisted in memory
    const filesUpdated = await (
      await request('/api/practical-challenge/challenges/authoring-ok/template/files')
    ).json();
    assert.ok(
      filesUpdated.some(f => f.path === 'tests/grading.yml' && f.content.includes('points: 40')),
    );
  } finally {
    server.close();
  }
});
