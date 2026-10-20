/**
 * Community domain models and DTOs according to the backend contracts of tpi-community.
 */

export type CohortRole = 'STUDENT' | 'PROFESSOR' | 'PROFESSOR_READ_ONLY' | 'GESTOR' | 'ADMIN';

export type CommunityStatus = 'ACTIVE' | 'READ_ONLY';

/**
 * Provisioned cohort community as returned by GET /api/community/cohorts/{cohortId}.
 */
export interface CohortCommunity {
  id: string;
  cohortId: string;
  courseBaseId: string;
  name: string;
  status: CommunityStatus;
  createdAt: string;
  archivedAt: string | null;
}

/**
 * D8 permission matrix representing the 14 contextual permissions in the cohort.
 */
export interface CohortPermissions {
  canCreatePosts: boolean;
  canReply: boolean;
  canVote: boolean;
  canEditTagsAndTitles: boolean;
  canCloseQuestions: boolean;
  canMarkDuplicates: boolean;
  canHideContent: boolean;
  canManageReports: boolean;
  canValidateOfficially: boolean;
  canLockPosts: boolean;
  canFeaturePosts: boolean;
  canAssignModerators: boolean;
  canViewAudit: boolean;
  canCreateForums: boolean;
}

/**
 * Caller view returned by GET /api/community/cohorts/{cohortId}/me.
 */
export interface CohortMe {
  userId: string;
  cohortId: string;
  cohortRole: CohortRole;
  isCohortModerator: boolean;
  isReadOnly: boolean;
  permissions: CohortPermissions;
}

/**
 * Official forum response returned by GET /api/community/cohorts/{cohortId}/forums.
 */
export interface Forum {
  id: string;
  cohortId: string;
  title: string;
  description: string | null;
  displayOrder: number;
  isOfficial: boolean;
  isArchived: boolean;
  createdByUserId: string;
  createdAt: string;
}
