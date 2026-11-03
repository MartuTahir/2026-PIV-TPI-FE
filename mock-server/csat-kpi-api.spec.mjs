import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerCsatKpiMock } from './csat-kpi-api.mjs';

const STATUSES = ['AVAILABLE', 'INSUFFICIENT_SAMPLE', 'AVAILABLE_AFTER_COURSE_CLOSE', 'NO_DATA'];

async function withMock(run) {
  const app = express();
  registerCsatKpiMock(app, {
    requireSession: (req, res) => {
      if (req.headers.cookie === 'session=1') return { id: 'admin' };
      res.sendStatus(401);
      return null;
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/backoffice/reports/platform`;
  try {
    await run(url);
  } finally {
    server.close();
  }
}

const getKpis = async url => (await fetch(url, { headers: { cookie: 'session=1' } })).json();

test('the platform KPIs need a session', async () => {
  await withMock(async url => {
    assert.equal((await fetch(url)).status, 401);
  });
});

test('answers the consolidated entry first and then one entry per course, in snake_case', async () => {
  await withMock(async url => {
    const kpis = await getKpis(url);
    assert.ok(Array.isArray(kpis));
    assert.equal(kpis[0].course_id, 'ALL');
    assert.ok(kpis.length > 1);
    for (const kpi of kpis) {
      assert.ok(STATUSES.includes(kpi.status), `unknown status ${kpi.status}`);
      for (const key of ['distribution', 'responses', 'satisfied_pct', 'insufficient_sample']) {
        assert.ok(key in kpi, `${key} is missing`);
      }
    }
  });
});

test('shows every state the screen knows, so none needs a real backend to be seen', async () => {
  await withMock(async url => {
    const [, ...courses] = await getKpis(url);
    const seen = new Set(courses.map(course => course.status));
    for (const status of ['AVAILABLE', 'INSUFFICIENT_SAMPLE', 'AVAILABLE_AFTER_COURSE_CLOSE']) {
      assert.ok(seen.has(status), `no course in ${status}`);
    }
  });
});

test('hides the values of a course under the minimum sample or before the close', async () => {
  await withMock(async url => {
    const [, ...courses] = await getKpis(url);
    const hidden = courses.filter(course => course.status !== 'AVAILABLE');
    assert.ok(hidden.length > 0);
    for (const course of hidden) {
      assert.deepEqual(course.distribution, {});
      assert.equal(course.satisfied_pct, null);
      assert.equal(course.detractor_pct, null);
      if (course.nps) assert.equal(course.nps.score, null);
    }
  });
});

test('counts of a visible course add up, and the consolidated leaves hidden courses out', async () => {
  await withMock(async url => {
    const [consolidated, ...courses] = await getKpis(url);
    const visible = courses.filter(course => course.status === 'AVAILABLE');
    for (const course of visible) {
      const total = Object.values(course.distribution).reduce((sum, count) => sum + count, 0);
      assert.equal(total, course.responses);
      assert.ok(course.nps, 'a visible course carries its NPS');
      const shares = course.nps.promoters_pct + course.nps.passives_pct + course.nps.detractors_pct;
      assert.ok(Math.abs(shares - 100) < 0.2, `NPS shares add up to ${shares}`);
    }
    const visibleResponses = visible.reduce((sum, course) => sum + course.responses, 0);
    assert.equal(consolidated.responses, visibleResponses);
  });
});
