import { Injectable, inject } from '@angular/core';
import { forkJoin, Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  CohortCommunity,
  CohortMe,
  CreateAnswerRequest,
  Forum,
  PostDetail,
  ThreadAnswer,
  VoteRequest,
  VoteResponse,
  VoteValue,
} from './community.models';

const COMMUNITY_BASE = '/community';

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
}
