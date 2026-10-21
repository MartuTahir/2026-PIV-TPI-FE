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

// --- Reports and moderation (HU-C6.1, HU-C6.2) ---------------------------------------

/** Kinds of content that can be reported or moderated. */
export type ReportTargetType = 'POST' | 'ANSWER' | 'COMMENT';

/** Reason a report can carry. */
export type ReportReason = 'SPAM' | 'OFFENSIVE' | 'DUPLICATE' | 'INAPPROPRIATE' | 'OTHER';

/** Lifecycle of a report. */
export type ReportStatus = 'PENDING' | 'RESOLVED' | 'DISMISSED';

/** Moderation action applied to a piece of content. */
export type ModerationAction = 'HIDE' | 'RESTORE';

/** One statement a report can be resolved with. */
export type ReportResolution = Exclude<ReportStatus, 'PENDING'>;

/** Report as returned by the creation endpoint. */
export interface ReportResponse {
  readonly id: string;
  readonly cohortId: string;
  readonly targetType: ReportTargetType;
  readonly targetId: string;
  readonly reason: ReportReason;
  readonly description: string | null;
  readonly status: ReportStatus;
  readonly createdAt: string;
}

/** One report of the moderation tray, with a light summary of the reported content. */
export interface ReportItem extends ReportResponse {
  readonly reporterUserId: string;
  readonly reporterDisplayName: string | null;
  readonly reporterAvatarUrl: string | null;
  readonly reviewedByUserId: string | null;
  /** Name of the moderator who closed the report, or `null` while it is pending. */
  readonly reviewedByDisplayName: string | null;
  readonly reviewedAt: string | null;
  readonly resolutionNotes: string | null;
  /** Instant of the latest moderation action on the reported content, or `null` when there is none. */
  readonly lastModifiedAt: string | null;
  /** Author of the reported content, or `null` when it no longer exists. */
  readonly targetAuthorUserId: string | null;
  readonly targetAuthorDisplayName: string | null;
  readonly targetAuthorAvatarUrl: string | null;
  /** Excerpt of the reported content, or `null` when it no longer exists. */
  readonly targetExcerpt: string | null;
  readonly targetPostId: string | null;
  /**
   * Whether moderation hides the reported content right now, or `null` when it no longer
   * exists. It is not the report status: restoring leaves a resolved report `RESOLVED`.
   */
  readonly targetHidden: boolean | null;
}

/** One page of the moderation tray. */
export interface ReportPage {
  readonly items: readonly ReportItem[];
  /** Zero-based index of this page. */
  readonly page: number;
  readonly size: number;
  /** Reports of the cohort in the requested status. */
  readonly total: number;
}

/** Query of one page of the tray. */
export interface ReportPageQuery {
  readonly cohortId: string;
  readonly status: ReportStatus;
  readonly page: number;
  readonly size: number;
  /**
   * Free-text term the backend matches against the content, its author, the reporter, the
   * reviewer, the reason and the decision notes. Omitted while the moderator types fewer
   * than two characters, unless they confirm the shorter term with Enter.
   */
  readonly search?: string;
}

/** Body of `PATCH /reports/{reportId}`. */
export interface ResolveReportRequest {
  readonly status: ReportResolution;
  readonly resolutionNotes: string;
}

/** Body of `POST /{posts|answers|comments}/{id}/moderation`. */
export interface ModerationActionRequest {
  readonly action: ModerationAction;
  readonly reason: string;
  /** Report the action closes, or `null` when the action is not tied to one. */
  readonly reportId: string | null;
}

/** Outcome of a moderation action. */
export interface ModerationActionResponse {
  readonly targetType: ReportTargetType;
  readonly targetId: string;
  readonly action: ModerationAction;
  readonly hidden: boolean;
  readonly reportId: string | null;
  readonly reportStatus: ReportStatus | null;
}

/** Longest moderation reason the backend accepts. */
export const MAX_MODERATION_REASON_LENGTH = 500;

/** Longest resolution note the backend accepts. */
export const MAX_RESOLUTION_NOTES_LENGTH = 500;

/** Reports shown per page of the tray. */
export const MODERATION_PAGE_SIZE = 10;
