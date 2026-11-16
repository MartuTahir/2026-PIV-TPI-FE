/**
 * Mock of `/api/llm/courses/:courseId/calibration-copilot/*` (copilot contract v1, llm-service K1),
 * registered by `llm-calibration-api.mjs`. Snake_case like the real service: `server.mjs` leaves
 * these routes untouched (`CALIBRATION_WIRE`).
 *
 * Turns advance one step per read: a message is PENDING when it is accepted, then RUNNING with
 * phase READING_CONTEXT, RUNNING with DRAFTING, and SUCCEEDED on the third read. Generating
 * conversations and rehearsing them report progress (n of N) and end on the last one. A message
 * that contains `#fallar` ends FAILED with COPILOT_PROVIDER_UNAVAILABLE, to test the error path.
 *
 * The answers follow the stage script of `copiloto-prompt-v1.md` §3 (a fixed script, not a model).
 * Every session belongs to the teacher who created it: another teacher gets 404, as in the contract.
 */

import { randomUUID } from 'node:crypto';

const BASE = /^\/api\/llm\/courses\/([^/]+)\/calibration-copilot(\/.*)?$/;
const TURN_LIMIT = 40;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_CRITERION_LENGTH = 40;
const STAGE_ORDER = ['SCOPE', 'FOCUS', 'CRITERIA', 'SKILLS', 'CASES', 'REHEARSAL', 'SUMMARY'];
const CLOSED = ['DONE', 'ABANDONED'];
const CHECKLIST_OF = {
  SCOPE: ['SCOPE_SET'],
  FOCUS: ['DIMENSIONS_COUNT', 'WEIGHTS_SUM_100'],
  CRITERIA: ['CRITERIA_ALL'],
  SKILLS: ['SKILLS_DECIDED'],
  CASES: ['CASES_COUNT', 'CASE_NOTES_CONFIRMED'],
  REHEARSAL: ['REHEARSAL_DONE'],
  SUMMARY: ['SUMMARY_APPROVED'],
};
/** The dimensions the mock proposes in FOCUS, with weights that sum 100. */
const PROPOSED = [
  { key: 'autonomia', name: 'Autonomía', weight: 30 },
  { key: 'claridad', name: 'Claridad', weight: 40 },
  { key: 'correccion', name: 'Corrección', weight: 30 },
];
const CRITERION_TEXT = {
  autonomia:
    'Intenta resolver antes de preguntar y solo pide ayuda después de probar al menos una idea.',
  claridad:
    'Explica con sus palabras qué hace cada paso y por qué lo hace así, citando el error exacto.',
  correccion:
    'El código que propone funciona en los casos de borde, incluidos la lista vacía y el último elemento.',
};

const sumWeights = dimensions => dimensions.reduce((total, item) => total + item.weight, 0);

/** The checklist of the session as the backend builds it (the items are derived, not stored). */
function checklistOf(session) {
  const draft = session.bundle_draft;
  const done = {
    SCOPE_SET: draft.kind !== null,
    DIMENSIONS_COUNT: draft.dimensions.length >= 2,
    WEIGHTS_SUM_100: draft.dimensions.length > 0 && sumWeights(draft.dimensions) === 100,
    CRITERIA_ALL:
      draft.dimensions.length > 0 &&
      draft.dimensions.every(item => item.description.length >= MIN_CRITERION_LENGTH),
    SKILLS_DECIDED: session.skills_decision !== 'PENDING',
    CASES_COUNT: session.case_status.length > 0,
    CASE_NOTES_CONFIRMED:
      session.case_status.length > 0 &&
      session.case_status.every(item => item.status === 'CONFIRMED'),
    REHEARSAL_DONE:
      session.case_status.length > 0 &&
      session.case_status.every(item => item.rehearsal === 'DONE' || item.rehearsal === 'SKIPPED'),
    SUMMARY_APPROVED: session.summary_approved,
  };
  return STAGE_ORDER.map(stage => {
    const items = CHECKLIST_OF[stage].map(code => ({
      code,
      done: done[code],
      detail: code === 'WEIGHTS_SUM_100' ? { sum: sumWeights(draft.dimensions) } : null,
    }));
    return { stage, items, complete: items.every(item => item.done) };
  });
}

