import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

// Fast clock for the specs: no answer delay, a run ends in 600 ms.
process.env.AI_MOCK_DELAY_MS = '0';
process.env.LLM_CALIBRATION_MOCK_RUN_MS = '600';
const { registerLlmCalibrationMock, COPILOT_HANDOFF_DRAFT_ID } =
  await import('./llm-calibration-api.mjs');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const COURSE = '/api/llm/courses/c1';

async function start() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  registerLlmCalibrationMock(app, {
    requireSession: req => ({ role: 'PROFESSOR', id: req.get('X-Actor') ?? 'teacher-1' }),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let keys = 0;
  const call = async (method, path, body) => {
    keys += 1;
    const response = await fetch(`${base}${COURSE}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        'Idempotency-Key': `k${keys}`,
        'X-Request-Id': `r${keys}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  return { server, call };
}

/** Runs the draft of the copilot's handoff until it ends: returns the run and its first case. */
async function finishedRun(call) {
  const draft = await call('GET', `/calibration-drafts/${COPILOT_HANDOFF_DRAFT_ID}`);
  assert.equal(draft.status, 200);
  const started = await call('POST', `/calibration-drafts/${COPILOT_HANDOFF_DRAFT_ID}/runs`, {});
  assert.equal(started.status, 202, 'the run of the copilot draft publishes what it holds');
  await wait(800);
  const run = await call('GET', `/calibrations/${started.body.id}`);
  assert.equal(run.body.state, 'PASSED');
  const set = await call('GET', `/golden-sets/${run.body.golden_set_version_id}`);
  assert.equal(set.body.cases.length, 3);
  return { run: run.body, cases: set.body.cases };
}

test('correcting a score opens a derived run and leaves the original as it was', async () => {
  const { server, call } = await start();
  try {
    const { run, cases } = await finishedRun(call);
    const first = cases[0];
    const scores = { ...first.reference_scores, AUTONOMY: first.reference_scores.AUTONOMY + 5 };
    const fixed = await call(
      'PATCH',
      `/calibrations/${run.id}/cases/${first.id}/reference-scores`,
      { reference_scores: scores },
    );
    assert.equal(fixed.status, 201);
    assert.equal(fixed.body.parent_run_id, run.id);
    assert.equal(fixed.body.cases_to_reevaluate, 0);
    assert.equal(fixed.body.sin_referencia_humana_independiente, false);
    assert.equal(fixed.body.state, 'PASSED');
    assert.notEqual(fixed.body.golden_set_version_id, run.golden_set_version_id);

    const derivedSet = await call('GET', `/golden-sets/${fixed.body.golden_set_version_id}`);
    assert.equal(derivedSet.body.cases[0].reference_scores.AUTONOMY, scores.AUTONOMY);
    const originalSet = await call('GET', `/golden-sets/${run.golden_set_version_id}`);
    assert.equal(
      originalSet.body.cases[0].reference_scores.AUTONOMY,
      first.reference_scores.AUTONOMY,
    );
  } finally {
    server.close();
  }
});

test('a change over 20 points asks to confirm, and applies once confirmed', async () => {
  const { server, call } = await start();
  try {
    const { run, cases } = await finishedRun(call);
    const path = `/calibrations/${run.id}/cases/${cases[0].id}/reference-scores`;
    const scores = { ...cases[0].reference_scores, AUTONOMY: 5 };

    const asked = await call('PATCH', path, { reference_scores: scores });
    assert.equal(asked.status, 409);
    assert.equal(asked.body.error, 'confirmation_required');
    assert.equal(asked.body.differences[0].dimension, 'AUTONOMY');

    const confirmed = await call('PATCH', path, { reference_scores: scores, confirm: true });
    assert.equal(confirmed.status, 201);
  } finally {
    server.close();
  }
});

test('accepting the model, judging again and retrying a case each derive a run', async () => {
  const { server, call } = await start();
  try {
    const { run, cases } = await finishedRun(call);

    const accepted = await call(
      'POST',
      `/calibrations/${run.id}/cases/${cases[1].id}:accept-model-scores`,
      {
        confirm: true,
      },
    );
    assert.equal(accepted.status, 201);
    assert.equal(accepted.body.sin_referencia_humana_independiente, true);

    const all = await call('POST', `/calibrations/${run.id}:accept-model-scores`, {
      confirm: true,
    });
    assert.equal(all.status, 201);

    const verdict = await call('POST', `/calibrations/${run.id}:re-verdict`);
    assert.equal(verdict.status, 201);
    assert.equal(verdict.body.parent_run_id, run.id);
    assert.equal(verdict.body.cases_to_reevaluate, 0);

    const retried = await call('POST', `/calibrations/${run.id}/cases/${cases[2].id}:retry`);
    assert.equal(retried.status, 202);
    assert.equal(retried.body.cases_to_reevaluate, 1);
    assert.notEqual(retried.body.run_id, run.id);
  } finally {
    server.close();
  }
});

test('a run that has not ended, a missing run and a missing case are refused', async () => {
  const { server, call } = await start();
  try {
    await call('GET', `/calibration-drafts/${COPILOT_HANDOFF_DRAFT_ID}`);
    const started = await call('POST', `/calibration-drafts/${COPILOT_HANDOFF_DRAFT_ID}/runs`, {});
    const early = await call('POST', `/calibrations/${started.body.id}:re-verdict`);
    assert.equal(early.status, 409);
    assert.equal(early.body.code, 'CALIBRATION_RUN_NOT_FINISHED');

    const missing = await call('POST', '/calibrations/nope:re-verdict');
    assert.equal(missing.status, 404);

    await wait(800);
    const noCase = await call('POST', `/calibrations/${started.body.id}/cases/nope:retry`);
    assert.equal(noCase.status, 404);
  } finally {
    server.close();
  }
});
