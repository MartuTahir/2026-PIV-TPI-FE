/**
 * Community domain models and DTOs according to the backend contracts of tpi-community.
 * Model properties stay camelCase; the caseConverter interceptor maps to snake_case.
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

/** Numeric direction of a vote: 1 for upvote, -1 for downvote. */
export type VoteValue = 1 | -1;

/** Current active user vote direction: 1 (upvote), -1 (downvote), or 0 (no active vote). */
export type UserVote = 1 | -1 | 0;

/** Payload sent to cast or toggle a vote. */
export interface VoteRequest {
  value: VoteValue;
}

/** Response received from the backend after casting, changing, or canceling a vote. */
export interface VoteResponse {
  score: number;
  upvotesCount: number;
  downvotesCount: number;
  myVote: UserVote;
}

export type PostType = 'QUESTION' | 'CHALLENGE_RESOLUTION';

export type PostStatus = 'OPEN' | 'ANSWERED' | 'SOLVED' | 'LOCKED' | 'DUPLICATE';

export interface PostAuthor {
  userId: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface PostTag {
  id: number;
  name: string;
  slug: string;
}

export interface PostAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  contentType: string;
  url: string;
}

export interface PostComment {
  id: string;
  authorUserId: string;
  author: PostAuthor;
  contentMarkdown: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadAnswer {
  id: string;
  postId: string;
  authorUserId: string;
  author: PostAuthor;
  contentMarkdown: string | null;
  score: number;
  upvotesCount: number;
  downvotesCount: number;
  myVote: UserVote;
  isAccepted: boolean;
  isTeacherValidated: boolean;
  isHidden: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  comments?: PostComment[];
}

export interface PostDetail {
  id: string;
  cohortId: string;
  forumId: string;
  authorUserId: string;
  author: PostAuthor;
  postType: PostType;
  challengeId?: string | null;
  title: string;
  contentMarkdown: string | null;
  status: PostStatus;
  canonicalPostId?: string | null;
  score: number;
  upvotesCount: number;
  downvotesCount: number;
  myVote: UserVote;
  answersCount: number;
  viewsCount: number;
  isFeatured: boolean;
  isTeacherValidated: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  tags: PostTag[];
  attachments: PostAttachment[];
  comments: PostComment[];
  answers: ThreadAnswer[];
  page: number;
  size: number;
  totalAnswers: number;
  totalPages: number;
}

export interface CreateAnswerRequest {
  contentMarkdown: string;
}
