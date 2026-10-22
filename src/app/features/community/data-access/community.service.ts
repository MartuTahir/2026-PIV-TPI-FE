import { HttpContext, HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin, Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  AttachmentDownloadUrl,
  CohortCommunity,
  CohortMe,
  CreateAnswerRequest,
  CreateCommentRequest,
  CreateForumRequest,
  CreatePostRequest,
  CreateReportRequest,
  Forum,
  ModerationActionRequest,
  ModerationActionResponse,
  PostComment,
  PostDetail,
  PostResponse,
  ReportItem,
  ReportPage,
  ReportPageQuery,
  ReportResponse,
  ReportTargetType,
  ResolveReportRequest,
  ThreadAnswer,
  UpdateAnswerRequest,
  UpdateForumRequest,
  UpdatePostRequest,
  VoteRequest,
  VoteResponse,
  VoteValue,
} from './community.models';

const COMMUNITY_BASE = '/community';

/** Path segment each kind of moderated content uses. */
const TARGET_SEGMENT: Record<ReportTargetType, string> = {
  POST: 'posts',
  ANSWER: 'answers',
  COMMENT: 'comments',
};

/**
 * Failures of the report and moderation calls are rendered by the calling screen, so the
 * auth interceptor must not raise its own toast on top of that message.
 */
const INLINE_FAILURE = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };

/**
 * Forum mutations report their failure inline (field errors, read-only notice), so the global
 * error toast of the auth interceptor would only duplicate it.
 */
const forumMutationContext = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Service providing HTTP operations for the cohort community feature.
 */
@Injectable({
  providedIn: 'root',
})
export class CommunityService {
  private readonly http = inject(HttpGenericService);

  /**
   * Retrieves the cohort community, auto-provisioning it on first visit.
   */
  getCommunity(cohortId: string): Observable<CohortCommunity> {
    return this.http.get<CohortCommunity>(`${COMMUNITY_BASE}/cohorts/${cohortId}`);
  }

  /**
   * Retrieves the effective role and D8 permission matrix of the authenticated user in the cohort.
   */
  getMe(cohortId: string): Observable<CohortMe> {
    return this.http.get<CohortMe>(`${COMMUNITY_BASE}/cohorts/${cohortId}/me`);
  }

  /**
   * Lists the official forums of the cohort community.
   */
  getForums(cohortId: string): Observable<Forum[]> {
    return this.http.get<Forum[]>(`${COMMUNITY_BASE}/cohorts/${cohortId}/forums`);
  }

  /**
   * Creates an official forum in the cohort community. The caller refetches the list afterwards
   * because the server owns the ordering (display_order, title, id).
   */
  createForum(cohortId: string, request: CreateForumRequest): Observable<Forum> {
    return this.http.post<Forum, CreateForumRequest>(
      `${COMMUNITY_BASE}/cohorts/${cohortId}/forums`,
      request,
      { context: forumMutationContext() },
    );
  }

  /**
   * Partially updates a forum (title, description, display order) or archives / restores it.
   */
  updateForum(forumId: string, request: UpdateForumRequest): Observable<Forum> {
    return this.http.patch<Forum, UpdateForumRequest>(
      `${COMMUNITY_BASE}/forums/${forumId}`,
      request,
      { context: forumMutationContext() },
    );
  }

  /**
   * Loads full cohort community context (me, community info, forums) in a single unified call.
   */
  loadCohortData(cohortId: string): Observable<{
    me: CohortMe;
    community: CohortCommunity;
    forums: Forum[];
  }> {
    return forkJoin({
      me: this.getMe(cohortId),
      community: this.getCommunity(cohortId),
      forums: this.getForums(cohortId),
    });
  }

  /**
   * One page of the cohort moderation tray, newest first.
   *
   * @param query Signal emitting the page query, or `undefined` to keep it idle.
   * @returns Resource with the requested page of reports.
   */
  reportPage(query: () => ReportPageQuery | undefined): HttpResourceRef<ReportPage | undefined> {
    return this.http.resource<ReportPage>(() => {
      const current = query();
      if (!current) return undefined;
      let params = new HttpParams()
        .set('status', current.status)
        .set('page', current.page)
        .set('size', current.size);
      if (current.search) params = params.set('search', current.search);
      return {
        url: `${COMMUNITY_BASE}/cohorts/${current.cohortId}/reports`,
        params,
        // The tray renders its own message for every failure; no global toast on top.
        context: INLINE_FAILURE.context,
      };
    });
  }

  /**
   * Files a report against a piece of content of a cohort.
   *
   * @param cohortId Cohort the reported content belongs to.
   * @param body Reported content, reason and optional description.
   * @returns The created report in `PENDING` state.
   */
  createReport(cohortId: string, body: CreateReportRequest): Observable<ReportResponse> {
    return this.http.post<ReportResponse>(
      `${COMMUNITY_BASE}/cohorts/${cohortId}/reports`,
      body,
      INLINE_FAILURE,
    );
  }

  /**
   * Hides or restores reported content, closing the linked report with the action.
   *
   * @param targetType Kind of the moderated content.
   * @param targetId Identifier of the moderated content.
   * @param body Action, mandatory reason and optional linked report.
   * @returns The moderated content and the outcome of the action.
   */
  moderate(
    targetType: ReportTargetType,
    targetId: string,
    body: ModerationActionRequest,
  ): Observable<ModerationActionResponse> {
    const segment = TARGET_SEGMENT[targetType];
    return this.http.post<ModerationActionResponse>(
      `${COMMUNITY_BASE}/${segment}/${targetId}/moderation`,
      body,
      INLINE_FAILURE,
    );
  }

