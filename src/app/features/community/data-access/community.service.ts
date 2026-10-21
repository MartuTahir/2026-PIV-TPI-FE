import { HttpContext, HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin, Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  CohortCommunity,
  CohortMe,
  CreatePostRequest,
  Forum,
  ModerationActionRequest,
  ModerationActionResponse,
  PostResponse,
  ReportItem,
  ReportPage,
  ReportPageQuery,
  ReportTargetType,
  ResolveReportRequest,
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
}
