/**
 * Mock of the result summary of a delivered THEORETICAL attempt, for local development ONLY.
 *
 * The attempt page (`/challenges/theoretical/attempts/:attemptId`) shows, once the attempt is
 * delivered, a summary of the challenge: verdict, grade, number, time, and what the attempt earned
 * or cost (coins, XP, lives, items). That needs answers from four services, and this module fakes
 * them with the same wire as the real ones (snake_case, same paths, same paging envelope, same
 * `problem+json` errors with `code`):
 *
 * - Tema 04 (theoretical): `GET /api/theoretical-challenge/attempts/{id}/student-view` and `/result`.
 * - Tema 03 (Motor): `GET /api/engine-challenge/challenges/{challengeId}/intentos/{attemptId}`
 *   and `GET /api/engine-challenge/attempts/me` (the title of the challenge).
 * - Accounting: `GET /api/accounting/courses/{courseId}/accounts/me/{coins,lives,items}-movements`.
 * - Roadmap: `GET /api/roadmap/challenges/{challengeId}/world` (it also says the course).
 *
 * The case is chosen by the attempt id, with no code change: `00000000-0000-4000-8000-0000000000NN`
 * (see `CASES` and the table in DEV_MODE.md). Only those test ids are answered here. Any other id
 * falls through (`next()`) to the module that registered the route after this one, so this mock
 * can sit before the others without hiding them.
 *
 * It models the asynchrony: Motor corrects and Accounting writes its movements some seconds after
 * the first time the front asks, so the "processing rewards" states can be seen. That first ask is
 * also the delivery time Motor reports, so reopening the page within 15 s still waits and later it
 * reads once. The ledgers honor `page`, `size` and `from` like Accounting. The clock of a case
 * restarts with `POST /api/theoretical-challenge/attempts/__mock/reset`, or restarting the mock.
 *
 * Run: `npm run mock:auth`, then `npm run dev:theory-attempt-result-mock` (see DEV_MODE.md).
 * Log in as alumno@frc.utn.edu.ar / alumno123 (2FA code 000000). Nothing here is real student data.
 */

const THEORY = '/api/theoretical-challenge/attempts';
const ENGINE = '/api/engine-challenge';
const ACCOUNTING = '/api/accounting/courses';
const ROADMAP = '/api/roadmap';

const ID_PREFIX = '00000000-0000-4000-8000-0000000';
const CONTENT_ID = '2f1c9d6e-0a41-4a55-9d1e-5b6a7c8d9e01';
const SUBMITTED_AT = '2026-10-27T09:58:00Z';
const STARTED_AT = '2026-10-27T09:45:26Z';
const TITLE = 'Cuestionario de herencia y polimorfismo';

/** Test id of an attempt: `NN` is the case. */
export const attemptIdOf = nn => `${ID_PREFIX}000${String(nn).padStart(2, '0')}`;
/** Test id of the challenge of a case. */
export const challengeIdOf = nn => `${ID_PREFIX}100${String(nn).padStart(2, '0')}`;
/** Test id of the course of a case. */
export const courseIdOf = nn => `${ID_PREFIX}200${String(nn).padStart(2, '0')}`;
/** Test id of the course roadmap's world names in case 24: not a cohort, so Accounting has no account. */
export const roadmapCourseIdOf = nn => `${ID_PREFIX}300${String(nn).padStart(2, '0')}`;

/** Case number of an id built by one of the helpers above, or null when it is not a test id. */
const caseOf = (id, group) => {
  const match = new RegExp(`^${ID_PREFIX}${group}(\\d{2})$`).exec(id ?? '');
  const nn = match ? Number(match[1]) : null;
  return nn !== null && CASES[nn] ? nn : null;
};
const caseOfAttempt = id => caseOf(id, '000');
const caseOfChallenge = id => caseOf(id, '100');
const caseOfCourse = id => caseOf(id, '200');
const caseOfRoadmapCourse = id => caseOf(id, '300');

