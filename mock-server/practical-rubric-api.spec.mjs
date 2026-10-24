import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerPracticalRubricMock } from './practical-rubric-api.mjs';

async function withMock(run) {
  const app = express();
  app.use(express.json());
  registerPracticalRubricMock(app, {
    requireSession: (req, res) => {
      if (req.headers.cookie === 'preview=1') return true;
      res.sendStatus(401);
      return false;
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = (path, method = 'GET', body) =>
    fetch(`${origin}${path}`, {
      method,
      headers: { cookie: 'preview=1', 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  try {
    await run({ origin, call });
  } finally {
    server.close();
  }
}

const BASE = '/api/practical-challenge';

test('rubric routes need a session and serve the catalog and the presets', async () => {
  await withMock(async ({ origin, call }) => {
    assert.equal((await fetch(`${origin}${BASE}/criteria-catalog`)).status, 401);
    const catalog = await (await call(`${BASE}/criteria-catalog`)).json();
    assert.ok(catalog.categories.length >= 3);
    assert.equal(catalog.categories[0].criteria[0].default_importance, 'HIGH');
    const presets = await (await call(`${BASE}/criteria-presets?language=JAVA`)).json();
    assert.equal(presets.language, 'JAVA');
    assert.ok(presets.presets.length >= 2);
    assert.equal(presets.presets[0].rubric.valid, true);
  });
});

test('the rubric document is read, validated and replaced in memory', async () => {
  await withMock(async ({ call }) => {
    const path = `${BASE}/challenges/c1/evaluation-rubric/document`;
    const stored = await (await call(path)).json();
    assert.equal(stored.language, 'JAVA');

    const invalid = {
      ...stored,
      base: { ...stored.base, weights: { ...stored.base.weights, style: 50 } },
    };
    const rejected = await call(path, 'PUT', invalid);
    assert.equal(rejected.status, 422);
    assert.equal((await rejected.json()).errors[0].field, 'base.weights');

    const valid = {
      ...stored,
      criteria: {
        block_weight: 10,
        pending_policy: 'HOLD',
        items: [{ criterion_id: 'short_functions', enabled: true, params: { max_statements: 20 } }],
      },
      base: {
        ...stored.base,
        weights: { correctness: 70, performance: 0, complexity: 0, style: 20 },
      },
    };
    assert.equal((await call(path, 'PUT', valid)).status, 200);
    assert.equal((await (await call(path)).json()).criteria.block_weight, 10);

    const outOfRange = structuredClone(valid);
    outOfRange.criteria.items[0].params.max_statements = 999;
    const dryRun = await call(`${BASE}/evaluation-rubric/validate`, 'POST', outOfRange);
    assert.equal(dryRun.status, 422);
    assert.equal((await dryRun.json()).errors[0].field, 'criteria.items[0].params.max_statements');
  });
});

test('the LLM rubric answers 204 until stored and the evaluator needs it', async () => {
  await withMock(async ({ call }) => {
    const rubric = `${BASE}/challenges/c2/llm-grading-rubric`;
    const evaluator = `${BASE}/challenges/c2/llm-grading-evaluator`;
    assert.equal((await call(rubric)).status, 204);
    assert.equal((await (await call(evaluator)).json()).evaluator, 'INTERNAL');
    assert.equal((await call(evaluator, 'PUT', { evaluator: 'LLM' })).status, 400);

    const template = await (await call(`${BASE}/llm-grading-rubric-template`)).json();
    assert.equal((await call(rubric, 'PUT', { ...template, criteria: [] })).status, 400);
    const saved = await (await call(rubric, 'PUT', template)).json();
    assert.equal(saved.rubric_version, 1);
    assert.equal((await call(rubric)).status, 200);
    assert.equal(
      (await (await call(evaluator, 'PUT', { evaluator: 'LLM' })).json()).evaluator,
      'LLM',
    );
  });
});

test('the course reads ai_enabled true unless PRACTICAL_RUBRIC_AI is off', async () => {
  await withMock(async ({ call }) => {
    assert.equal((await (await call('/api/course/course-cohorts/k1')).json()).ai_enabled, true);
    process.env.PRACTICAL_RUBRIC_AI = 'off';
    try {
      assert.equal((await (await call('/api/course/course-cohorts/k1')).json()).ai_enabled, false);
    } finally {
      delete process.env.PRACTICAL_RUBRIC_AI;
    }
  });
});
