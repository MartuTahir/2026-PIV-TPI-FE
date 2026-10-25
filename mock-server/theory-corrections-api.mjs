/**
 * Opt-in mock of the theoretical challenges service (Tema 04), for local development ONLY: the
 * review of a graded attempt with the professor's feedback (HU121), the student's appeals (HU122)
 * and the rubrics of the open questions (L5).
 * Enabled with `THEORY_CORRECTIONS_MOCK=1`; run the front with `npm run dev:theory-mock`, which
 * sends `/api/theoretical-challenge` and `/api/llm` here.
 *
 * It answers for ANY attempt id: open `/challenges/theoretical/attempts/<any>/review` to see a
 * graded attempt with a corrected-by-AI answer, one with feedback and one to appeal.
 *
 * Wire JSON is snake_case, like the real service. State is in memory and resets on restart.
 */

const BASE = '/api/theoretical-challenge';
const CONTENT_ID = '2f1c9d6e-0a41-4a55-9d1e-5b6a7c8d9e01';

/**
 * The graded attempt every attempt id answers with: an open answer that the AI helped grade
 * (with feedback), one graded with feedback and no AI, and one with neither, to appeal.
 */
const ATTEMPT_QUESTIONS = [
  {
    item_version_id: 101,
    statement: 'Explique qué es la herencia.',
    type: 'OPEN_ANSWER',
    points: 40,
    points_obtained: 32,
    payload: { instructions: 'Máximo 10 líneas.' },
    answer: 'Permite reutilizar comportamiento en una subclase.',
    teacher_feedback: 'Bien planteado; agregá un ejemplo.',
    ai_assisted: true,
  },
  {
    item_version_id: 102,
    statement: 'Defina interfaz.',
    type: 'OPEN_ANSWER',
    points: 30,
    points_obtained: 12,
    payload: { instructions: 'Una oración.' },
    answer: 'Es un contrato.',
    teacher_feedback: 'Falta nombrar las firmas de los métodos.',
    ai_assisted: false,
  },
  {
    item_version_id: 103,
    statement: 'Qué es el encapsulamiento.',
    type: 'OPEN_ANSWER',
    points: 30,
    points_obtained: 6,
    payload: { instructions: 'Con tus palabras.' },
    answer: 'Ocultar el estado interno.',
    teacher_feedback: null,
    ai_assisted: true,
  },
];

/** What the student reads of an appeal: the attempt it belongs to never travels. */
const studentView = ({ attempt_id: _attempt, ...appeal }) => appeal;

