/**
 * Body of GET /api/community/cohorts/{cohortId}/moderation-audit exactly as tpi-community
 * serializes it (`ModerationAuditPageResponse` / `ModerationAuditItemResponse`, commit b5ec44a):
 * snake_case keys, the platform role in `moderator_system_role` and the action codes of
 * `ModerationAuditLogEntity.ACTION_*`. One row per action the backend records.
 */
export const MODERATION_AUDIT_BACKEND_PAGE = {
  items: [
    ['EDIT_TAGS', 'PROFESSOR', false],
    ['EDIT_TITLE', 'STUDENT', true],
    ['EDIT_BODY', 'ADMIN', false],
    ['HIDE_CONTENT', 'GESTOR', false],
    ['RESTORE_CONTENT', 'PROFESSOR_READ_ONLY', false],
    ['MARK_DUPLICATE', 'PROFESSOR', false],
    ['FEATURE_POST', 'PROFESSOR', false],
    ['CLOSE_POST', 'PROFESSOR', false],
    ['REOPEN_POST', 'PROFESSOR', false],
    ['LOCK_POST', 'PROFESSOR', false],
    ['UNLOCK_POST', 'PROFESSOR', false],
  ].map(([action, role, delegation], index) => ({
    id: `0b4f6a8e-0000-4000-8000-00000000000${index.toString(16)}`,
    moderator_user_id: '5d1c7b52-3a8e-4c1f-9d2a-7f0e6b4c9a11',
    moderator_system_role: role,
    is_cohort_moderator_delegation: delegation,
    action,
    target_type: 'POST',
    target_id: '9e2d4c6a-8b1f-4e3d-a5c7-1f2e3d4c5b6a',
    reason: 'Off-topic question',
    details: { before: { status: 'OPEN' }, after: { status: 'CLOSED' } },
    created_at: '2026-10-25T14:30:00Z',
  })),
  page: 0,
  size: 20,
  total: 11,
};