const shieldItem = {
  id: 'inst-shield',
  type: 'SHIELD',
  name: 'Escudo de roble',
  remaining: 0,
  max: 1,
};
const xpBoost = {
  id: 'inst-xp',
  type: 'BOOST_XP',
  name: 'Elixir de sabiduría',
  remaining: 0,
  max: 1,
};
const coinBoost = {
  id: 'inst-coins',
  type: 'BOOST_COINS',
  name: 'Amuleto de monedas',
  remaining: 2,
  max: 3,
};

/** Motor `item_effect` of each item type; the shield is the one that absorbs a failure. */
const EFFECTS = {
  SHIELD: 'ABSORB_FAILURE',
  BOOST_XP: 'XP_BOOST',
  BOOST_COINS: 'COIN_BOOST',
  STREAK_FREEZE: 'STREAK_FREEZE',
};

/** Motor's `submitted_at` of an old attempt: a date-time without a zone, as Motor sends it. */
const OLD_MOTOR_SUBMITTED_AT = SUBMITTED_AT.replace('Z', '');

/** Problem details the case answers with. `code` is mock-only, so the front falls back to the type. */
const problem = (status, slug, code, detail) => ({ status, slug, code, detail });
const FORBIDDEN = problem(
  403,
  'attempt-ownership-forbidden',
  'MOCK_FORBIDDEN',
  'El intento no es tuyo.',
);
const NOT_FOUND = problem(404, 'attempt-not-found', 'MOCK_NOT_FOUND', 'No existe el intento.');
const CONFLICT = problem(409, 'attempt-result-conflict', 'MOCK_CONFLICT', 'El resultado cambió.');
const SERVER_ERROR = problem(500, 'internal-error', 'MOCK_SERVER_ERROR', 'Falló el servicio.');
const ACCOUNT_NOT_FOUND = problem(
  404,
  'account-not-found',
  'MOCK_ACCOUNT_NOT_FOUND',
  'No hay cuenta del alumno en ese curso.',
);

/**
 * Cases, by number. Fields:
 * - `total`/`correct`: questions and questions with every point; the grade is `correct / total * 100`.
 * - `status`: the status of the attempt in Tema 04 (`GRADED`, or `UNDER_REVIEW` for a deferred correction).
 * - `verdict`: Motor's verdict (`PASSED`, `FAILED`, or null).
 * - `attemptNumber`: null for recovery and LLM attempts.
 * - `motor`: when Motor completes (`ms` after the first ask), or `pendingManual`, or an `error`.
 *   `coins` overrides the coins Motor reports (by default the ledger's); `noItems` drops
 *   `reserved_items` and `consumed_item_ids`, like a Motor older than #407.
 * - `ledger`: when Accounting writes (`ms` after the first ask), what it holds, or `never`.
 *   `coinsMs`, `livesMs`, `itemsMs` delay one ledger on its own; `newerMovements` adds that many
 *   coins entries of other attempts after this one.
 * - `reopened`: an attempt delivered days ago (fixed `submitted_at`), so the front reads it once.
 * - `worldCourseMismatch`: roadmap's world names another course (`roadmapCourseIdOf`), for which
 *   Accounting answers 404 in every route, like a course id that is not the cohort.
 * - `coinsError`, `livesError`, `itemsError`: the ledger route fails. `resultError`, `viewError`: the attempt does not load.
 */