export function registerTheoryCorrectionsMock(app, { requireSession }) {
  /** Appeals made through the student endpoints. */
  const appeals = [];

  // ---- Appeals (HU122) -------------------------------------------------------------------
  const student = itemVersionId => ATTEMPT_QUESTIONS.find(q => q.item_version_id === itemVersionId);

  app.get(`${BASE}/attempts/:attemptId/student-view`, (req, res) => {
    if (!requireSession(req, res)) return;
    res.json({
      content_id: CONTENT_ID,
      questions: ATTEMPT_QUESTIONS.map(({ item_version_id, statement, type, points, payload }) => ({
        item_version_id,
        statement,
        type,
        points,
        payload,
      })),
      draft: {
        saved_at: '2026-10-20T10:00:00Z',
        answers: ATTEMPT_QUESTIONS.map(q => ({
          item_version_id: q.item_version_id,
          response: { answer: q.answer },
        })),
      },
    });
  });

  app.get(`${BASE}/attempts/:attemptId/result`, (req, res) => {
    if (!requireSession(req, res)) return;
    res.json({
      attempt_id: req.params.attemptId,
      status: 'GRADED',
      submitted: true,
      correction: 'DEFERRED',
      grade: 50,
      grade_scale: 10,
      submitted_at: '2026-10-20T10:01:00Z',
      items: ATTEMPT_QUESTIONS.map(q => ({
        item_version_id: q.item_version_id,
        points_obtained: q.points_obtained,
        points_possible: q.points,
      })),
    });
  });

  // The back only sends the feedback of the professor and whether the AI helped (HU121).
  app.get(`${BASE}/attempts/:attemptId/review`, (req, res) => {
    if (!requireSession(req, res)) return;
    res.json({
      attempt_id: req.params.attemptId,
      status: 'GRADED',
      grade: 50,
      grade_scale: 10,
      answers_revealed: true,
      questions: ATTEMPT_QUESTIONS.map(q => ({
        item_version_id: q.item_version_id,
        teacher_feedback: q.teacher_feedback,
        ai_assisted: q.ai_assisted,
      })),
    });
  });

  app.get(`${BASE}/attempts/:attemptId/appeals`, (req, res) => {
    if (!requireSession(req, res)) return;
    res.json(appeals.filter(appeal => appeal.attempt_id === req.params.attemptId).map(studentView));
  });

  app.post(`${BASE}/attempts/:attemptId/questions/:itemVersionId/appeal`, (req, res) => {
    if (!requireSession(req, res)) return;
    const itemVersionId = Number(req.params.itemVersionId);
    const question = student(itemVersionId);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!question || reason === '' || [...reason].length > 1000) {
      return res
        .status(400)
        .json({ title: 'El motivo es obligatorio y llega hasta 1000 caracteres' });
    }
    if (
      appeals.some(
        a => a.attempt_id === req.params.attemptId && a.item_version_id === itemVersionId,
      )
    ) {
      return res.status(409).json({ code: 'THEORY_APPEAL_ALREADY_EXISTS', status: 409 });
    }
    const appeal = {
      appeal_id: `a0000000-0000-4000-8000-${String(appeals.length + 1).padStart(12, '0')}`,
      attempt_id: req.params.attemptId,
      item_version_id: itemVersionId,
      status: 'PENDING',
      reason,
      previous_points: question.points_obtained,
      new_points: null,
      teacher_response: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    appeals.push(appeal);
    return res.status(201).json(studentView(appeal));
  });

  // ---- Rubrics of the open questions (llm-service, L5) -------------------------------------
  app.get('/api/llm/v1/open-answer-rubrics', (req, res) => {
    if (!requireSession(req, res)) return;
    res.json({
      rubrics: [
        {
          id: 'general-criterion',
          version: 1,
          title: 'Criterio general',
          description: 'Sirve para casi cualquier pregunta abierta.',
          grading_instructions:
            'La respuesta es correcta si explica el concepto con precisión y sin errores. Parcial si lo explica incompleto.',
          default: true,
        },
        {
          id: 'comparison',
          version: 1,
          title: 'Comparación',
          description: 'Para preguntas que piden comparar dos conceptos.',
          grading_instructions:
            'La respuesta compara ambos conceptos: nombra al menos una semejanza y una diferencia.',
          default: false,
        },
      ],
    });
  });

  // Ask for it with the statement "falla" to see the error, or "lento" to see the wait.
  app.post('/api/llm/v1/courses/:courseCohortId/open-answer-rubric-suggestions', (req, res) => {
    if (!requireSession(req, res)) return;
    const statement = String(req.body?.question_statement ?? '').trim();
    if (statement === '') {
      return res.status(400).json({
        status: 400,
        error: 'validation',
        violations: ['question_statement es obligatorio'],
      });
    }
    if (statement.includes('falla')) {
      return res.status(503).json({ status: 503, error: 'unavailable' });
    }
    const answer = () =>
      res.json({
        grading_instructions: `${req.body?.grading_instructions ?? 'Criterio'}

Reparto: 60 % concepto, 40 % ejemplo.`.trim(),
        rationale: 'Agrega cómo se reparte la nota, para que dos docentes corrijan igual.',
        model: 'mock-assistant',
        prompt_version: 'mock-1',
      });
    return statement.includes('lento') ? setTimeout(answer, 4000) : answer();
  });

  app.post(`${BASE}/__reset`, (req, res) => {
    if (!requireSession(req, res)) return;
    appeals.length = 0;
    res.status(204).end();
  });
}
