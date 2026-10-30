import { HttpContext, HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin, Observable, switchMap, tap } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST, skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import {
  AttachmentDownloadUrl,
  AttachmentUploadProgress,
  AttachmentUploadUrl,
  AttachmentUploadUrlRequest,
  ConfirmAttachmentUploadRequest,
  CohortCommunity,
  CohortMe,
  CohortStats,
  CreateAnswerRequest,
  CreateCommentRequest,
  CreateForumRequest,
  CreatePostRequest,
  CreateReportRequest,
  FeedPage,
  Forum,
  ModerationActionRequest,
  ModerationActionResponse,
  ModerationAuditPage,
  ModerationAuditQuery,
  PostComment,
  PostDetail,
  PostAttachment,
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
  TagResponse,
  VoteValue,
} from './community.models';
import { toModerationAuditPage } from './moderation-audit';
// Two `FeedPage` models exist; the feed one carries `forumId`, which the side column needs.
import { FeedAuthorScope, FeedPage as FeedPostsPage, FeedTab, FeedTag } from './feed.models';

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
   * Retrieves the cohort community, auto-provisioning it on first visit. The pages show their own
   * error state (or the access-denied page) when it fails, so there is no global toast.
   */
  getCommunity(cohortId: string): Observable<CohortCommunity> {
    return this.http.get<CohortCommunity>(`${COMMUNITY_BASE}/cohorts/${cohortId}`, {
      context: skipErrorToast(),
    });
  }

  /**
   * Retrieves the effective role and D8 permission matrix of the authenticated user in the cohort.
   * The pages show their own error state (or the access-denied page) when it fails.
   */
  getMe(cohortId: string): Observable<CohortMe> {
    return this.http.get<CohortMe>(`${COMMUNITY_BASE}/cohorts/${cohortId}/me`, {
      context: skipErrorToast(),
    });
  }

  /**
   * Lists the official forums of the cohort community. The pages show their own error state, and
   * the refresh after saving a forum falls back to the saved one, so there is no global toast.
   */
  getForums(cohortId: string): Observable<Forum[]> {
    return this.http.get<Forum[]>(`${COMMUNITY_BASE}/cohorts/${cohortId}/forums`, {
      context: skipErrorToast(),
    });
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
   * One page of the cohort moderation audit log, newest first.
   *
   * @param query Signal emitting the audit query, or `undefined` to keep it idle.
   * @returns Resource with the requested page of audit entries.
   */
  moderationAuditPage(
    query: () => ModerationAuditQuery | undefined,
  ): HttpResourceRef<ModerationAuditPage | undefined> {
    return this.http.resource<ModerationAuditPage>(
      () => {
        const current = query();
        if (!current) return undefined;
        let params = new HttpParams().set('page', current.page).set('size', current.size);
        if (current.action) params = params.set('action', current.action);
        if (current.moderatorUserId) {
          params = params.set('moderator_user_id', current.moderatorUserId);
        }
        if (current.search) params = params.set('search', current.search);
        return {
          url: `${COMMUNITY_BASE}/cohorts/${current.cohortId}/moderation-audit`,
          params,
          context: INLINE_FAILURE.context,
        };
      },
      { parse: toModerationAuditPage },
    );
  }

  /**
   * Activity numbers of a cohort (`/summary`, open to any member). The side block shows its own failure, so there is no global toast.
   *
   * @param cohortId Signal with the cohort, or `undefined` to keep it idle.
   * @returns Resource with the stats.
   */
  stats(cohortId: () => string | undefined): HttpResourceRef<CohortStats | undefined> {
    return this.http.resource<CohortStats>(() => {
      const current = cohortId();
      if (!current) return undefined;
      return {
        url: `${COMMUNITY_BASE}/cohorts/${current}/summary`,
        params: new HttpParams(),
        context: INLINE_FAILURE.context,
      };
    });
  }

  /**
   * The most used tags of a cohort (the backend sends at most 20, by usage). The side column hides
   * the block when it fails, so there is no global toast.
   *
   * @param cohortId Signal with the cohort, or `undefined` to keep it idle.
   * @returns Resource with the tags.
   */
  popularTags(cohortId: () => string | undefined): HttpResourceRef<FeedTag[] | undefined> {
    return this.http.resource<FeedTag[]>(() => {
      const current = cohortId();
      if (!current) return undefined;
      return {
        url: `${COMMUNITY_BASE}/cohorts/${current}/tags`,
        params: new HttpParams(),
        context: INLINE_FAILURE.context,
      };
    });
  }

  /**
   * A few posts of the whole community (no forum) for one tab, for the side column. It hides the
   * block when it fails, so there is no global toast.
   *
   * @param query Signal with the cohort, tab and size, or `undefined` to keep it idle. It may add
   *   a forum and an `authorScope` of `'students'`, which drops the posts written by staff.
   * @returns Resource with the first page of that tab.
   */
  postsPreview(
    query: () =>
      | {
          cohortId: string;
          tab: FeedTab;
          size: number;
          forumId?: string;
          authorScope?: FeedAuthorScope;
        }
      | undefined,
  ): HttpResourceRef<FeedPostsPage | undefined> {
    return this.http.resource<FeedPostsPage>(() => {
      const current = query();
      if (!current) return undefined;
      // Without a forum the preview covers the whole community (side column).
      let params = new HttpParams().set('tab', current.tab).set('size', current.size);
      if (current.forumId) params = params.set('forum_id', current.forumId);
      if (current.authorScope) params = params.set('author_scope', current.authorScope);
      return {
        url: `${COMMUNITY_BASE}/cohorts/${current.cohortId}/posts`,
        params,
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
    // An empty reason is left out: the backend records «Sin motivo» for a reversible action.
    const reason = body.reason?.trim();
    return this.http.post<ModerationActionResponse>(
      `${COMMUNITY_BASE}/${segment}/${targetId}/moderation`,
      reason ? { ...body, reason } : { ...body, reason: undefined },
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
  /**
   * Suggests popular tags in the cohort matching an optional prefix, ordered by usage.
   * Calls GET /api/community/cohorts/{cohortId}/tags?q={query}.
   */
  getTags(cohortId: string, query?: string): Observable<TagResponse[]> {
    let params = new HttpParams();
    if (query?.trim()) {
      params = params.set('q', query.trim());
    }
    return this.http.get<TagResponse[]>(`${COMMUNITY_BASE}/cohorts/${cohortId}/tags`, {
      params,
      ...INLINE_FAILURE,
    });
  }

  createPost(forumId: string, body: CreatePostRequest): Observable<PostResponse> {
    return this.http.post<PostResponse, CreatePostRequest>(
      `${COMMUNITY_BASE}/forums/${forumId}/posts`,
      body,
      INLINE_FAILURE,
    );
  }

  /**
   * Casts or toggles a vote on a post.
   * Sending the same vote value cancels it. The screen explains a refused vote (own post, read-only
   * community, no permission), so there is no global toast.
   */
  votePost(postId: string, value: VoteValue): Observable<VoteResponse> {
    return this.http.put<VoteResponse, VoteRequest>(
      `${COMMUNITY_BASE}/posts/${postId}/vote`,
      { value },
      { context: skipErrorToast() },
    );
  }

  /**
   * Casts or toggles a vote on an answer.
   * Sending the same vote value cancels it. The thread explains a refused vote, so there is no
   * global toast.
   */
  voteAnswer(answerId: string, value: VoteValue): Observable<VoteResponse> {
    return this.http.put<VoteResponse, VoteRequest>(
      `${COMMUNITY_BASE}/answers/${answerId}/vote`,
      { value },
      { context: skipErrorToast() },
    );
  }

  /**
   * Searches the questions of a cohort by text, newest first. The mark-as-duplicate flow
   * uses it to find the original question.
   *
   * @param cohortId Cohort whose feed is searched.
   * @param query Text to look for (the backend accepts up to 200 characters).
   * @param size Most results to return.
   */
  searchPosts(cohortId: string, query: string, size = 8): Observable<FeedPage> {
    return this.http.get<FeedPage>(`${COMMUNITY_BASE}/cohorts/${cohortId}/posts`, {
      params: { q: query, size },
      ...INLINE_FAILURE,
    });
  }

  /**
   * Reactive resource tracking the thread of a post, automatically reloading when the
   * query signal changes and preventing response races.
   *
   * @param query Signal returning the postId and optional page/size, or undefined when idle.
   * @returns Resource exposing value, status, isLoading and error signals.
   */
  postThreadResource(
    query: () => { postId: string; page?: number; size?: number } | undefined,
  ): HttpResourceRef<PostDetail | undefined> {
    return this.http.resource<PostDetail>(() => {
      const current = query();
      if (!current?.postId) return undefined;
      let params = new HttpParams();
      if (current.page !== undefined) params = params.set('page', current.page);
      if (current.size !== undefined) params = params.set('size', current.size);
      return {
        url: `${COMMUNITY_BASE}/posts/${current.postId}`,
        params,
      };
    });
  }

  /**
   * Retrieves the full thread of a post with ordered answers. Every caller shows its own failure
   * (the load callout, the load-more message) or absorbs it (the agent notes poll), so there is no
   * global toast.
   */
  getPostThread(postId: string, page = 0, size = 50): Observable<PostDetail> {
    return this.http.get<PostDetail>(`${COMMUNITY_BASE}/posts/${postId}`, {
      params: { page, size },
      context: skipErrorToast(),
    });
  }

  /**
   * Posts an answer to an existing question post thread. The thread explains a refusal, so there
   * is no global toast.
   */
  createAnswer(postId: string, contentMarkdown: string): Observable<ThreadAnswer> {
    return this.http.post<ThreadAnswer, CreateAnswerRequest>(
      `${COMMUNITY_BASE}/posts/${postId}/answers`,
      { contentMarkdown },
      { context: skipErrorToast() },
    );
  }

  /**
   * Accepts, toggles off, or replaces the accepted answer of a question. The thread explains a
   * refusal, so there is no global toast.
   */
  acceptAnswer(answerId: string, page = 0, size = 50): Observable<PostDetail> {
    return this.http.post<PostDetail, null>(`${COMMUNITY_BASE}/answers/${answerId}/accept`, null, {
      params: { page, size },
      context: skipErrorToast(),
    });
  }

  /**
   * Retrieves a signed download URL valid for 1 hour for the specified attachment. The download
   * shows its own failure and the preview keeps the file as a chip, so there is no global toast.
   *
   * @param attachmentId UUID of the attachment.
   * @returns Observable with the download URL and expiration timestamp.
   */
  getAttachmentDownloadUrl(attachmentId: string): Observable<AttachmentDownloadUrl> {
    return this.http.get<AttachmentDownloadUrl>(
      `${COMMUNITY_BASE}/attachments/${attachmentId}/download-url`,
      { context: skipErrorToast() },
    );
  }

  /**
   * Deletes an attachment permanently from Garage storage and database.
   * Only the author can perform this operation. The thread shows its own failure.
   *
   * @param attachmentId UUID of the attachment to delete.
   * @returns Observable completing when deleted.
   */
  deleteAttachment(attachmentId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/attachments/${attachmentId}`, {
      context: skipErrorToast(),
    });
  }
  /**
   * Officially validates a post (challenge resolution) as teacher/docente. The thread explains a
   * refusal, so there is no global toast.
   */
  validatePost(postId: string): Observable<void> {
    return this.http.post<void>(`${COMMUNITY_BASE}/posts/${postId}/validation`, null, {
      context: skipErrorToast(),
    });
  }

  /**
   * Removes official teacher validation from a post. The thread explains a refusal.
   */
  invalidatePost(postId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/posts/${postId}/validation`, {
      context: skipErrorToast(),
    });
  }

  /**
   * Officially validates an answer as teacher/docente. The thread explains a refusal.
   */
  validateAnswer(answerId: string): Observable<void> {
    return this.http.post<void>(`${COMMUNITY_BASE}/answers/${answerId}/validation`, null, {
      context: skipErrorToast(),
    });
  }

  /**
   * Removes official teacher validation from an answer. The thread explains a refusal.
   */
  invalidateAnswer(answerId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/answers/${answerId}/validation`, {
      context: skipErrorToast(),
    });
  }

  /**
   * Requests a one-minute Garage URL for a supported attachment. This authenticated request is
   * intentionally separate from the raw storage transfer below.
   */
  requestAttachmentUploadUrl(
    postId: string,
    request: AttachmentUploadUrlRequest,
  ): Observable<AttachmentUploadUrl> {
    return this.http.post<AttachmentUploadUrl, AttachmentUploadUrlRequest>(
      `${COMMUNITY_BASE}/posts/${postId}/attachments/upload-url`,
      request,
      INLINE_FAILURE,
    );
  }

  /**
   * PUTs only the file bytes to the signed storage URL. A standalone XHR is used because browser
   * fetch has no upload progress events. Credentials are disabled and no application HTTP client,
   * interceptor, or Authorization header is involved. The platform edge rewrites signed URLs to its
   * same-origin /_s3/ proxy, which strips cookies before forwarding to storage.
   *
   * @param uploadUrl Signed URL returned by the community API.
   * @param file Original file selected by the user.
   * @param contentType Exact Content-Type returned with the signature.
   * @param onProgress Callback for determinate per-file byte progress.
   */
  uploadAttachmentBytes(
    uploadUrl: string,
    file: File,
    headersOrContentType: Record<string, string> | string,
    onProgress: (percent: number) => void,
  ): Observable<void> {
    return new Observable<void>(subscriber => {
      // Same-origin is allowed only through the edge's /_s3/ storage proxy, which strips cookies.
      const target = new URL(uploadUrl, globalThis.location?.href);
      if (target.origin === globalThis.location?.origin && !target.pathname.startsWith('/_s3/')) {
        subscriber.error(new Error('Attachment storage URL must use a separate origin'));
        return;
      }

      const request = new XMLHttpRequest();
      let settled = false;

      request.open('PUT', uploadUrl, true);
      request.withCredentials = false;
      if (typeof headersOrContentType === 'string') {
        request.setRequestHeader('Content-Type', headersOrContentType);
      } else {
        for (const [headerName, headerValue] of Object.entries(headersOrContentType)) {
          request.setRequestHeader(headerName, headerValue);
        }
      }
      request.upload.onprogress = (event): void => {
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
          onProgress(percent);
        }
      };
      request.onload = (): void => {
        settled = true;
        if (request.status >= 200 && request.status < 300) {
          onProgress(100);
          subscriber.next();
          subscriber.complete();
        } else {
          subscriber.error(new Error(`Attachment transfer failed with status ${request.status}`));
        }
      };
      request.onerror = (): void => {
        settled = true;
        subscriber.error(new Error('Attachment transfer failed due to a network error'));
      };
      request.onabort = (): void => {
        settled = true;
        subscriber.error(new Error('Attachment transfer was cancelled'));
      };
      request.send(file);

      return () => {
        if (!settled) request.abort();
      };
    });
  }

  /**
   * Confirms that Garage accepted the bytes and registers the object as a visible post attachment.
   */
  confirmAttachmentUpload(
    postId: string,
    request: ConfirmAttachmentUploadRequest,
  ): Observable<PostAttachment> {
    return this.http.post<PostAttachment, ConfirmAttachmentUploadRequest>(
      `${COMMUNITY_BASE}/posts/${postId}/attachments`,
      request,
      INLINE_FAILURE,
    );
  }

  /** Requests, transfers, and confirms one attachment while reporting byte progress and phase. */
  uploadAttachment(
    postId: string,
    file: File,
    request: AttachmentUploadUrlRequest,
    onProgress: (progress: AttachmentUploadProgress) => void,
  ): Observable<PostAttachment> {
    return this.requestAttachmentUploadUrl(postId, request).pipe(
      switchMap(upload => {
        const headers: Record<string, string> = {
          'Content-Type': upload.contentType,
          ...(upload.requiredHeaders ?? {}),
        };
        return this.uploadAttachmentBytes(upload.uploadUrl, file, headers, percent =>
          onProgress({ phase: 'uploading', percent }),
        ).pipe(
          tap(() => onProgress({ phase: 'confirming', percent: 100 })),
          switchMap(() =>
            this.confirmAttachmentUpload(postId, {
              uploadId: upload.uploadId,
              filename: file.name,
            }),
          ),
        );
      }),
    );
  }

  /**
   * Partially updates a community post (title, tags, markdown content, and optional reason). The
   * thread explains a refusal, so there is no global toast.
   */
  /**
   * Requests a one-minute Garage URL for an answer attachment.
   */
  requestAnswerAttachmentUploadUrl(
    answerId: string,
    request: AttachmentUploadUrlRequest,
  ): Observable<AttachmentUploadUrl> {
    return this.http.post<AttachmentUploadUrl, AttachmentUploadUrlRequest>(
      `${COMMUNITY_BASE}/answers/${answerId}/attachments/upload-url`,
      request,
      INLINE_FAILURE,
    );
  }

  /**
   * Confirms that Garage accepted the bytes and registers the object as an answer attachment.
   */
  confirmAnswerAttachmentUpload(
    answerId: string,
    request: ConfirmAttachmentUploadRequest,
  ): Observable<PostAttachment> {
    return this.http.post<PostAttachment, ConfirmAttachmentUploadRequest>(
      `${COMMUNITY_BASE}/answers/${answerId}/attachments`,
      request,
      INLINE_FAILURE,
    );
  }

  /**
   * Requests, transfers, and confirms one answer attachment while reporting byte progress.
   */
  uploadAnswerAttachment(
    answerId: string,
    file: File,
    request: AttachmentUploadUrlRequest,
    onProgress: (progress: AttachmentUploadProgress) => void,
  ): Observable<PostAttachment> {
    return this.requestAnswerAttachmentUploadUrl(answerId, request).pipe(
      switchMap(upload => {
        const headers: Record<string, string> = {
          'Content-Type': upload.contentType,
          ...(upload.requiredHeaders ?? {}),
        };
        return this.uploadAttachmentBytes(upload.uploadUrl, file, headers, percent =>
          onProgress({ phase: 'uploading', percent }),
        ).pipe(
          tap(() => onProgress({ phase: 'confirming', percent: 100 })),
          switchMap(() =>
            this.confirmAnswerAttachmentUpload(answerId, {
              uploadId: upload.uploadId,
              filename: file.name,
            }),
          ),
        );
      }),
    );
  }

  /**
   * Requests a one-minute Garage URL for a comment attachment.
   */
  requestCommentAttachmentUploadUrl(
    commentId: string,
    request: AttachmentUploadUrlRequest,
  ): Observable<AttachmentUploadUrl> {
    return this.http.post<AttachmentUploadUrl, AttachmentUploadUrlRequest>(
      `${COMMUNITY_BASE}/comments/${commentId}/attachments/upload-url`,
      request,
      INLINE_FAILURE,
    );
  }

  /**
   * Confirms that Garage accepted the bytes and registers the object as a comment attachment.
   */
  confirmCommentAttachmentUpload(
    commentId: string,
    request: ConfirmAttachmentUploadRequest,
  ): Observable<PostAttachment> {
    return this.http.post<PostAttachment, ConfirmAttachmentUploadRequest>(
      `${COMMUNITY_BASE}/comments/${commentId}/attachments`,
      request,
      INLINE_FAILURE,
    );
  }

  /**
   * Requests, transfers, and confirms one comment attachment while reporting byte progress.
   */
  uploadCommentAttachment(
    commentId: string,
    file: File,
    request: AttachmentUploadUrlRequest,
    onProgress: (progress: AttachmentUploadProgress) => void,
  ): Observable<PostAttachment> {
    return this.requestCommentAttachmentUploadUrl(commentId, request).pipe(
      switchMap(upload => {
        const headers: Record<string, string> = {
          'Content-Type': upload.contentType,
          ...(upload.requiredHeaders ?? {}),
        };
        return this.uploadAttachmentBytes(upload.uploadUrl, file, headers, percent =>
          onProgress({ phase: 'uploading', percent }),
        ).pipe(
          tap(() => onProgress({ phase: 'confirming', percent: 100 })),
          switchMap(() =>
            this.confirmCommentAttachmentUpload(commentId, {
              uploadId: upload.uploadId,
              filename: file.name,
            }),
          ),
        );
      }),
    );
  }

  updatePost(postId: string, request: UpdatePostRequest): Observable<PostDetail> {
    return this.http.patch<PostDetail, UpdatePostRequest>(
      `${COMMUNITY_BASE}/posts/${postId}`,
      request,
      { context: skipErrorToast() },
    );
  }

  /**
   * Soft deletes a post by marking is_deleted = true. The thread explains a refusal.
   */
  deletePost(postId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/posts/${postId}`, {
      context: skipErrorToast(),
    });
  }

  /**
   * Partially updates an answer (markdown content, and optional reason). The thread explains a
   * refusal, so there is no global toast.
   */
  updateAnswer(answerId: string, request: UpdateAnswerRequest): Observable<ThreadAnswer> {
    return this.http.patch<ThreadAnswer, UpdateAnswerRequest>(
      `${COMMUNITY_BASE}/answers/${answerId}`,
      request,
      { context: skipErrorToast() },
    );
  }

  /**
   * Soft deletes an answer by marking is_deleted = true. The thread explains a refusal.
   */
  deleteAnswer(answerId: string): Observable<void> {
    return this.http.delete<void>(`${COMMUNITY_BASE}/answers/${answerId}`, {
      context: skipErrorToast(),
    });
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