  /**
   * Resolves a pending report as `RESOLVED` or `DISMISSED`.
   *
   * @param reportId Identifier of the report to resolve.
   * @param body Resolution and its mandatory notes.
   * @returns The resolved report as the tray shows it.
   */
  resolveReport(reportId: string, body: ResolveReportRequest): Observable<ReportItem> {
    return this.http.patch<ReportItem>(
      `${COMMUNITY_BASE}/reports/${reportId}`,
      body,
      INLINE_FAILURE,
    );
  }

  /**
   * Publishes a new question or challenge resolution in the specified forum.
   *
   * @param forumId UUID of the destination forum.
   * @param body Payload with title, markdown content, tags, postType, and optional challengeId.
   * @returns Newly created post.
   */
  createPost(forumId: string, body: CreatePostRequest): Observable<PostResponse> {
    return this.http.post<PostResponse, CreatePostRequest>(
      `${COMMUNITY_BASE}/forums/${forumId}/posts`,
      body,
      INLINE_FAILURE,
    );
  }

  /**
   * Casts or toggles a vote on a post.
   * Sending the same vote value cancels it.
   */
  votePost(postId: string, value: VoteValue): Observable<VoteResponse> {
    return this.http.put<VoteResponse, VoteRequest>(`${COMMUNITY_BASE}/posts/${postId}/vote`, {
      value,
    });
  }

  /**
   * Casts or toggles a vote on an answer.
   * Sending the same vote value cancels it.
   */
  voteAnswer(answerId: string, value: VoteValue): Observable<VoteResponse> {
    return this.http.put<VoteResponse, VoteRequest>(`${COMMUNITY_BASE}/answers/${answerId}/vote`, {
      value,
    });
  }

  /**
   * Retrieves the full thread of a post with ordered answers.
   */
  getPostThread(postId: string, page = 0, size = 50): Observable<PostDetail> {
    return this.http.get<PostDetail>(`${COMMUNITY_BASE}/posts/${postId}`, {
      params: { page, size },
    });
  }

  /**
   * Posts an answer to an existing question post thread.
   */
  createAnswer(postId: string, contentMarkdown: string): Observable<ThreadAnswer> {
    return this.http.post<ThreadAnswer, CreateAnswerRequest>(
      `${COMMUNITY_BASE}/posts/${postId}/answers`,
      { contentMarkdown },
    );
  }

  /**
   * Accepts, toggles off, or replaces the accepted answer of a question.
   */
  acceptAnswer(answerId: string, page = 0, size = 50): Observable<PostDetail> {
    return this.http.post<PostDetail, null>(`${COMMUNITY_BASE}/answers/${answerId}/accept`, null, {
      params: { page, size },
    });
  }

  /**
   * Retrieves a signed download URL valid for 1 hour for the specified attachment.
   *
   * @param attachmentId UUID of the attachment.
   * @returns Observable with the download URL and expiration timestamp.
   */
  getAttachmentDownloadUrl(attachmentId: string): Observable<AttachmentDownloadUrl> {
    return this.http.get<AttachmentDownloadUrl>(
      `${COMMUNITY_BASE}/attachments/${attachmentId}/download-url`,
    );
  }

  /**
   * Deletes an attachment permanently from Garage storage and database.
   * Only the author can perform this operation.
   *
   * @param attachmentId UUID of the attachment to delete.
   * @returns Observable completing when deleted.
   */
  deleteAttachment(attachmentId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/attachments/${attachmentId}`);
  }

  /**
   * Partially updates a community post (title, tags, markdown content, and optional reason).
   */
  updatePost(postId: string, request: UpdatePostRequest): Observable<PostDetail> {
    return this.http.patch<PostDetail, UpdatePostRequest>(
      `${COMMUNITY_BASE}/posts/${postId}`,
      request,
    );
  }

  /**
   * Soft deletes a post by marking is_deleted = true.
   */
  deletePost(postId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/posts/${postId}`);
  }

  /**
   * Partially updates an answer (markdown content, and optional reason).
   */
  updateAnswer(answerId: string, request: UpdateAnswerRequest): Observable<ThreadAnswer> {
    return this.http.patch<ThreadAnswer, UpdateAnswerRequest>(
      `${COMMUNITY_BASE}/answers/${answerId}`,
      request,
    );
  }

  /**
   * Soft deletes an answer by marking is_deleted = true.
   */
  deleteAnswer(answerId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/answers/${answerId}`);
  }

  /**
   * Comments a question. The composer renders the failure, so no global toast is raised.
   *
   * @param postId Commented question.
   * @param contentText Plain text, 1 to 1000 characters.
   * @returns The created comment.
   */
  commentPost(postId: string, contentText: string): Observable<PostComment> {
    return this.http.post<PostComment, CreateCommentRequest>(
      `${COMMUNITY_BASE}/posts/${postId}/comments`,
      { contentText },
      INLINE_FAILURE,
    );
  }

  /**
   * Comments an answer. The composer renders the failure, so no global toast is raised.
   *
   * @param answerId Commented answer.
   * @param contentText Plain text, 1 to 1000 characters.
   * @returns The created comment.
   */
  commentAnswer(answerId: string, contentText: string): Observable<PostComment> {
    return this.http.post<PostComment, CreateCommentRequest>(
      `${COMMUNITY_BASE}/answers/${answerId}/comments`,
      { contentText },
      INLINE_FAILURE,
    );
  }

  /**
   * Soft deletes the caller's own comment (the backend refuses any other caller).
   *
   * @param commentId Comment to delete.
   */
  deleteComment(commentId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/comments/${commentId}`, INLINE_FAILURE);
  }
}
