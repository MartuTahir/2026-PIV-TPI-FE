import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';

/** Backend rules the moderators help rests on, at the commit they were checked against. */
const PERMISSIONS =
  'tpi-community@c5b5acd:src/main/java/ar/edu/utn/frc/tup/p4/community/cohorts/security/CohortPermissions.java';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by Jeronimo Guemberena, 2026-10-21';

/**
 * Evidence behind the text of the helps added with sources. Only the spec and the documentation
 * read this file, so nothing here travels in the bundle. The `community` topic predates it and
 * belongs to another team, so the type asks for an entry only for the topics listed here.
 */
export const COMMUNITY_HELP_SOURCES: Readonly<Record<'moderators', HelpSources>> = {
  moderators: [
    `${PERMISSIONS} (L62, role STUDENT_MODERATOR; only a student can be moderator, Taiga HU-C1.3 ref 9574)`,
    `${PERMISSIONS} (L66-72: canEditTagsAndTitles, canCloseQuestions, canMarkDuplicates, canHideContent "hide and restore", canManageReports "list and resolve")`,
    `${PERMISSIONS} (L73-76: validate officially, lock, feature and assign moderators are staff/admin only)`,
    'tpi-community@c5b5acd:.../entities/CohortModeratorAssignmentEntity.java (L70-71, isActiveAt)',
    '2026-PIV-TPI-FE@21d20dc78:src/app/features/community/data-access/cohort-moderators.store.ts (L227-231, statusOf: revoked, expired, active)',
    OWNER,
  ],
};
