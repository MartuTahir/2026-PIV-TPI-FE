import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../core/models/problem-details.model';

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

/**
 * Detects whether an error indicates that the community is in read-only mode,
 * specifically inspecting HTTP 409 status and the 'community-read-only' problem details type/slug.
 */
export function isCommunityReadOnlyError(error: unknown): boolean {
  if (error instanceof ApiError && error.slug === 'community-read-only') {
    return true;
  }
  if (error instanceof HttpErrorResponse) {
    if (error.status === 409) {
      const type = (error.error as { type?: string; slug?: string } | null)?.type ?? '';
      const slug = (error.error as { type?: string; slug?: string } | null)?.slug ?? '';
      if (type.endsWith('community-read-only') || slug === 'community-read-only') {
        return true;
      }
    }
  }
  if (typeof error === 'object' && error !== null) {
    const err = error as {
      status?: number;
      error?: { type?: string; slug?: string };
      slug?: string;
    };
    if (
      err.status === 409 &&
      (err.error?.type?.endsWith('community-read-only') ||
        err.error?.slug === 'community-read-only' ||
        err.slug === 'community-read-only')
    ) {
      return true;
    }
  }
  return false;
}
