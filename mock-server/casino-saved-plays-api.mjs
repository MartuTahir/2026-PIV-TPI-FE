/**
 * Mock of the tpi-market casino saved plays endpoints for local development ONLY.
 *
 * Mirrors T7-backend-saved-plays.md:
 *   GET    /api/market/courses/:courseId/casino/me/saved-plays[?game=ROULETTE|BLACKJACK]
 *   POST   /api/market/courses/:courseId/casino/me/saved-plays
 *   PUT    /api/market/courses/:courseId/casino/me/saved-plays/:playId
 *   DELETE /api/market/courses/:courseId/casino/me/saved-plays/:playId
 *
 * State lives in memory and resets on server restart.
 */
import { randomUUID } from 'node:crypto';

const MAX_PLAYS_PER_GAME = 20;
const MAX_NAME_LENGTH = 40;
const MAX_ROULETTE_BETS = 50;
const SUPPORTED_GAMES = new Set(['ROULETTE', 'BLACKJACK']);
const ROULETTE_BET_TYPES = new Set([
  'STRAIGHT',
  'RED',
  'BLACK',
  'EVEN',
  'ODD',
  'LOW',
  'HIGH',
  'DOZEN',
  'COLUMN',
]);

function problem(res, status, slug, detail, extra = {}) {
  res.status(status).json({
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail,
    instance: '',
    request_id: randomUUID(),
    ...extra,
  });
}

function validateName(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_NAME_LENGTH) return null;
  return trimmed;
}

function validateRouletteBet(bet) {
  if (!bet || typeof bet !== 'object' || Array.isArray(bet)) return null;
  const keys = Object.keys(bet);
  if (keys.some(k => !['type', 'selection', 'amount'].includes(k))) return null;
  const { type, selection, amount } = bet;
  if (typeof type !== 'string' || !ROULETTE_BET_TYPES.has(type)) return null;
  if (!Number.isInteger(amount) || amount < 1) return null;

  if (type === 'STRAIGHT') {
    if (!Number.isInteger(selection) || selection < 0 || selection > 36) return null;
    return { type, selection, amount };
  }
  if (type === 'DOZEN' || type === 'COLUMN') {
    if (!Number.isInteger(selection) || selection < 1 || selection > 3) return null;
    return { type, selection, amount };
  }
  if (selection !== undefined && selection !== null) return null;
  return { type, amount };
}

function validatePayload(game, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const keys = Object.keys(payload);
  if (game === 'ROULETTE') {
    if (keys.some(k => k !== 'bets') || !Array.isArray(payload.bets)) return null;
    if (payload.bets.length < 1 || payload.bets.length > MAX_ROULETTE_BETS) return null;
    const bets = [];
    for (const rawBet of payload.bets) {
      const normalized = validateRouletteBet(rawBet);
      if (!normalized) return null;
      bets.push(normalized);
    }
    return { bets };
  }
  if (game === 'BLACKJACK') {
    if (keys.some(k => k !== 'bet')) return null;
    if (!Number.isInteger(payload.bet) || payload.bet < 1) return null;
    return { bet: payload.bet };
  }
  return null;
}

