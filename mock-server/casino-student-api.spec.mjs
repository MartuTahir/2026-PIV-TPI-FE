import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerCasinoStudentMock } from './casino-student-api.mjs';

const USERS = {
  student: { id: '00000000-0000-4000-8000-000000000004' },
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function start() {
  const app = express();
  app.use(express.json());
  const requireSession = (req, res) => {
    const user = USERS[req.get('x-user')];
    if (!user) res.status(401).json({ type: 'https://tpi.utn.edu.ar/errors/not-authenticated' });
    return user ?? null;
  };
  registerCasinoStudentMock(app, {
    requireSession,
    timings: {
      sessionSettleMs: 40,
      blackjackBotBetMs: 30,
      blackjackBotTurnMs: 30,
      trucoBotJoinMs: 50,
      trucoBotTurnMs: 30,
    },
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(path, { method = 'GET', body, user = 'student' } = {}) {
    const headers = { 'content-type': 'application/json' };
    if (user) headers['x-user'] = user;
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, json: text ? JSON.parse(text) : null };
  }

  return { base, call, close: () => server.close() };
}

test('lists 3 demo rooms, opens session -> ACTIVE, spins roulette, logs round, cashes out -> CLOSED', async () => {
  const { call, close } = await start();
  const root = '/api/market/courses/c-active/casino';
  try {
    const rooms = await call(`${root}/rooms`);
    assert.equal(rooms.status, 200);
    assert.equal(rooms.json.content.length, 3);
    assert.deepEqual(
      rooms.json.content.map(r => r.game),
      ['ROULETTE', 'BLACKJACK', 'TRUCO'],
    );
    assert.equal(rooms.json.page.total_elements, 3);

    const open = await call(`${root}/rooms/1/sessions`, {
      method: 'POST',
      body: { buy_in: 50 },
    });
    assert.equal(open.status, 202);
    assert.equal(open.json.status, 'PENDING_HOLD');
    const sessionId = open.json.session_id;

    await sleep(70);
    const active = await call(`${root}/sessions/${sessionId}`);
    assert.equal(active.status, 200);
    assert.equal(active.json.status, 'ACTIVE');
    assert.equal(active.json.chips, 50);

    const spin = await call(`${root}/sessions/${sessionId}/roulette/spins`, {
      method: 'POST',
      body: {
        bets: [
          { type: 'RED', amount: 5 },
          { type: 'BLACK', amount: 5 },
        ],
      },
    });
    assert.equal(spin.status, 200);
    assert.ok(spin.json.number >= 0 && spin.json.number <= 36);
    assert.equal(spin.json.bets.length, 2);

    const history = await call(`${root}/me/rounds`);
    assert.equal(history.status, 200);
    assert.equal(history.json.content.length, 1);
    assert.equal(history.json.content[0].game, 'ROULETTE');

    const cashOut = await call(`${root}/sessions/${sessionId}/cash-out`, { method: 'POST' });
    assert.equal(cashOut.status, 200);
    assert.equal(cashOut.json.status, 'PAYOUT_PENDING');

    await sleep(70);
    const closed = await call(`${root}/sessions/${sessionId}`);
    assert.equal(closed.json.status, 'CLOSED');
  } finally {
    close();
  }
});

test('blackjack seats student + bot, deals with hidden hole card, settles last_round', async () => {
  const { call, close } = await start();
  const root = '/api/market/courses/c-active/casino';
  try {
    const open = await call(`${root}/rooms/2/sessions`, { method: 'POST', body: { buy_in: 50 } });
    const sessionId = open.json.session_id;
    await sleep(70);

    const seated = await call(`${root}/sessions/${sessionId}/blackjack/seat`, { method: 'POST' });
    assert.equal(seated.status, 200);
    assert.equal(seated.json.seats.length, 2);
    const tableId = seated.json.table_id;

    const bet = await call(`${root}/sessions/${sessionId}/blackjack/bets`, {
      method: 'POST',
      body: { amount: 10 },
    });
    assert.equal(bet.status, 200);
    assert.equal(bet.json.phase, 'BETTING');

    // Wait for bot bet + deal
    await sleep(90);
    let table = (await call(`${root}/tables/${tableId}`)).json;
    if (table.phase === 'PLAYING') {
      assert.equal(table.round.dealer_cards.length, 1);
      // Stale version returns 409
      const stale = await call(`${root}/sessions/${sessionId}/blackjack/actions`, {
        method: 'POST',
        body: { action: 'STAND', version: 0 },
      });
      assert.equal(stale.status, 409);

      if (table.round.current_seat === 1) {
        const stood = await call(`${root}/sessions/${sessionId}/blackjack/actions`, {
          method: 'POST',
          body: { action: 'STAND', version: table.version },
        });
        assert.equal(stood.status, 200);
      }
      // Wait for bot + dealer settlement
      await sleep(250);
      table = (await call(`${root}/tables/${tableId}`)).json;
    }

    assert.equal(table.phase, 'WAITING');
    assert.ok(table.last_round);
    assert.ok(table.last_round.dealer_cards.length >= 2);
    assert.equal(table.last_round.seats.length, 2);
  } finally {
    close();
  }
});

test('truco 1vs1 seats with invite code, bot fills table, plays card/calls, supports abandon', async () => {
  const { call, close } = await start();
  const root = '/api/market/courses/c-active/casino';
  try {
    const open = await call(`${root}/rooms/3/sessions`, { method: 'POST', body: { buy_in: 10 } });
    const sessionId = open.json.session_id;
    await sleep(70);

    // Before sitting, GET table answers 404
    const missing = await call(`${root}/sessions/${sessionId}/truco/table`);
    assert.equal(missing.status, 404);

    const waiting = await call(`${root}/sessions/${sessionId}/truco/seat`, { method: 'POST' });
    assert.equal(waiting.status, 200);
    assert.equal(waiting.json.phase, 'WAITING');
    assert.equal(waiting.json.invite_code.length, 8);
    assert.equal(waiting.json.my_seat, 1);

    // Wait for bot opponent to join
    await sleep(90);
    const playing = await call(`${root}/sessions/${sessionId}/truco/table`);
    assert.equal(playing.status, 200);
    assert.equal(playing.json.phase, 'PLAYING');
    assert.equal(playing.json.match.my_cards.length, 3);
    assert.ok(playing.json.match.legal_actions.includes('PLAY_CARD'));
    assert.ok(playing.json.match.legal_actions.includes('ENVIDO'));

    // Call ENVIDO and wait for bot response
    const envido = await call(`${root}/sessions/${sessionId}/truco/actions`, {
      method: 'POST',
      body: { action: 'ENVIDO', version: playing.json.version },
    });
    assert.equal(envido.status, 200);
    assert.equal(envido.json.match.pending_call.type, 'ENVIDO');

    await sleep(90);
    const afterEnvido = await call(`${root}/sessions/${sessionId}/truco/table`);
    assert.equal(afterEnvido.json.match.pending_call, null);

    // Play a card
    const card = afterEnvido.json.match.my_cards[0];
    const played = await call(`${root}/sessions/${sessionId}/truco/actions`, {
      method: 'POST',
      body: { action: 'PLAY_CARD', card, version: afterEnvido.json.version },
    });
    assert.equal(played.status, 200);

    // Abandon ends match and closes session
    const abandoned = await call(`${root}/sessions/${sessionId}/truco/abandon`, { method: 'POST' });
    assert.equal(abandoned.status, 200);
    assert.equal(abandoned.json.match.finished, true);
    assert.equal(abandoned.json.match.winner_team, 1);
  } finally {
    close();
  }
});
