import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import {
  CASES,
  attemptIdOf,
  challengeIdOf,
  courseIdOf,
  registerTheoryAttemptResultMock,
  roadmapCourseIdOf,
} from './theory-attempt-result-api.mjs';

/** Starts the mock on a free port with a clock the test moves by hand. */
async function start() {
  let time = 1_000_000;
  const app = express();
  registerTheoryAttemptResultMock(app, {
    requireSession: (req, res) => {
      if (req.headers.cookie === 'preview=1') return true;
      res.status(401).json({ status: 401 });
      return false;
    },
    now: () => time,
  });
  // The module that would come after this one: it must still get the ids that are not test ids.
  app.get('/api/theoretical-challenge/attempts/:id/result', (req, res) =>
    res.json({ from: 'next', id: req.params.id }),
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const get = (path, headers = {}) =>
    fetch(`${origin}${path}`, { headers: { cookie: 'preview=1', ...headers } });
  return {
    origin,
    get,
    advance: ms => {
      time += ms;
    },
    reset: () =>
      fetch(`${origin}/api/theoretical-challenge/attempts/__mock/reset`, { method: 'POST' }),
    stop: () => new Promise(resolve => server.close(resolve)),
  };
}

const motor = (nn, mock) =>
  mock.get(`/api/engine-challenge/challenges/${challengeIdOf(nn)}/intentos/${attemptIdOf(nn)}`);
const ledger = (nn, mock, kind) =>
  mock.get(
    `/api/accounting/courses/${courseIdOf(nn)}/accounts/me/${kind}-movements?page=0&size=50`,
  );

test('test ids follow the documented pattern', () => {
  assert.equal(attemptIdOf(1), '00000000-0000-4000-8000-000000000001');
  assert.equal(attemptIdOf(15), '00000000-0000-4000-8000-000000000015');
  assert.match(challengeIdOf(2), /^00000000-0000-4000-8000-000000010002$/);
  assert.match(courseIdOf(2), /^00000000-0000-4000-8000-000000020002$/);
});

test('every route requires a session', async () => {
  const mock = await start();
  try {
    const response = await fetch(
      `${mock.origin}/api/theoretical-challenge/attempts/${attemptIdOf(1)}/result`,
    );
    assert.equal(response.status, 401);
  } finally {
    await mock.stop();
  }
});

test('ids that are not test ids fall through to the next module', async () => {
  const mock = await start();
  try {
    const body = await (
      await mock.get('/api/theoretical-challenge/attempts/another-attempt/result')
    ).json();
    assert.deepEqual(body, { from: 'next', id: 'another-attempt' });
  } finally {
    await mock.stop();
  }
});

test('the attempt of a case answers in snake_case with its graded questions', async () => {
  const mock = await start();
  try {
    const result = await (
      await mock.get(`/api/theoretical-challenge/attempts/${attemptIdOf(1)}/result`)
    ).json();
    assert.equal(result.status, 'GRADED');
    assert.equal(result.grade, 75);
    assert.equal(result.submitted, true);
    assert.equal(result.items.length, 4);
    assert.ok('points_obtained' in result.items[0]);

    const view = await (
      await mock.get(`/api/theoretical-challenge/attempts/${attemptIdOf(1)}/student-view`)
    ).json();
    assert.equal(view.challenge_id, challengeIdOf(1));
    assert.equal(view.questions.length, 4);

    const world = await (
      await mock.get(`/api/roadmap/challenges/${challengeIdOf(1)}/world`)
    ).json();
    assert.equal(world.data.course_id, courseIdOf(1));
  } finally {
    await mock.stop();
  }
});

test('a deferred correction has no grade and Motor waits for the professor', async () => {
  const mock = await start();
  try {
    const result = await (
      await mock.get(`/api/theoretical-challenge/attempts/${attemptIdOf(6)}/result`)
    ).json();
    assert.equal(result.status, 'UNDER_REVIEW');
    assert.equal(result.grade, null);
    assert.equal(result.correction, 'DEFERRED');
    assert.equal((await (await motor(6, mock)).json()).status, 'PENDING_MANUAL');
  } finally {
    await mock.stop();
  }
});

test('Motor corrects after a delay: nulls first, then the verdict and the experience', async () => {
  const mock = await start();
  try {
    const early = await (await motor(1, mock)).json();
    assert.equal(early.status, 'EVALUATING');
    assert.equal(early.verdict, null);
    assert.equal(early.score, null);
    assert.equal(early.experience, null);

    mock.advance(CASES[1].motor.ms);
    const done = await (await motor(1, mock)).json();
    assert.equal(done.status, 'COMPLETED');
    assert.equal(done.verdict, 'PASSED');
    assert.equal(done.attempt_number, 2);
    assert.equal(done.experience, 120);
    assert.equal(done.resolution_duration_seconds, 754);
  } finally {
    await mock.stop();
  }
});

test('a recovery attempt has a null attempt_number', async () => {
  const mock = await start();
  try {
    mock.advance(10_000);
    assert.equal((await (await motor(15, mock)).json()).attempt_number, null);
  } finally {
    await mock.stop();
  }
});

test('the ledgers fill in some seconds after Motor was first asked', async () => {
  const mock = await start();
  try {
    await motor(1, mock);
    const before = await (await ledger(1, mock, 'coins')).json();
    assert.ok(!before.content.some(entry => entry.source_reference_id === attemptIdOf(1)));

    mock.advance(CASES[1].ledger.ms);
    const coins = await (await ledger(1, mock, 'coins')).json();
    assert.deepEqual(Object.keys(coins).sort(), [
      'content',
      'page',
      'size',
      'total_elements',
      'total_pages',
    ]);
    const own = coins.content.find(entry => entry.source_reference_id === attemptIdOf(1));
    assert.equal(own.amount, 50);

    const items = await (await ledger(1, mock, 'items')).json();
    const used = items.content.find(entry => entry.challenge_id === attemptIdOf(1));
    assert.equal(used.movement_type, 'RESOLVED');
    assert.equal(used.remaining_uses_after, 0);
    assert.ok(items.content.some(entry => entry.movement_type === 'ACQUIRED'));
  } finally {
    await mock.stop();
  }
});

test('a failed attempt loses a life, or the shield absorbs it, or neither', async () => {
  const mock = await start();
  try {
    await motor(2, mock);
    await motor(3, mock);
    await motor(4, mock);
    mock.advance(10_000);

    const lost = await (await ledger(2, mock, 'lives')).json();
    const deduct = lost.content.find(entry => entry.movement_type === 'CHALLENGE_DEDUCT');
    assert.equal(deduct.quantity, -1);
    assert.equal(deduct.source_reference_id, attemptIdOf(2));

    const shielded = await (await ledger(3, mock, 'lives')).json();
    assert.ok(!shielded.content.some(entry => entry.movement_type === 'CHALLENGE_DEDUCT'));
    const shield = (await (await ledger(3, mock, 'items')).json()).content.find(
      entry => entry.challenge_id === attemptIdOf(3),
    );
    assert.equal(shield.item_type, 'SHIELD');

    const none = await (await ledger(4, mock, 'items')).json();
    assert.ok(!none.content.some(entry => entry.challenge_id === attemptIdOf(4)));
  } finally {
    await mock.stop();
  }
});

test('the movements of the "never arrive" case stay empty however long it waits', async () => {
  const mock = await start();
  try {
    await motor(7, mock);
    mock.advance(60_000);
    const coins = await (await ledger(7, mock, 'coins')).json();
    assert.ok(!coins.content.some(entry => entry.source_reference_id === attemptIdOf(7)));
  } finally {
    await mock.stop();
  }
});

test('errors are problem+json with a code', async () => {
  const mock = await start();
  try {
    for (const [nn, status] of [
      [10, 403],
      [11, 404],
      [12, 409],
      [13, 500],
    ]) {
      const response = await motor(nn, mock);
      assert.equal(response.status, status);
      const body = await response.json();
      assert.ok(body.type.startsWith('https://tpi.utn.edu.ar/errors/'));
      assert.equal(typeof body.code, 'string');
      assert.equal(body.status, status);
    }
    assert.equal((await ledger(14, mock, 'coins')).status, 500);
    assert.equal((await ledger(9, mock, 'items')).status, 500);
    assert.equal((await ledger(9, mock, 'coins')).status, 200);
    assert.equal(
      (await mock.get(`/api/theoretical-challenge/attempts/${attemptIdOf(16)}/result`)).status,
      500,
    );
    assert.equal(
      (await mock.get(`/api/theoretical-challenge/attempts/${attemptIdOf(17)}/student-view`))
        .status,
      404,
    );
  } finally {
    await mock.stop();
  }
});

test('reset restarts the clock of the cases', async () => {
  const mock = await start();
  try {
    await motor(1, mock);
    mock.advance(CASES[1].motor.ms);
    assert.equal((await (await motor(1, mock)).json()).status, 'COMPLETED');

    assert.equal((await mock.reset()).status, 204);
    assert.equal((await (await motor(1, mock)).json()).status, 'EVALUATING');
  } finally {
    await mock.stop();
  }
});

test('Motor stamps the delivery at the first ask and reports the reserved and consumed items', async () => {
  const mock = await start();
  try {
    const early = await (await motor(3, mock)).json();
    assert.equal(early.submitted_at, new Date(1_000_000).toISOString());
    assert.deepEqual(early.reserved_items, [
      { item_instance_id: 'inst-shield', item_effect: 'ABSORB_FAILURE' },
    ]);
    // Empty while open.
    assert.deepEqual(early.consumed_item_ids, []);

    mock.advance(CASES[3].motor.ms);
    const done = await (await motor(3, mock)).json();
    assert.deepEqual(done.consumed_item_ids, ['inst-shield']);

    // A Motor older than the items fields does not send them.
    const old = await (await motor(21, mock)).json();
    assert.ok(!('reserved_items' in old));
    assert.ok(!('consumed_item_ids' in old));
  } finally {
    await mock.stop();
  }
});

test('the ledgers page and filter like Accounting: newest first, from on, page and size', async () => {
  const mock = await start();
  try {
    await motor(20, mock);
    const path = `/api/accounting/courses/${courseIdOf(20)}/accounts/me/coins-movements`;
    const own = entry => entry.source_reference_id === attemptIdOf(20);

    // The newest 50: the old attempt's entry is not among them (the bug of a first page only).
    const newest = await (await mock.get(`${path}?page=0&size=50`)).json();
    assert.equal(newest.content.length, 50);
    assert.ok(!newest.content.some(own));
    assert.equal(newest.total_elements, CASES[20].ledger.newerMovements + 2);

    // From a little before the delivery, the entry is in the last page and the noise is left out.
    const from = '2026-10-27T09:56:00.000Z';
    const first = await (await mock.get(`${path}?page=0&size=100&from=${from}`)).json();
    const second = await (await mock.get(`${path}?page=1&size=100&from=${from}`)).json();
    assert.equal(first.total_elements, CASES[20].ledger.newerMovements + 1);
    assert.equal(first.total_pages, 2);
    assert.ok(second.content.some(own));
    assert.ok(![...first.content, ...second.content].some(e => e.id === 'coin-noise'));

    // The old attempt carries Motor's date-time without a zone.
    assert.equal((await (await motor(20, mock)).json()).submitted_at, '2026-10-27T09:58:00');
  } finally {
    await mock.stop();
  }
});

test('each ledger can be written on its own time', async () => {
  const mock = await start();
  try {
    const shield = entry => entry.challenge_id === attemptIdOf(21);
    const deduct = entry => entry.source_reference_id === attemptIdOf(21);
    await motor(21, mock);

    mock.advance(CASES[21].ledger.itemsMs);
    assert.ok((await (await ledger(21, mock, 'items')).json()).content.some(shield));
    assert.ok(!(await (await ledger(21, mock, 'lives')).json()).content.some(deduct));

    mock.advance(CASES[21].ledger.livesMs - CASES[21].ledger.itemsMs);
    assert.ok((await (await ledger(21, mock, 'lives')).json()).content.some(deduct));

    // Case 22: the coins arrive after the item.
    await motor(22, mock);
    mock.advance(CASES[22].ledger.itemsMs);
    const coins = entry => entry.source_reference_id === attemptIdOf(22);
    assert.ok(!(await (await ledger(22, mock, 'coins')).json()).content.some(coins));
    mock.advance(CASES[22].ledger.coinsMs - CASES[22].ledger.itemsMs);
    assert.ok((await (await ledger(22, mock, 'coins')).json()).content.some(coins));
  } finally {
    await mock.stop();
  }
});

test('the slow life deduction of case 23 arrives after the 15 s window', async () => {
  const mock = await start();
  try {
    const deduct = entry => entry.source_reference_id === attemptIdOf(23);
    await motor(23, mock);
    mock.advance(15_000);
    assert.ok(!(await (await ledger(23, mock, 'lives')).json()).content.some(deduct));
    mock.advance(CASES[23].ledger.livesMs - 15_000);
    assert.ok((await (await ledger(23, mock, 'lives')).json()).content.some(deduct));
  } finally {
    await mock.stop();
  }
});

test('Motor announces the coins of the "never arrive" case, so the front cannot show 0', async () => {
  const mock = await start();
  try {
    await motor(7, mock);
    mock.advance(CASES[7].motor.ms);
    assert.equal((await (await motor(7, mock)).json()).coins, 80);
  } finally {
    await mock.stop();
  }
});

test('case 24: roadmap names a course that is not the cohort, and Accounting answers 404 for it', async () => {
  const mock = await start();
  try {
    const world = await (
      await mock.get(`/api/roadmap/challenges/${challengeIdOf(24)}/world`)
    ).json();
    assert.equal(world.data.course_id, roadmapCourseIdOf(24));
    assert.notEqual(world.data.course_id, courseIdOf(24));

    const wrong = `/api/accounting/courses/${roadmapCourseIdOf(24)}/accounts/me`;
    for (const path of [`${wrong}/coins-movements`, `${wrong}/lives-movements`, wrong]) {
      const response = await mock.get(`${path}?page=0&size=100`);
      assert.equal(response.status, 404);
      assert.equal((await response.json()).code, 'MOCK_ACCOUNT_NOT_FOUND');
    }

    // The cohort of the route has the account and the credit.
    await motor(24, mock);
    mock.advance(CASES[24].ledger.ms);
    const coins = await (await ledger(24, mock, 'coins')).json();
    assert.ok(coins.content.some(entry => entry.source_reference_id === attemptIdOf(24)));
  } finally {
    await mock.stop();
  }
});

test('case 25: only the lives ledger fails, the coins and the items still answer', async () => {
  const mock = await start();
  try {
    await motor(25, mock);
    mock.advance(CASES[25].ledger.ms);
    assert.equal((await ledger(25, mock, 'lives')).status, 500);
    assert.equal((await ledger(25, mock, 'coins')).status, 200);
    assert.equal((await ledger(25, mock, 'items')).status, 200);
  } finally {
    await mock.stop();
  }
});

test('the title of the challenge is listed for the attempt the page names in its referer', async () => {
  const mock = await start();
  try {
    const page = await (
      await mock.get('/api/engine-challenge/attempts/me?page=0&size=48&type=THEORETICAL', {
        referer: `http://localhost:4200/challenges/theoretical/attempts/${attemptIdOf(1)}`,
      })
    ).json();
    assert.equal(page.content[0].detail.attempt_id, attemptIdOf(1));
    assert.equal(typeof page.content[0].title, 'string');
  } finally {
    await mock.stop();
  }
});