export const CASES = {
  1: {
    title: 'Aprobado: monedas, XP y un ítem consumido',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 2,
    motor: { ms: 2000, experience: 120 },
    ledger: { ms: 4000, coins: 50, items: [xpBoost] },
  },
  2: {
    title: 'Desaprobado: perdió una vida',
    total: 4,
    correct: 1,
    status: 'GRADED',
    verdict: 'FAILED',
    attemptNumber: 1,
    motor: { ms: 2000, experience: 0 },
    ledger: { ms: 4000, lifeLost: true },
  },
  3: {
    title: 'Desaprobado: el escudo protegió la vida',
    total: 4,
    correct: 0,
    status: 'GRADED',
    verdict: 'FAILED',
    attemptNumber: 3,
    motor: { ms: 2000, experience: 0 },
    ledger: { ms: 4000, items: [shieldItem] },
  },
  4: {
    title: 'Desaprobado sin rastro de la vida: a los 15 s dice que no se pudo confirmar',
    total: 4,
    correct: 1,
    status: 'GRADED',
    verdict: 'FAILED',
    attemptNumber: 1,
    motor: { ms: 2000, experience: 0 },
    ledger: { ms: 0 },
  },
  5: {
    title: 'Nota parcial: aprobado justo, un ítem perdió una carga',
    total: 4,
    correct: 2,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 2000, experience: 40 },
    ledger: { ms: 4000, coins: 20, items: [coinBoost] },
  },
  6: {
    title: 'Corrección diferida: sin nota todavía',
    total: 4,
    correct: 0,
    status: 'UNDER_REVIEW',
    verdict: null,
    attemptNumber: 1,
    motor: { pendingManual: true },
    ledger: { never: true },
  },
  7: {
    title: 'Los movimientos nunca llegan: se queda en "calculando" y termina en el aviso de demora',
    total: 4,
    correct: 4,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    // Motor announces coins that never reach the ledger, so the front never shows 0.
    motor: { ms: 2000, experience: 150, coins: 80 },
    ledger: { never: true },
  },
  8: {
    title: 'Liquidación lenta: Motor tarda 4 s y Accounting 9 s',
    total: 4,
    correct: 4,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 4000, experience: 150 },
    ledger: { ms: 9000, coins: 80, items: [xpBoost] },
  },
  9: {
    title: 'Falla items-movements: el resumen igual se ve',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 2000, experience: 120 },
    ledger: { ms: 4000, coins: 50 },
    itemsError: SERVER_ERROR,
  },
  10: {
    title: 'Motor responde 403',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { error: FORBIDDEN },
    ledger: { never: true },
  },
  11: {
    title: 'Motor responde 404',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { error: NOT_FOUND },
    ledger: { never: true },
  },
  12: {
    title: 'Motor responde 409',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { error: CONFLICT },
    ledger: { never: true },
  },
  13: {
    title: 'Motor responde 500',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { error: SERVER_ERROR },
    ledger: { never: true },
  },
  14: {
    title: 'Accounting responde 500 en coins-movements',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 2000, experience: 120 },
    ledger: { ms: 4000, coins: 50 },
    coinsError: SERVER_ERROR,
  },
  15: {
    title: 'Intento de recuperatorio: attempt_number null',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: null,
    motor: { ms: 2000, experience: 120 },
    ledger: { ms: 4000, coins: 50 },
  },
  16: {
    title: 'No carga el resultado (500): error de carga de la pantalla',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 2000, experience: 120 },
    ledger: { ms: 4000, coins: 50 },
    resultError: SERVER_ERROR,
  },
  17: {
    title: 'No existe el intento (404 en student-view)',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { error: NOT_FOUND },
    ledger: { never: true },
    viewError: NOT_FOUND,
  },
  19: {
    title: 'Cuatro ítems consumidos: dos consumidos, uno con carga y uno con nombre largo',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 2,
    motor: { ms: 2000, experience: 120 },
    ledger: {
      ms: 4000,
      coins: 50,
      items: [
        xpBoost,
        coinBoost,
        {
          id: 'inst-shield-iron',
          type: 'SHIELD',
          name: 'Escudo de hierro reforzado de la guardia del castillo',
          remaining: 1,
          max: 2,
        },
        // Only to see a fourth item in the list.
        {
          id: 'inst-streak',
          type: 'STREAK_FREEZE',
          name: 'Congelador de racha',
          remaining: 0,
          max: 1,
        },
      ],
    },
  },
  18: {
    title: 'Muchas preguntas: 8 de 10 correctas, aprobado, sin ítems',
    total: 10,
    correct: 8,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 4,
    motor: { ms: 2000, experience: 200 },
    ledger: { ms: 4000, coins: 120 },
  },
  20: {
    title: 'Intento viejo reabierto, con 120 movimientos más nuevos: se lee una vez, sin esperar',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 2,
    reopened: true,
    motor: { ms: 0, experience: 120 },
    ledger: { ms: 0, coins: 50, items: [xpBoost], newerMovements: 120 },
  },
  21: {
    title:
      'El escudo se resuelve antes que el descuento de la vida: termina en "Perdiste una vida"',
    total: 4,
    correct: 0,
    status: 'GRADED',
    verdict: 'FAILED',
    attemptNumber: 3,
    // A Motor without items: the front can only read the item ledger, which must not end the wait.
    motor: { ms: 1000, experience: 0, noItems: true },
    ledger: { itemsMs: 2000, livesMs: 4000, lifeLost: true, items: [shieldItem] },
  },
  22: {
    title: 'Las monedas llegan después del ítem: espera las monedas',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 1000, experience: 120 },
    ledger: { itemsMs: 2000, coinsMs: 6000, coins: 50, items: [xpBoost] },
  },
  23: {
    title:
      'Desaprobado con la vida descontada a los 20 s: primero sin confirmar, al reabrir "Perdiste una vida"',
    total: 4,
    correct: 1,
    status: 'GRADED',
    verdict: 'FAILED',
    attemptNumber: 1,
    motor: { ms: 1000, experience: 0 },
    ledger: { livesMs: 20_000, lifeLost: true },
  },
  24: {
    title:
      'Roadmap nombra otro curso: con ?courseId= lee la cohorte; sin él, Accounting da 404 y dice que no pudo confirmar',
    total: 4,
    correct: 4,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    worldCourseMismatch: true,
    motor: { ms: 1000, experience: 150 },
    ledger: { ms: 2000, coins: 50 },
  },
  25: {
    title: 'Falla solo lives-movements (500): las monedas y los ítems igual se ven',
    total: 4,
    correct: 3,
    status: 'GRADED',
    verdict: 'PASSED',
    attemptNumber: 1,
    motor: { ms: 1000, experience: 120 },
    ledger: { ms: 2000, coins: 50, items: [xpBoost] },
    livesError: SERVER_ERROR,
  },
};