function toWire(record) {
  return {
    play_id: record.playId,
    game: record.game,
    name: record.name,
    payload: record.payload,
    version: record.version,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

export function registerCasinoSavedPlaysMock(app, { requireSession }) {
  /** playId -> { playId, ownerId, courseId, game, name, nameKey, payload, version, createdAt, updatedAt } */
  const plays = new Map();
  let nextPlayId = 1;

  const ownerPlays = (ownerId, courseId, game) =>
    [...plays.values()]
      .filter(
        item =>
          item.ownerId === ownerId && item.courseId === courseId && (!game || item.game === game),
      )
      .sort(
        (left, right) =>
          right.updatedAt.localeCompare(left.updatedAt) || right.playId - left.playId,
      );

  app.get('/api/market/courses/:courseId/casino/me/saved-plays', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const game = typeof req.query.game === 'string' && req.query.game ? req.query.game : undefined;
    if (game && !SUPPORTED_GAMES.has(game)) {
      problem(
        res,
        422,
        'casino-game-not-available',
        'Saved plays are not available for this game.',
      );
      return;
    }
    const list = ownerPlays(user.id, req.params.courseId, game).map(toWire);
    res.status(200).json(list);
  });

  app.post('/api/market/courses/:courseId/casino/me/saved-plays', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const body = req.body ?? {};
    const { game, name, payload } = body;

    if (typeof game !== 'string' || !SUPPORTED_GAMES.has(game)) {
      problem(
        res,
        422,
        'casino-game-not-available',
        'Saved plays are not available for this game.',
      );
      return;
    }
    const trimmedName = validateName(name);
    if (!trimmedName) {
      problem(res, 400, 'validation-error', 'Invalid name.', {
        errors: [{ field: 'name', message: 'Name must be between 1 and 40 characters.' }],
      });
      return;
    }
    const normalizedPayload = validatePayload(game, payload);
    if (!normalizedPayload) {
      problem(res, 400, 'validation-error', 'Invalid play payload.', {
        errors: [{ field: 'payload', message: 'Invalid play payload.' }],
      });
      return;
    }

    const existing = ownerPlays(user.id, req.params.courseId, game);
    const nameKey = trimmedName.toLocaleLowerCase();
    if (existing.some(item => item.nameKey === nameKey)) {
      problem(
        res,
        409,
        'casino-saved-play-name-taken',
        'A saved play with that name already exists.',
      );
      return;
    }
    if (existing.length >= MAX_PLAYS_PER_GAME) {
      problem(res, 422, 'casino-limit-reached', 'Maximum saved plays per game reached.');
      return;
    }

    const now = new Date().toISOString();
    const record = {
      playId: nextPlayId++,
      ownerId: user.id,
      courseId: req.params.courseId,
      game,
      name: trimmedName,
      nameKey,
      payload: normalizedPayload,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    plays.set(record.playId, record);
    res.status(201).json(toWire(record));
  });

  app.put('/api/market/courses/:courseId/casino/me/saved-plays/:playId', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const playId = Number(req.params.playId);
    const existing = Number.isInteger(playId) ? plays.get(playId) : undefined;
    if (!existing || existing.ownerId !== user.id || existing.courseId !== req.params.courseId) {
      problem(res, 404, 'casino-saved-play-not-found', 'Saved play not found.');
      return;
    }

    const body = req.body ?? {};
    const { name, payload, version } = body;
    const trimmedName = validateName(name);
    if (!trimmedName) {
      problem(res, 400, 'validation-error', 'Invalid name.', {
        errors: [{ field: 'name', message: 'Name must be between 1 and 40 characters.' }],
      });
      return;
    }
    const normalizedPayload = validatePayload(existing.game, payload);
    if (!normalizedPayload) {
      problem(res, 400, 'validation-error', 'Invalid play payload.', {
        errors: [{ field: 'payload', message: 'Invalid play payload.' }],
      });
      return;
    }
    if (!Number.isInteger(version) || version !== existing.version) {
      problem(res, 409, 'casino-version-conflict', 'Saved play version conflict.');
      return;
    }

    const nameKey = trimmedName.toLocaleLowerCase();
    const siblings = ownerPlays(user.id, req.params.courseId, existing.game);
    if (siblings.some(item => item.playId !== existing.playId && item.nameKey === nameKey)) {
      problem(
        res,
        409,
        'casino-saved-play-name-taken',
        'A saved play with that name already exists.',
      );
      return;
    }

    const updated = {
      ...existing,
      name: trimmedName,
      nameKey,
      payload: normalizedPayload,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };
    plays.set(updated.playId, updated);
    res.status(200).json(toWire(updated));
  });

  app.delete('/api/market/courses/:courseId/casino/me/saved-plays/:playId', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const playId = Number(req.params.playId);
    const existing = Number.isInteger(playId) ? plays.get(playId) : undefined;
    if (!existing || existing.ownerId !== user.id || existing.courseId !== req.params.courseId) {
      problem(res, 404, 'casino-saved-play-not-found', 'Saved play not found.');
      return;
    }
    plays.delete(playId);
    res.status(204).end();
  });
}