/** The answer of one read of a session: the public shape, without the mock's own bookkeeping. */
function sessionOut(session) {
  return {
    id: session.id,
    course_id: session.course_id,
    challenge_id: session.challenge_id,
    stage: session.stage,
    revision: session.revision,
    turn_count: session.turn_count,
    turn_limit: TURN_LIMIT,
    expires_at: session.expires_at,
    bundle_draft: session.bundle_draft,
    checklist: checklistOf(session),
    case_status: session.case_status,
    edits: session.edits,
    skills_decision: session.skills_decision,
    summary_approved: session.summary_approved,
    turns: session.turns.slice(-20),
    pending_turn: session.pending ? session.pending.view : null,
  };
}

function turnOut(turn) {
  return turn.view;
}

/** Writes an RFC 7807 problem with the copilot `code` (the front never shows `detail`). */
function problem(res, status, code, title, extra = {}) {
  res
    .status(status)
    .type('application/problem+json')
    .json({ type: 'about:blank', title, status, detail: title, code, ...extra });
}

function validation(res, errors) {
  problem(res, 400, 'COPILOT_VALIDATION', 'La petición no es válida.', { errors });
}

/** @returns the answer of the copilot for a teacher message, by stage (the script of §3) */
function scriptFor(session, text) {
  const stage = session.stage;
  const lower = text.toLowerCase();
  if (stage === 'SCOPE') {
    const kind = session.challenge_id ? 'CHALLENGE' : 'COURSE';
    return {
      message: 'Vamos a calibrar. ¿Usás la rúbrica del curso o hacés una propia?',
      patch: [{ op: 'set_scope', kind }],
      quick_options: ['Usar la del curso', 'Hacer una propia'],
      stage_suggestion: 'FOCUS',
    };
  }
  if (stage === 'FOCUS') {
    const removed = PROPOSED.find(
      item => lower.includes('sac') && lower.includes(item.name.toLowerCase()),
    );
    if (removed) {
      return {
        message: `Saqué ${removed.name}. Los pesos siguen sumando 100.`,
        patch: [{ op: 'remove_dimension', key: removed.key }],
        quick_options: ['Dejar así'],
        stage_suggestion: null,
      };
    }
    return {
      message: 'Propongo Autonomía, Claridad y Corrección, con pesos que suman 100.',
      patch: PROPOSED.map(item => ({
        op: 'upsert_dimension',
        key: item.key,
        name: item.name,
        weight: item.weight,
        description: CRITERION_TEXT[item.key],
      })),
      quick_options: ['Proponé vos los criterios', 'Cambiar pesos'],
      stage_suggestion: 'CRITERIA',
    };
  }
  if (stage === 'CRITERIA') {
    const patch = session.bundle_draft.dimensions
      .filter(item => item.description.length < MIN_CRITERION_LENGTH)
      .map(item => ({
        op: 'upsert_dimension',
        key: item.key,
        name: item.name,
        weight: item.weight,
        description: CRITERION_TEXT[item.key] ?? CRITERION_TEXT.claridad,
      }));
    return {
      message: 'Escribí un criterio por dimensión con conductas que se vean en la conversación.',
      patch,
      quick_options: ['Está bien así'],
      stage_suggestion: 'SKILLS',
    };
  }
  if (stage === 'SKILLS') {
    return {
      message: 'Sin skills el evaluador usa solo la rúbrica. Pasemos a las conversaciones.',
      patch: [{ op: 'set_skills_decision', use_skills: /\bsi\b/.test(lower) }],
      quick_options: ['Armá cuatro'],
      stage_suggestion: 'CASES',
    };
  }
  if (stage === 'CASES') {
    return {
      message: 'Armá las conversaciones con el botón de generar; te aviso cuando estén.',
      patch: [],
      quick_options: [],
      stage_suggestion: null,
    };
  }
  if (stage === 'REHEARSAL') {
    return {
      message: 'Ensayé las conversaciones. ¿Ajustamos un criterio o una nota?',
      patch: [],
      quick_options: ['Todo bien'],
      stage_suggestion: 'SUMMARY',
    };
  }
  if (stage === 'SUMMARY') {
    return {
      message: 'Todo listo. Revisá el resumen y aprobalo para seguir.',
      patch: [],
      quick_options: [],
      stage_suggestion: null,
    };
  }
  return {
    message: 'No tengo una propuesta para este paso.',
    patch: [],
    quick_options: [],
    stage_suggestion: null,
  };
}

