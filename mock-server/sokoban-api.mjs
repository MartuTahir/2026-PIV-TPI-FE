/**
 * Sokoban "code gates" mock of the practical-challenge service (G05). Local development ONLY.
 *
 * It implements the rules of the real backend (sokoban package of tpi-practical-challenge) so the
 * whole game can be played without it: walls, box push, locked gates that answer `blocked_by_gate`,
 * regex validation (AND) with `failed_checks`, victory and the informative score
 * `round(resolved / total * 70) + (solved ? 30 : 0)`.
 *
 * Wire format as the real service: snake_case bodies (the app's case converter does the camelCase)
 * and errors as application/problem+json with `type: https://tpi.utn.frc/errors/<slug>`.
 *
 * Endpoints (base /api/practical-challenge/challenges/:challengeId/sokoban):
 *   PUT  /level                       professor: create or replace the level
 *   GET  /level                       professor: read it back, with the patterns
 *   GET  /level/public                student: the level without patterns
 *   POST /attempt/start               idempotent
 *   GET  /attempt
 *   POST /attempt/move                { direction }
 *   POST /attempt/gates/:gateId/attempt   { code, direction }
 *   POST /attempt/reset
 *
 * Every challenge id plays the same demo level (8x6, four gates), except these ids, which force a
 * state so each screen can be reached without restarting the server:
 *   ...-000000000404   the professor has not configured the level (404 sokoban-level-not-configured)
 *   ...-000000000409   every gate attempt answers 409 gate-position-mismatch
 *   ...-000000000500   every request answers 500
 *   ...-0000000000a1   the attempt starts already solved
 *
 * Environment (read at startup):
 *   SOKOBAN_MOCK_SCENARIO=ok|not-configured|mismatch|error500   forces that state for EVERY id
 *   SOKOBAN_MOCK_DELAY_MS=250                                    latency of every answer
 */
import { randomUUID } from 'node:crypto';
import express from 'express';

const BASE = '/api/practical-challenge/challenges/:challengeId/sokoban';
const ERROR_TYPE_PREFIX = 'https://tpi.utn.frc/errors/';
const STUDENT_ID = 'mock-student';
const MAX_CODE_LENGTH = 10_000;
const DIRECTIONS = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

const SCENARIO_BY_SUFFIX = {
  '000000000404': 'not-configured',
  '000000000409': 'mismatch',
  '000000000500': 'error500',
  '0000000000a1': 'solved',
};

const ENV_SCENARIO = process.env.SOKOBAN_MOCK_SCENARIO ?? 'ok';
const DELAY_MS = Number(process.env.SOKOBAN_MOCK_DELAY_MS ?? 250);

/** challengeId -> level. Reset on server restart. */
const levels = new Map();
/** `${challengeId}` -> attempt of the (single) mock student. Reset on server restart. */
const attempts = new Map();

const cell = (row, col) => ({ row, col });
const keyOf = c => `${c.row}:${c.col}`;
const sameCell = (a, b) => a.row === b.row && a.col === b.col;

