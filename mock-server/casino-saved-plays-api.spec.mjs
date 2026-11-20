import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';

import { registerCasinoSavedPlaysMock } from './casino-saved-plays-api.mjs';

const USERS = {
  ana: { id: 'stu-ana' },
  bea: { id: 'stu-bea' },
};

async function start() {
  const app = express();
  app.use(express.json());
  const requireSession = (req, res) => {
    const user = USERS[req.get('x-user')];
    if (!user) res.status(401).json({ type: 'https://tpi.utn.edu.ar/errors/not-authenticated' });
    return user ?? null;
  };
  registerCasinoSavedPlaysMock(app, { requireSession });

  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(path, { method = 'GET', body, user = 'ana' } = {}) {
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

  return { call, close: () => server.close() };
}

test('creates, lists, updates and deletes saved plays with owner isolation and contract errors', async () => {
  const { call, close } = await start();
  const basePath = '/api/market/courses/C1/casino/me/saved-plays';
  try {
    // Rejects truco
    const truco = await call(basePath, {
      method: 'POST',
      body: { game: 'TRUCO', name: 'Envido', payload: { bet: 10 } },
    });
    assert.equal(truco.status, 422);
    assert.match(truco.json.type, /casino-game-not-available$/);

    // Creates roulette play
    const created = await call(basePath, {
      method: 'POST',
      body: {
        game: 'ROULETTE',
        name: '  Docenas seguras  ',
        payload: { bets: [{ type: 'DOZEN', selection: 1, amount: 10 }] },
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.name, 'Docenas seguras');
    assert.equal(created.json.version, 0);

    // Duplicate name (case-insensitive)
    const dup = await call(basePath, {
      method: 'POST',
      body: {
        game: 'ROULETTE',
        name: 'docenas seguras',
        payload: { bets: [{ type: 'RED', amount: 5 }] },
      },
    });
    assert.equal(dup.status, 409);
    assert.match(dup.json.type, /casino-saved-play-name-taken$/);

    // Another user does not see ana's play and cannot delete it
    const beaList = await call(`${basePath}?game=ROULETTE`, { user: 'bea' });
    assert.equal(beaList.status, 200);
    assert.deepEqual(beaList.json, []);

    const beaDel = await call(`${basePath}/${created.json.play_id}`, {
      method: 'DELETE',
      user: 'bea',
    });
    assert.equal(beaDel.status, 404);
    assert.match(beaDel.json.type, /casino-saved-play-not-found$/);

    // Stale version on PUT
    const stale = await call(`${basePath}/${created.json.play_id}`, {
      method: 'PUT',
      body: {
        name: 'Nueva',
        payload: { bets: [{ type: 'RED', amount: 10 }] },
        version: 99,
      },
    });
    assert.equal(stale.status, 409);
    assert.match(stale.json.type, /casino-version-conflict$/);

    // Valid PUT bumps version
    const updated = await call(`${basePath}/${created.json.play_id}`, {
      method: 'PUT',
      body: {
        name: 'Docenas v2',
        payload: { bets: [{ type: 'DOZEN', selection: 2, amount: 15 }] },
        version: 0,
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.version, 1);
    assert.equal(updated.json.name, 'Docenas v2');

    // Delete returns 204
    const deleted = await call(`${basePath}/${created.json.play_id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 204);
  } finally {
    close();
  }
});

test('enforces the 20-play limit per course and game', async () => {
  const { call, close } = await start();
  const basePath = '/api/market/courses/C1/casino/me/saved-plays';
  try {
    for (let i = 1; i <= 20; i++) {
      const res = await call(basePath, {
        method: 'POST',
        body: { game: 'BLACKJACK', name: `Apuesta ${i}`, payload: { bet: i } },
      });
      assert.equal(res.status, 201);
    }
    const overflow = await call(basePath, {
      method: 'POST',
      body: { game: 'BLACKJACK', name: 'Apuesta 21', payload: { bet: 21 } },
    });
    assert.equal(overflow.status, 422);
    assert.match(overflow.json.type, /casino-limit-reached$/);
  } finally {
    close();
  }
});