/** Applies a patch to the session. Returns the first problem, or null when every op applied. */
function applyOps(session, ops, author, turnNo) {
  const teacherOnly = new Set([
    'set_case_note',
    'confirm_case_notes',
    'skip_rehearsal',
    'approve_summary',
  ]);
  for (const [index, op] of ops.entries()) {
    if (author === 'COPILOT' && teacherOnly.has(op.op)) {
      return { path: `patch[${index}].op`, code: 'not_allowed_for_author' };
    }
    const path = `patch[${index}]`;
    switch (op.op) {
      case 'set_scope':
        session.bundle_draft.kind = op.kind;
        session.bundle_draft.challenge_id = op.kind === 'CHALLENGE' ? session.challenge_id : null;
        break;
      case 'upsert_dimension': {
        const dimensions = session.bundle_draft.dimensions;
        const current = dimensions.find(item => item.key === op.key);
        const next = { key: op.key, name: op.name, weight: op.weight, description: op.description };
        if (current) Object.assign(current, next);
        else dimensions.push(next);
        session.edits = session.edits.filter(
          edit => edit.path !== `dimensions[${op.key}].description`,
        );
        session.edits.push({
          path: `dimensions[${op.key}].description`,
          by: author,
          turn_no: turnNo,
        });
        break;
      }
      case 'remove_dimension':
        session.bundle_draft.dimensions = session.bundle_draft.dimensions.filter(
          item => item.key !== op.key,
        );
        break;
      case 'set_teacher_prompt':
        session.bundle_draft.teacher_prompt = String(op.text ?? '');
        break;
      case 'select_skill':
      case 'attach_skill_markdown':
        break;
      case 'set_skills_decision':
        session.skills_decision = op.use_skills ? 'USE' : 'SKIP';
        break;
      case 'set_case_note': {
        const item = session.case_status[op.case];
        if (!item) return { path: `${path}.case`, code: 'unknown_case' };
        item.status = 'TO_REVIEW';
        if (item.rehearsal === 'DONE') item.rehearsal = 'STALE';
        break;
      }
      case 'confirm_case_notes': {
        const item = session.case_status[op.case];
        if (!item) return { path: `${path}.case`, code: 'unknown_case' };
        item.status = 'CONFIRMED';
        break;
      }
      case 'skip_rehearsal': {
        const item = session.case_status[op.case];
        if (!item) return { path: `${path}.case`, code: 'unknown_case' };
        item.rehearsal = 'SKIPPED';
        break;
      }
      case 'approve_summary':
        session.summary_approved = true;
        break;
      default:
        return { path: `${path}.op`, code: 'unknown_op' };
    }
  }
  return null;
}

/**
 * @param app the express app to register the routes on
 * @param options.requireSession answers the signed-in user, or sends 401 and returns null
 */
