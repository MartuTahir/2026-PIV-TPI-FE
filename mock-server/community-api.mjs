import { randomUUID } from 'node:crypto';

/**
 * Mock endpoints for cohort community (Tema 08 - Grupo 8),
 * supporting normal active mode, archived/read-only mode, and 409 conflict scenario.
 *
 * Scenarios supported via cohortId or query parameters:
 * - Cohort ID containing 'archived' or 'readonly' (e.g. /courses/c-readonly/community) -> READ_ONLY mode.
 * - Cohort ID containing '409' or ?scenario=409 -> answers HTTP 409 community-read-only.
 * - Query param ?readonly=true -> forces READ_ONLY mode.
 * - Default: ACTIVE community.
 */
export function registerCommunityMock(app, { requireSession }) {
  const base = '/api/community';

  // State in-memory
  let globalReadOnlyState = false;

  function isReadOnly(req, cohortId) {
    if (req.query.readonly === 'true' || req.query.read_only === 'true') return true;
    if (req.query.readonly === 'false' || req.query.read_only === 'false') return false;
    const lower = (cohortId || '').toLowerCase();
    if (lower.includes('archived') || lower.includes('readonly') || lower.includes('read-only')) {
      return true;
    }
    return globalReadOnlyState;
  }

  function is409Scenario(req, cohortId) {
    if (req.query.scenario === '409' || req.query.conflict === 'true') return true;
    return (cohortId || '').toLowerCase().includes('409');
  }

  function sendCommunityReadOnlyConflict(res, cohortId) {
    res.status(409).json({
      type: 'https://tpi.utn.edu.ar/errors/community-read-only',
      title: 'community-read-only',
      status: 409,
      detail: 'Esta comunidad está archivada y se encuentra en modo solo lectura.',
      instance: `/api/community/cohorts/${cohortId}`,
      request_id: randomUUID(),
    });
  }

  // GET /api/community/cohorts/:cohortId
  app.get(`${base}/cohorts/:cohortId`, (req, res) => {
    if (requireSession && !requireSession(req, res)) return;
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    const readOnly = isReadOnly(req, cohortId);

    res.json({
      id: `comm-${cohortId}`,
      cohort_id: cohortId,
      course_base_id: 'course-base-p4',
      name: `Comunidad Cohorte ${cohortId}`,
      status: readOnly ? 'READ_ONLY' : 'ACTIVE',
      created_at: '2026-10-15T12:00:00Z',
      archived_at: readOnly ? '2026-10-19T18:00:00Z' : null,
    });
  });

  // GET /api/community/cohorts/:cohortId/me
  app.get(`${base}/cohorts/:cohortId/me`, (req, res) => {
    if (requireSession && !requireSession(req, res)) return;
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    const readOnly = isReadOnly(req, cohortId);

    res.json({
      user_id: 'user-mock-123',
      cohort_id: cohortId,
      cohort_role: 'STUDENT',
      is_cohort_moderator: false,
      is_read_only: readOnly,
      permissions: {
        can_create_posts: !readOnly,
        can_reply: !readOnly,
        can_vote: !readOnly,
        can_edit_tags_and_titles: false,
        can_close_questions: false,
        can_mark_duplicates: false,
        can_hide_content: false,
        can_manage_reports: false,
        can_validate_officially: false,
        can_lock_posts: false,
        can_feature_posts: false,
        can_assign_moderators: false,
        can_view_audit: false,
        can_create_forums: false,
      },
    });
  });

  // GET /api/community/cohorts/:cohortId/forums
  app.get(`${base}/cohorts/:cohortId/forums`, (req, res) => {
    if (requireSession && !requireSession(req, res)) return;
    const { cohortId } = req.params;

    if (is409Scenario(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }

    res.json([
      {
        id: 'f-general',
        cohort_id: cohortId,
        title: 'General',
        description: 'Consultas generales del curso y anuncios de la cátedra',
        display_order: 1,
        is_official: true,
        is_archived: false,
        created_by_user_id: 'u-docente',
        created_at: '2026-10-15T12:00:00Z',
      },
      {
        id: 'f-practicos',
        cohort_id: cohortId,
        title: 'Trabajos Prácticos',
        description: 'Dudas y consultas sobre los TPs y entregas',
        display_order: 2,
        is_official: true,
        is_archived: false,
        created_by_user_id: 'u-docente',
        created_at: '2026-10-15T12:00:00Z',
      },
      {
        id: 'f-teoria',
        cohort_id: cohortId,
        title: 'Teoría y Algoritmos',
        description: 'Debates conceptuales y preguntas de examen',
        display_order: 3,
        is_official: true,
        is_archived: false,
        created_by_user_id: 'u-docente',
        created_at: '2026-10-15T12:00:00Z',
      },
    ]);
  });

  // Dev helper to toggle global mock read-only mode on the fly
  app.post(`${base}/mock/toggle`, (req, res) => {
    globalReadOnlyState = !globalReadOnlyState;
    res.json({
      message: `Community mock readOnly is now ${globalReadOnlyState}`,
      isReadOnly: globalReadOnlyState,
    });
  });

  // Example mutation endpoint rejecting writes on read-only
  app.post(`${base}/cohorts/:cohortId/questions`, (req, res) => {
    const { cohortId } = req.params;
    if (isReadOnly(req, cohortId)) {
      return sendCommunityReadOnlyConflict(res, cohortId);
    }
    res.status(201).json({
      id: `post-${randomUUID()}`,
      cohort_id: cohortId,
      title: req.body?.title ?? 'Pregunta creada',
      created_at: new Date().toISOString(),
    });
  });
}