/** Problem+json like the real services: the type names the kind, `code` the cause. */
function sendProblem(res, { status, slug, code, detail }) {
  res.status(status).json({
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail,
    code,
    instance: '',
    request_id: '00000000-0000-4000-8000-00000000ffff',
  });
}

const gradeOf = spec => Math.round((spec.correct / spec.total) * 100);

/** The graded questions of a case: the first `correct` have every point, the rest none. */
function itemsOf(spec) {
  const possible = Math.round(100 / spec.total);
  return Array.from({ length: spec.total }, (_, index) => ({
    item_version_id: 101 + index,
    points_obtained: spec.status === 'UNDER_REVIEW' ? null : index < spec.correct ? possible : 0,
    points_possible: possible,
  }));
}

/**
 * One page of the paging envelope the ledgers use, like Accounting: newest first, only the rows
 * from `from` on (inclusive), cut by `page` and `size`.
 */
function pageOf(content, query) {
  const size = Number(query.size ?? 20);
  const page = Number(query.page ?? 0);
  const from = query.from ? Date.parse(String(query.from)) : null;
  const rows = content
    .filter(row => from === null || Date.parse(row.created_datetime) >= from)
    .sort((a, b) => Date.parse(b.created_datetime) - Date.parse(a.created_datetime));
  return {
    content: rows.slice(page * size, (page + 1) * size),
    page,
    size,
    total_elements: rows.length,
    total_pages: Math.ceil(rows.length / size),
  };
}

/** Milliseconds that passed since the front first asked about an attempt (the clock of the case). */
function createClock(now) {
  const firstAsk = new Map();
  const start = attemptId => {
    if (!firstAsk.has(attemptId)) firstAsk.set(attemptId, now());
    return firstAsk.get(attemptId);
  };
  return {
    start,
    elapsed(attemptId) {
      return now() - start(attemptId);
    },
    reset() {
      firstAsk.clear();
    },
  };
}

/** When the case's attempt was delivered: days ago when reopened, else the first ask. */
const deliveredAt = (spec, clock, attemptId) =>
  spec.reopened ? Date.parse(SUBMITTED_AT) : clock.start(attemptId);

/** The items Motor says Accounting reserved for the attempt, with their effect. */
const reservedOf = spec =>
  (spec.ledger.items ?? []).map(item => ({
    item_instance_id: item.id,
    item_effect: EFFECTS[item.type] ?? null,
  }));