export function registerCalibrationCopilotMock(app, { requireSession }) {
  /** Sessions of every course, in memory; a restart of the mock forgets them. */
  const sessions = new Map();

  const ownSession = (ctx, id) => {
    const session = sessions.get(id);
    return session && session.owner === ctx.user.id && session.course_id === ctx.courseId
      ? session
      : null;
  };

  const newTurn = (session, fields) => {
    session.turn_no = (session.turn_no ?? 0) + 1;
    const view = {
      id: randomUUID(),
      turn_no: session.turn_no,
      author: 'COPILOT',
      text: '',
      focus: null,
      status: 'PENDING',
      phase: null,
      progress: null,
      error_code: null,
      quick_options: [],
      stage_suggestion: null,
      patch: [],
      created_at: new Date().toISOString(),
      ...fields.view,
    };
    const turn = { view, ...fields.work };
    session.turns.push(view);
    session.works.set(view.id, turn);
    session.pending = turn;
    return view;
  };

  const newSession = (ctx, challengeId) => {
    const session = {
      id: randomUUID(),
      owner: ctx.user.id,
      course_id: ctx.courseId,
      challenge_id: challengeId,
      stage: 'SCOPE',
      revision: 1,
      turn_count: 0,
      turn_no: 0,
      expires_at: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      bundle_draft: {
        schema_version: 2,
        kind: null,
        challenge_id: challengeId,
        teacher_prompt: '',
        skills: [],
        dimensions: [],
        golden_cases: [],
      },
      case_status: [],
      edits: [],
      skills_decision: 'PENDING',
      summary_approved: false,
      turns: [],
      works: new Map(),
      keys: new Map(),
      pending: null,
    };
    sessions.set(session.id, session);
    const opening = {
      text: '¿Qué querés calibrar: este desafío o todo el curso?',
      quick_options: ['Este desafío', 'Todo el curso'],
    };
    session.turns.push({
      id: randomUUID(),
      turn_no: 0,
      author: 'COPILOT',
      text: opening.text,
      focus: null,
      status: 'SUCCEEDED',
      phase: null,
      progress: null,
      error_code: null,
      quick_options: opening.quick_options,
      stage_suggestion: null,
      patch: [],
      created_at: new Date().toISOString(),
    });
    return session;
  };

  /** Advances the pending turn one step; the copilot's chat turn ends on its third read. */
  const advance = (session, turn) => {
    const view = turn.view;
    turn.reads = (turn.reads ?? 0) + 1;
    if (turn.kind === 'chat') {
      if (turn.reads === 1) {
        view.status = 'RUNNING';
        view.phase = 'READING_CONTEXT';
        return;
      }
      if (turn.reads === 2) {
        view.phase = 'DRAFTING';
        return;
      }
      session.pending = null;
      if (turn.fail) {
        view.status = 'FAILED';
        view.phase = null;
        view.error_code = 'COPILOT_PROVIDER_UNAVAILABLE';
        return;
      }
      const script = scriptFor(session, turn.teacherText);
      const problemFound = applyOps(session, script.patch, 'COPILOT', view.turn_no);
      view.status = 'SUCCEEDED';
      view.phase = null;
      view.text = script.message;
      view.quick_options = script.quick_options;
      view.stage_suggestion = script.stage_suggestion;
      view.patch = problemFound ? [] : script.patch;
      session.turn_count += 1;
      session.revision += 1;
      // The copilot only suggests the next stage (`stage_suggestion`); the teacher moves the stage.
      return;
    }
    if (turn.kind === 'cases') {
      const total = turn.total;
      view.status = 'RUNNING';
      view.phase = 'GENERATING_CASE';
      view.progress = { current: Math.min(turn.reads, total), total };
      if (turn.reads < total) return;
      session.pending = null;
      for (let i = 0; i < total; i += 1) {
        session.case_status.push({
          index: session.case_status.length,
          status: 'TO_REVIEW',
          rehearsal: 'NONE',
          rehearsal_scores: null,
        });
      }
      view.status = 'SUCCEEDED';
      view.phase = null;
      view.progress = { current: total, total };
      session.revision += 1;
      return;
    }
    if (turn.kind === 'rehearse') {
      const total = turn.indexes.length;
      view.status = 'RUNNING';
      view.phase = 'REHEARSING_CASE';
      view.progress = { current: Math.min(turn.reads, total), total };
      if (turn.reads < total) return;
      session.pending = null;
      for (const index of turn.indexes) {
        const item = session.case_status[index];
        item.rehearsal = 'DONE';
        item.rehearsal_scores = { claridad: 70 - index * 5, autonomia: 40 + index * 5 };
      }
      view.status = 'SUCCEEDED';
      view.phase = null;
      view.progress = { current: total, total };
      session.revision += 1;
    }
  };

  /** Answers the first read of a turn that finished: the turn, and the session when it ended. */
  const readTurn = (session, turn) => {
    if (turn.view.status === 'PENDING' || turn.view.status === 'RUNNING') {
      advance(session, turn);
    }
    const ended = turn.view.status === 'SUCCEEDED' || turn.view.status === 'FAILED';
    return { turn: turnOut(turn), session: ended ? sessionOut(session) : null };
  };

  const checkWrite = (ctx, res, session, body) => {
    if (body.revision !== session.revision) {
      problem(res, 409, 'COPILOT_REVISION_CONFLICT', 'La conversación cambió.', {
        current_revision: session.revision,
      });
      return false;
    }
    return true;
  };

  const handleRoute = (ctx, req, res, rest) => {
    const method = req.method;
    const body = req.body ?? {};
    const key = req.get('Idempotency-Key');
    let match;

    if (method === 'POST' && rest === '/sessions') {
      if (
        body.challenge_id !== undefined &&
        body.challenge_id !== null &&
        typeof body.challenge_id !== 'string'
      ) {
        return validation(res, [{ path: 'challenge_id', code: 'type' }]);
      }
      const challengeId = body.challenge_id ?? null;
      const active = [...sessions.values()].find(
        item =>
          item.owner === ctx.user.id &&
          item.course_id === ctx.courseId &&
          item.challenge_id === challengeId &&
          !CLOSED.includes(item.stage),
      );
      if (active) return res.status(200).json(sessionOut(active));
      return res.status(201).json(sessionOut(newSession(ctx, challengeId)));
    }

    if (method === 'GET' && rest === '/sessions/active') {
      const challengeId =
        typeof req.query.challenge_id === 'string' ? req.query.challenge_id : null;
      const active = [...sessions.values()].find(
        item =>
          item.owner === ctx.user.id &&
          item.course_id === ctx.courseId &&
          item.challenge_id === challengeId &&
          !CLOSED.includes(item.stage),
      );
      if (!active)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No hay una conversación activa.');
      return res.json(sessionOut(active));
    }

    if ((match = /^\/sessions\/([^/]+)$/.exec(rest))) {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      if (method === 'GET') return res.json(sessionOut(session));
      if (method === 'DELETE') {
        sessions.delete(session.id);
        return res.status(204).end();
      }
    }

    if ((match = /^\/sessions\/([^/]+)\/turns$/.exec(rest)) && method === 'POST') {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      if (!key) return validation(res, [{ path: 'Idempotency-Key', code: 'required' }]);
      const replay = session.keys.get(`turn:${key}`);
      if (replay) return res.status(202).json(turnOut(session.works.get(replay)));
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (text === '' || text.length > 2000)
        return validation(res, [{ path: 'text', code: 'length' }]);
      if (body.focus !== undefined && body.focus !== null && typeof body.focus !== 'string') {
        return validation(res, [{ path: 'focus', code: 'type' }]);
      }
      if (!checkWrite(ctx, res, session, body)) return undefined;
      if (session.pending) {
        return problem(res, 409, 'COPILOT_TURN_IN_PROGRESS', 'Ya hay un turno en curso.');
      }
      if (session.turn_count >= TURN_LIMIT) {
        return problem(res, 429, 'COPILOT_TURN_LIMIT_REACHED', 'Llegaste al máximo de mensajes.');
      }
      const teacherTurn = {
        id: randomUUID(),
        turn_no: (session.turn_no ?? 0) + 1,
        author: 'TEACHER',
        text,
        focus: body.focus ?? null,
        status: 'SUCCEEDED',
        phase: null,
        progress: null,
        error_code: null,
        quick_options: [],
        stage_suggestion: null,
        patch: [],
        created_at: new Date().toISOString(),
      };
      session.turn_no = teacherTurn.turn_no;
      session.turns.push(teacherTurn);
      const view = newTurn(session, {
        view: {},
        work: { kind: 'chat', teacherText: text, fail: text.includes('#fallar') },
      });
      session.keys.set(`turn:${key}`, view.id);
      return res.status(202).json(turnOut(session.works.get(view.id)));
    }

    if ((match = /^\/sessions\/([^/]+)\/turns\/([^/]+)$/.exec(rest)) && method === 'GET') {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      const turn = session.works.get(match[2]);
      if (!turn) return problem(res, 404, 'COPILOT_TURN_NOT_FOUND', 'No encontramos ese turno.');
      return res.json(readTurn(session, turn));
    }

    if ((match = /^\/sessions\/([^/]+)\/draft$/.exec(rest)) && method === 'PATCH') {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      if (!key) return validation(res, [{ path: 'Idempotency-Key', code: 'required' }]);
      if (!Array.isArray(body.patch)) return validation(res, [{ path: 'patch', code: 'type' }]);
      if (!checkWrite(ctx, res, session, body)) return undefined;
      const problemFound = applyOps(session, body.patch, 'TEACHER', session.turn_no ?? 0);
      if (problemFound) return validation(res, [problemFound]);
      session.revision += 1;
      return res.json(sessionOut(session));
    }

    if ((match = /^\/sessions\/([^/]+)\/stage$/.exec(rest)) && method === 'POST') {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      const target = body.stage;
      if (!STAGE_ORDER.includes(target))
        return validation(res, [{ path: 'stage', code: 'unknown' }]);
      if (!checkWrite(ctx, res, session, body)) return undefined;
      const current = STAGE_ORDER.indexOf(session.stage);
      const next = STAGE_ORDER.indexOf(target);
      if (next > current) {
        if (next > current + 1) return validation(res, [{ path: 'stage', code: 'not_next' }]);
        const complete = checklistOf(session).find(item => item.stage === session.stage)?.complete;
        if (!complete)
          return problem(res, 409, 'COPILOT_STAGE_INCOMPLETE', 'Falta completar el paso.');
      }
      session.stage = target;
      session.revision += 1;
      return res.json(sessionOut(session));
    }

    if ((match = /^\/sessions\/([^/]+)\/cases:generate$/.exec(rest)) && method === 'POST') {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      if (!Array.isArray(body.cases) || body.cases.length < 1 || body.cases.length > 6) {
        return validation(res, [{ path: 'cases', code: 'length' }]);
      }
      if (!checkWrite(ctx, res, session, body)) return undefined;
      if (session.pending)
        return problem(res, 409, 'COPILOT_TURN_IN_PROGRESS', 'Ya hay un turno en curso.');
      const view = newTurn(session, {
        view: { phase: 'GENERATING_CASE', progress: { current: 0, total: body.cases.length } },
        work: { kind: 'cases', total: body.cases.length },
      });
      return res.status(202).json(turnOut(session.works.get(view.id)));
    }

    if (
      (match = /^\/sessions\/([^/]+)\/cases(?:\/(\d+))?:rehearse$/.exec(rest)) &&
      method === 'POST'
    ) {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      if (!checkWrite(ctx, res, session, body)) return undefined;
      if (session.pending)
        return problem(res, 409, 'COPILOT_TURN_IN_PROGRESS', 'Ya hay un turno en curso.');
      const indexes =
        match[2] === undefined ? session.case_status.map((_, i) => i) : [Number(match[2])];
      if (indexes.length === 0 || indexes.some(index => !session.case_status[index])) {
        return validation(res, [{ path: 'case', code: 'unknown' }]);
      }
      const view = newTurn(session, {
        view: { phase: 'REHEARSING_CASE', progress: { current: 0, total: indexes.length } },
        work: { kind: 'rehearse', indexes },
      });
      return res.status(202).json(turnOut(session.works.get(view.id)));
    }

    if ((match = /^\/sessions\/([^/]+)\/handoff$/.exec(rest)) && method === 'POST') {
      const session = ownSession(ctx, match[1]);
      if (!session)
        return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No encontramos la conversación.');
      if (!checkWrite(ctx, res, session, body)) return undefined;
      // The handoff waits for KB2 (camino 1, B3): until then the backend says so.
      return problem(
        res,
        409,
        'COPILOT_HANDOFF_UNAVAILABLE',
        'La entrega todavía no está disponible.',
      );
    }

    return undefined;
  };

  app.use((req, res, next) => {
    const found = BASE.exec(req.path);
    if (!found) return next();
    const user = requireSession(req, res);
    if (!user) return undefined;
    const ctx = { user, courseId: decodeURIComponent(found[1]) };
    const rest = (found[2] ?? '').replace(/\/$/, '');
    const answered = handleRoute(ctx, req, res, rest);
    if (answered !== undefined || res.headersSent) return answered;
    return problem(res, 404, 'COPILOT_SESSION_NOT_FOUND', 'No existe esa ruta de la conversación.');
  });
}