/** The demo level of the visual reference: an 8x6 room, a crate, a goal and four code gates. */
function demoLevel(challengeId) {
  const width = 8;
  const height = 6;
  const walls = [];
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      if (row === 0 || row === height - 1 || col === 0 || col === width - 1)
        walls.push(cell(row, col));
    }
  }
  return {
    id: randomUUID(),
    challengeId,
    gridWidth: width,
    gridHeight: height,
    walls,
    playerStart: cell(2, 1),
    boxStart: cell(2, 3),
    goal: cell(4, 5),
    gates: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        ...cell(1, 3),
        topic: 'Polimorfismo',
        description: 'Clase Ave con volar(), subclase Pinguino que la sobreescribe.',
        checks: [
          {
            pattern: 'extends\\s+Ave',
            missingMessage: 'Falta una subclase que extienda de Ave (extends Ave).',
          },
          { pattern: '@Override', missingMessage: 'Falta sobreescribir volar() con @Override.' },
        ],
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        ...cell(3, 2),
        topic: 'Colecciones (Map)',
        description: 'Map<String,Integer> con 2 entradas, recorrido con Map.Entry.',
        checks: [
          { pattern: 'new HashMap', missingMessage: 'Falta crear el mapa con new HashMap.' },
          { pattern: 'Map\\.Entry', missingMessage: 'Falta recorrer las entradas con Map.Entry.' },
        ],
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        ...cell(2, 5),
        topic: 'Streams',
        description: 'Suma de los pares de una List<Integer> usando stream().filter().sum().',
        checks: [
          { pattern: '\\.stream\\(\\)', missingMessage: 'Falta abrir el stream con .stream().' },
          { pattern: '\\.filter\\(', missingMessage: 'Falta filtrar los pares con .filter(...).' },
          { pattern: '\\.sum\\(\\)', missingMessage: 'Falta sumar con .sum().' },
        ],
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        ...cell(4, 3),
        topic: 'Excepciones',
        description: 'Lanzá IllegalArgumentException si n<0 y atrapala con try/catch.',
        checks: [
          {
            pattern: 'throw new IllegalArgumentException',
            missingMessage: 'Falta lanzar throw new IllegalArgumentException.',
          },
          {
            pattern: 'catch\\s*\\(',
            missingMessage: 'Falta atrapar la excepción con catch (...).',
          },
        ],
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function scenarioOf(challengeId) {
  if (ENV_SCENARIO !== 'ok') return ENV_SCENARIO;
  const suffix = String(challengeId).split('-').pop();
  return SCENARIO_BY_SUFFIX[suffix] ?? 'ok';
}

function levelOf(challengeId) {
  if (scenarioOf(challengeId) === 'not-configured') return undefined;
  if (!levels.has(challengeId)) levels.set(challengeId, demoLevel(challengeId));
  return levels.get(challengeId);
}

function newAttempt(level, solved = false) {
  return {
    player: { ...level.playerStart },
    dir: 'down',
    box: solved ? { ...level.goal } : { ...level.boxStart },
    unlocked: new Set(solved ? level.gates.map(gate => gate.id) : []),
    solved,
    startedAt: new Date().toISOString(),
    completedAt: solved ? new Date().toISOString() : undefined,
    failedCounts: {},
  };
}

function scoreOf(level, attempt) {
  const total = level.gates.length;
  const resolved = attempt.unlocked.size;
  return (total === 0 ? 0 : Math.round((resolved / total) * 70)) + (attempt.solved ? 30 : 0);
}

function attemptView(level, attempt, blockedGate) {
  const view = {
    challenge_id: level.challengeId,
    player: attempt.player,
    player_dir: attempt.dir,
    box: attempt.box,
    unlocked_gate_ids: [...attempt.unlocked],
    gates_resolved: attempt.unlocked.size,
    total_gates: level.gates.length,
    solved: attempt.solved,
    score: scoreOf(level, attempt),
    started_at: attempt.startedAt,
  };
  if (attempt.completedAt) view.completed_at = attempt.completedAt;
  if (blockedGate) {
    view.blocked_by_gate = {
      id: blockedGate.id,
      topic: blockedGate.topic,
      description: blockedGate.description,
    };
  }
  return view;
}

function publicLevelView(level) {
  return {
    challenge_id: level.challengeId,
    grid_width: level.gridWidth,
    grid_height: level.gridHeight,
    walls: level.walls,
    player_start: level.playerStart,
    box_start: level.boxStart,
    goal: level.goal,
    gates: level.gates.map(({ id, row, col, topic, description }) => ({
      id,
      row,
      col,
      topic,
      description,
    })),
  };
}

function professorLevelView(level) {
  return {
    id: level.id,
    ...publicLevelView(level),
    gates: level.gates.map(gate => ({
      id: gate.id,
      row: gate.row,
      col: gate.col,
      topic: gate.topic,
      description: gate.description,
      checks: gate.checks.map(check => ({
        pattern: check.pattern,
        missing_message: check.missingMessage,
      })),
    })),
    updated_at: level.updatedAt,
  };
}

/** Same rules as MovementEngine: wall, box push, locked gate, free cell. */
function applyMove(level, attempt, directionName) {
  const step = DIRECTIONS[directionName];
  const walls = new Set(level.walls.map(keyOf));
  const gates = new Map(level.gates.map(gate => [keyOf(gate), gate]));
  const isSolid = c =>
    c.row < 0 ||
    c.col < 0 ||
    c.row >= level.gridHeight ||
    c.col >= level.gridWidth ||
    walls.has(keyOf(c));
  const advance = c => ({ row: c.row + step.row, col: c.col + step.col });

  const target = advance(attempt.player);
  let blockedGate;
  if (isSolid(target)) {
    // The player stays.
  } else if (sameCell(target, attempt.box)) {
    const beyond = advance(attempt.box);
    if (!isSolid(beyond) && !gates.has(keyOf(beyond))) {
      attempt.player = target;
      attempt.box = beyond;
    }
  } else {
    const gate = gates.get(keyOf(target));
    if (gate && !attempt.unlocked.has(gate.id)) blockedGate = gate;
    else attempt.player = target;
  }
  attempt.dir = directionName;
  if (sameCell(attempt.box, level.goal) && !attempt.solved) {
    attempt.solved = true;
    attempt.completedAt = new Date().toISOString();
  }
  return blockedGate;
}

function problem(res, status, slug, detail) {
  res
    .status(status)
    .type('application/problem+json')
    .json({
      type: `${ERROR_TYPE_PREFIX}${slug}`,
      title: slug,
      status,
      detail,
      request_id: randomUUID(),
    });
}

/** Structural validation of a level sent by the professor, like the real PUT /level. */
function validateLevel(body) {
  const fail = detail => ({ error: detail });
  const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (!inRange(body?.grid_width, 4, 20) || !inRange(body?.grid_height, 4, 20)) {
    return fail('The grid must be between 4 and 20 cells on each side');
  }
  const inside = c =>
    Number.isInteger(c?.row) &&
    Number.isInteger(c?.col) &&
    c.row >= 0 &&
    c.col >= 0 &&
    c.row < body.grid_height &&
    c.col < body.grid_width;
  const walls = body.walls ?? [];
  const gates = body.gates ?? [];
  const named = [
    ['player_start', body.player_start],
    ['box_start', body.box_start],
    ['goal', body.goal],
  ];
  for (const [name, c] of [
    ...named,
    ...walls.map(w => ['wall', w]),
    ...gates.map(g => ['gate', g]),
  ]) {
    if (!inside(c)) return fail(`The ${name} is outside the grid: ${JSON.stringify(c)}`);
  }
  const seen = new Set(walls.map(keyOf));
  for (const [name, c] of [...named, ...gates.map(g => ['gate', g])]) {
    if (seen.has(keyOf(c)))
      return fail(`The ${name} at ${keyOf(c)} overlaps a wall or another element`);
    seen.add(keyOf(c));
  }
  for (const gate of gates) {
    if (!gate.checks?.length) return fail(`The gate at ${keyOf(gate)} needs at least one check`);
    for (const check of gate.checks) {
      try {
        new RegExp(check.pattern);
      } catch {
        return fail(
          `The pattern ${JSON.stringify(check.pattern)} of the gate at ${keyOf(gate)} is not a valid regex`,
        );
      }
    }
  }
  return { ok: true };
}

/**
 * Registers the Sokoban endpoints on the mock server.
 * @param app the express application
 */
export function registerSokobanMock(app) {
  const router = express.Router({ mergeParams: true });

  router.use((req, res, next) => {
    const { challengeId } = req.params;
    setTimeout(() => {
      if (scenarioOf(challengeId) === 'error500') {
        problem(res, 500, 'internal-error', 'The mock was asked to fail');
        return;
      }
      next();
    }, DELAY_MS);
  });

  const requireLevel = (req, res) => {
    const level = levelOf(req.params.challengeId);
    if (!level)
      problem(
        res,
        404,
        'sokoban-level-not-configured',
        'The professor has not configured the level yet',
      );
    return level;
  };

  const requireAttempt = (req, res, level) => {
    const attempt = attempts.get(req.params.challengeId);
    if (!attempt) problem(res, 404, 'sokoban-attempt-not-started', 'Start the attempt first');
    return attempt && { attempt, level };
  };

  router.put('/level', (req, res) => {
    const checked = validateLevel(req.body);
    if (checked.error) return problem(res, 400, 'invalid-sokoban-level', checked.error);
    const { challengeId } = req.params;
    const level = {
      id: randomUUID(),
      challengeId,
      gridWidth: req.body.grid_width,
      gridHeight: req.body.grid_height,
      walls: req.body.walls ?? [],
      playerStart: req.body.player_start,
      boxStart: req.body.box_start,
      goal: req.body.goal,
      gates: (req.body.gates ?? []).map(gate => ({
        id: randomUUID(),
        row: gate.row,
        col: gate.col,
        topic: gate.topic,
        description: gate.description,
        checks: gate.checks.map(check => ({
          pattern: check.pattern,
          missingMessage: check.missing_message,
        })),
      })),
      updatedAt: new Date().toISOString(),
    };
    levels.set(challengeId, level);
    attempts.delete(challengeId);
    res.json(professorLevelView(level));
  });

  router.get('/level', (req, res) => {
    const level = requireLevel(req, res);
    if (level) res.json(professorLevelView(level));
  });

  router.get('/level/public', (req, res) => {
    const level = requireLevel(req, res);
    if (level) res.json(publicLevelView(level));
  });

  router.post('/attempt/start', (req, res) => {
    const level = requireLevel(req, res);
    if (!level) return;
    const { challengeId } = req.params;
    if (!attempts.has(challengeId)) {
      attempts.set(challengeId, newAttempt(level, scenarioOf(challengeId) === 'solved'));
    }
    res.json(attemptView(level, attempts.get(challengeId)));
  });

  router.get('/attempt', (req, res) => {
    const level = requireLevel(req, res);
    const found = level && requireAttempt(req, res, level);
    if (found) res.json(attemptView(found.level, found.attempt));
  });

  router.post('/attempt/move', (req, res) => {
    const level = requireLevel(req, res);
    const found = level && requireAttempt(req, res, level);
    if (!found) return;
    const direction = String(req.body?.direction ?? '')
      .trim()
      .toLowerCase();
    if (!DIRECTIONS[direction]) {
      return problem(
        res,
        400,
        'invalid-move',
        'The direction must be one of up, down, left or right',
      );
    }
    // Once the box is on the goal the attempt is frozen until it is reset.
    const blocked = found.attempt.solved ? undefined : applyMove(level, found.attempt, direction);
    res.json(attemptView(level, found.attempt, blocked));
  });

  router.post('/attempt/gates/:gateId/attempt', (req, res) => {
    const level = requireLevel(req, res);
    const found = level && requireAttempt(req, res, level);
    if (!found) return;
    const { attempt } = found;
    const direction = String(req.body?.direction ?? '')
      .trim()
      .toLowerCase();
    const code = req.body?.code ?? '';
    if (!DIRECTIONS[direction]) {
      return problem(
        res,
        400,
        'invalid-move',
        'The direction must be one of up, down, left or right',
      );
    }
    if (code.length > MAX_CODE_LENGTH) {
      return problem(
        res,
        400,
        'invalid-gate-attempt',
        `The code must have at most ${MAX_CODE_LENGTH} characters`,
      );
    }
    const gate = level.gates.find(candidate => candidate.id === req.params.gateId);
    if (!gate)
      return problem(
        res,
        404,
        'sokoban-gate-not-found',
        `The gate ${req.params.gateId} does not exist`,
      );
    if (attempt.solved) {
      return res.json({
        passed: attempt.unlocked.has(gate.id),
        failed_checks: [],
        state: attemptView(level, attempt),
      });
    }
    const step = DIRECTIONS[direction];
    const lands = { row: attempt.player.row + step.row, col: attempt.player.col + step.col };
    if (scenarioOf(req.params.challengeId) === 'mismatch' || !sameCell(lands, gate)) {
      return problem(
        res,
        409,
        'gate-position-mismatch',
        `Moving ${direction} from the current position does not reach the gate`,
      );
    }
    if (!attempt.unlocked.has(gate.id)) {
      const failed = gate.checks
        .filter(check => !new RegExp(check.pattern).test(code))
        .map(check => check.missingMessage);
      if (failed.length > 0) {
        attempt.failedCounts[gate.id] = (attempt.failedCounts[gate.id] ?? 0) + 1;
        return res.json({ passed: false, failed_checks: failed });
      }
      attempt.unlocked.add(gate.id);
    }
    applyMove(level, attempt, direction);
    res.json({ passed: true, failed_checks: [], state: attemptView(level, attempt) });
  });

  router.post('/attempt/reset', (req, res) => {
    const level = requireLevel(req, res);
    const found = level && requireAttempt(req, res, level);
    if (!found) return;
    const { failedCounts } = found.attempt;
    const fresh = newAttempt(level);
    fresh.failedCounts = failedCounts;
    attempts.set(req.params.challengeId, fresh);
    res.json(attemptView(level, fresh));
  });

  app.use(BASE, router);
  console.log(
    `🧩 Sokoban mock registered at ${BASE} (scenario: ${ENV_SCENARIO}, delay ${DELAY_MS} ms)`,
  );
}