export function registerTheoryAttemptResultMock(app, { requireSession, now = Date.now }) {
  const clock = createClock(now);

  // ---- Tema 04: the attempt itself ---------------------------------------------------------
  app.get(`${THEORY}/:attemptId/student-view`, (req, res, next) => {
    const nn = caseOfAttempt(req.params.attemptId);
    if (nn === null) return next();
    if (!requireSession(req, res)) return;
    const spec = CASES[nn];
    if (spec.viewError) return sendProblem(res, spec.viewError);
    res.json({
      content_id: CONTENT_ID,
      challenge_id: challengeIdOf(nn),
      presentation_mode: 'CLASSIC',
      navigation: 'FREE',
      questions: itemsOf(spec).map((item, index) => ({
        item_version_id: item.item_version_id,
        statement: `Pregunta ${index + 1}: ¿qué pasa cuando una subclase redefine un método?`,
        type: 'TRUE_FALSE',
        points: item.points_possible,
        payload: {},
      })),
      draft: null,
    });
  });

  app.get(`${THEORY}/:attemptId/result`, (req, res, next) => {
    const nn = caseOfAttempt(req.params.attemptId);
    if (nn === null) return next();
    if (!requireSession(req, res)) return;
    const spec = CASES[nn];
    if (spec.resultError) return sendProblem(res, spec.resultError);
    const underReview = spec.status === 'UNDER_REVIEW';
    res.json({
      attempt_id: req.params.attemptId,
      status: spec.status,
      submitted: true,
      correction: underReview ? 'DEFERRED' : 'IMMEDIATE',
      grade: underReview ? null : gradeOf(spec),
      grade_scale: 100,
      submitted_at: SUBMITTED_AT,
      manually_adjusted: false,
      items: itemsOf(spec),
    });
  });

  app.post(`${THEORY}/__mock/reset`, (_req, res) => {
    clock.reset();
    res.status(204).end();
  });

  // ---- Tema 03 (Motor): the title and the attempt ---------------------------------------------
  app.get(`${ENGINE}/attempts/me`, (req, res, next) => {
    // The page asks for the newest attempts and looks its own up in them: answer when the student
    // opens a test attempt, which the referer path names; otherwise let the next module answer.
    const referer = String(req.headers.referer ?? '');
    const attemptId = /attempts\/([0-9a-f-]{36})/.exec(referer)?.[1] ?? null;
    const nn = caseOfAttempt(attemptId);
    if (nn === null) return next();
    if (!requireSession(req, res)) return;
    res.json({
      ...pageOf(
        [
          {
            challenge_id: challengeIdOf(nn),
            course_id: courseIdOf(nn),
            title: TITLE,
            type: 'THEORETICAL',
            detail: { attempt_id: attemptId, attempt_number: CASES[nn].attemptNumber },
          },
        ],
        req.query,
      ),
    });
  });

  app.get(`${ENGINE}/challenges/:challengeId/intentos/:attemptId`, (req, res, next) => {
    const nn = caseOfAttempt(req.params.attemptId);
    if (nn === null) return next();
    if (!requireSession(req, res)) return;
    const spec = CASES[nn];
    const { attemptId } = req.params;
    const delivered = deliveredAt(spec, clock, attemptId);
    const base = {
      attempt_id: attemptId,
      challenge_id: req.params.challengeId,
      course_id: courseIdOf(nn),
      student_id: '00000000-0000-4000-8000-000000000004',
      attempt_number: spec.attemptNumber,
      started_at: STARTED_AT,
      // The old attempt carries Motor's own form (no zone); the others are stamped when first asked.
      submitted_at: spec.reopened ? OLD_MOTOR_SUBMITTED_AT : new Date(delivered).toISOString(),
      closure_reason: null,
      // Motor reports the reserved items while it corrects, and what was consumed once it closes.
      ...(spec.motor.noItems ? {} : { reserved_items: reservedOf(spec), consumed_item_ids: [] }),
    };
    if (spec.motor.error) return sendProblem(res, spec.motor.error);
    if (spec.motor.pendingManual) {
      return res.json({
        ...base,
        status: 'PENDING_MANUAL',
        completed_at: null,
        resolution_duration_seconds: null,
        score: null,
        verdict: null,
        coins: null,
        experience: null,
      });
    }
    // While Motor corrects, the score, the verdict, the coins and the experience are still null.
    if (clock.elapsed(attemptId) < spec.motor.ms) {
      return res.json({
        ...base,
        status: 'EVALUATING',
        completed_at: null,
        resolution_duration_seconds: null,
        score: null,
        verdict: null,
        coins: null,
        experience: null,
      });
    }
    res.json({
      ...base,
      status: 'COMPLETED',
      completed_at: SUBMITTED_AT,
      resolution_duration_seconds: 754,
      score: gradeOf(spec),
      verdict: spec.verdict,
      coins: spec.motor.coins ?? spec.ledger.coins ?? 0,
      experience: spec.motor.experience,
      ...(spec.motor.noItems
        ? {}
        : { consumed_item_ids: (spec.ledger.items ?? []).map(item => item.id) }),
    });
  });

  // ---- Accounting: the three ledgers of the course ---------------------------------------------
  /** Whether Accounting already wrote one ledger (`coins`, `lives`, `items`) of the case. */
  const writtenIn = (spec, attemptId, kind) =>
    !spec.ledger.never &&
    clock.elapsed(attemptId) >= (spec.ledger[`${kind}Ms`] ?? spec.ledger.ms ?? 0);

  /** The attempt of a ledger request: the case's attempt, once Accounting would have written it. */
  const ledgerOf = (req, res, kind, errorOf) => {
    if (caseOfRoadmapCourse(req.params.courseId) !== null) {
      if (requireSession(req, res)) sendProblem(res, ACCOUNT_NOT_FOUND);
      return false;
    }
    const nn = caseOfCourse(req.params.courseId);
    if (nn === null) return null;
    if (!requireSession(req, res)) return false;
    const spec = CASES[nn];
    const error = errorOf(spec);
    if (error) {
      sendProblem(res, error);
      return false;
    }
    const attemptId = attemptIdOf(nn);
    const written = writtenIn(spec, attemptId, kind);
    const at = new Date(deliveredAt(spec, clock, attemptId)).toISOString();
    return { nn, spec, attemptId, written, at };
  };

  // The account of the course: the hearts of the summary need the most lives the student can have.
  app.get(`${ACCOUNTING}/:courseId/accounts/me`, (req, res, next) => {
    if (caseOfRoadmapCourse(req.params.courseId) !== null) {
      if (requireSession(req, res)) sendProblem(res, ACCOUNT_NOT_FOUND);
      return;
    }
    const nn = caseOfCourse(req.params.courseId);
    if (nn === null) return next();
    if (!requireSession(req, res)) return;
    const spec = CASES[nn];
    const attemptId = attemptIdOf(nn);
    const lost = spec.ledger.lifeLost && writtenIn(spec, attemptId, 'lives');
    res.json({
      available_balance: 130 + (spec.ledger.coins ?? 0),
      total_balance: 130 + (spec.ledger.coins ?? 0),
      reserved_balance: 0,
      current_lives: lost ? 2 : 3,
      max_lives: 3,
      reserved_lives: 0,
      total_lives_lost: lost ? 1 : 0,
      is_active: true,
    });
  });

  app.get(`${ACCOUNTING}/:courseId/accounts/me/coins-movements`, (req, res, next) => {
    const ledger = ledgerOf(req, res, 'coins', spec => spec.coinsError);
    if (ledger === null) return next();
    if (ledger === false) return;
    const { spec, attemptId, written, at } = ledger;
    // Rewards of later attempts, one minute apart: they push this attempt's entry to a later page.
    const newer = Array.from({ length: spec.ledger.newerMovements ?? 0 }, (_, index) => ({
      id: `coin-newer-${index}`,
      amount: 10,
      balance_after: 130,
      movement_type: 'CHALLENGE_CREDIT',
      source_reference_id: `00000000-0000-4000-8000-0000000a${String(index).padStart(4, '0')}`,
      description: 'Recompensa de un intento posterior',
      created_datetime: new Date(Date.parse(at) + (index + 1) * 60_000).toISOString(),
      reversion_of_id: null,
      reversed_by_entry_id: null,
    }));
    const content = [
      ...newer,
      ...(written && spec.ledger.coins
        ? [
            {
              id: `coin-${attemptId}`,
              amount: spec.ledger.coins,
              balance_after: 130 + spec.ledger.coins,
              movement_type: 'CHALLENGE_CREDIT',
              source_reference_id: attemptId,
              description: 'Recompensa por desafío',
              created_datetime: at,
              reversion_of_id: null,
              reversed_by_entry_id: null,
            },
          ]
        : []),
      {
        id: 'coin-noise',
        amount: 30,
        balance_after: 130,
        movement_type: 'CHALLENGE_CREDIT',
        source_reference_id: '00000000-0000-4000-8000-00000000aaaa',
        description: 'Recompensa de otro intento',
        created_datetime: '2026-10-20T10:00:00Z',
        reversion_of_id: null,
        reversed_by_entry_id: null,
      },
    ];
    res.json(pageOf(content, req.query));
  });

  app.get(`${ACCOUNTING}/:courseId/accounts/me/lives-movements`, (req, res, next) => {
    const ledger = ledgerOf(req, res, 'lives', spec => spec.livesError);
    if (ledger === null) return next();
    if (ledger === false) return;
    const { spec, attemptId, written, at } = ledger;
    const base = {
      description: null,
      reversion_of_id: null,
      reversed_by_entry_id: null,
    };
    const content = [
      ...(written && spec.ledger.lifeLost
        ? [
            {
              ...base,
              id: `life-${attemptId}`,
              quantity: -1,
              lives_after: 2,
              movement_type: 'CHALLENGE_DEDUCT',
              source_reference_id: attemptId,
              created_datetime: at,
            },
          ]
        : []),
      {
        ...base,
        id: 'life-initial',
        quantity: 3,
        lives_after: 3,
        movement_type: 'INITIAL_CREDIT',
        source_reference_id: null,
        created_datetime: '2026-09-01T10:00:00Z',
      },
    ];
    res.json(pageOf(content, req.query));
  });

  app.get(`${ACCOUNTING}/:courseId/accounts/me/items-movements`, (req, res, next) => {
    const ledger = ledgerOf(req, res, 'items', spec => spec.itemsError);
    if (ledger === null) return next();
    if (ledger === false) return;
    const { spec, attemptId, written, at } = ledger;
    const used = written ? (spec.ledger.items ?? []) : [];
    const content = [
      ...used.map(item => ({
        id: `item-${item.id}-${attemptId}`,
        item_instance_id: item.id,
        item_name: item.name,
        item_type: item.type,
        movement_type: 'RESOLVED',
        remaining_uses_after: item.remaining,
        max_charges: item.max,
        challenge_id: attemptId,
        order_id: '00000000-0000-4000-8000-00000000bbbb',
        created_datetime: at,
      })),
      {
        id: 'item-acquired',
        item_instance_id: 'inst-noise',
        item_name: 'Escudo de roble',
        item_type: 'SHIELD',
        movement_type: 'ACQUIRED',
        remaining_uses_after: 1,
        max_charges: 1,
        challenge_id: null,
        order_id: '00000000-0000-4000-8000-00000000bbbb',
        created_datetime: '2026-09-02T10:00:00Z',
      },
    ];
    res.json(pageOf(content, req.query));
  });

  // ---- Roadmap: the world of the challenge, which also says its course ---------------------------
  app.get(`${ROADMAP}/challenges/:challengeId/world`, (req, res, next) => {
    const nn = caseOfChallenge(req.params.challengeId);
    if (nn === null) return next();
    if (!requireSession(req, res)) return;
    res.json({
      data: {
        challenge_id: req.params.challengeId,
        section_id: '00000000-0000-4000-8000-00000000cccc',
        course_id: CASES[nn].worldCourseMismatch ? roadmapCourseIdOf(nn) : courseIdOf(nn),
        world: 'MEADOW',
      },
      message: 'OK',
      success: true,
      timestamp: SUBMITTED_AT,
    });
  });
}
