import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/http/http-context-tokens';

import {
  AssignParticipantGroupRequest,
  CohortGroup,
  CohortParticipant,
  CohortParticipantPageResponse,
  CreateCohortGroupRequest,
  UpdateCohortGroupRequest,
} from './cohort-groups.models';

/** Participants requested per page; the groups page hands it to the pager. */
export const PARTICIPANTS_PAGE_SIZE = 100;

/** Skips the global toast. A new context per request, because the interceptor writes to it. */
function quietContext(quiet = true): { context?: HttpContext } {
  return quiet ? { context: skipErrorToast() } : {};
}

/**
 * Data-access boundary for group administration inside a course cohort. The mutations are shown
 * by the screen that sent it (a modal, the summary of a bulk change or a toast of the page), so
 * they skip the global toast. The reads are shared with other features: a caller passes `quiet`
 * only when it shows or absorbs the failure itself.
 */
@Injectable({ providedIn: 'root' })
export class CohortGroupsService {
  private readonly httpService = inject(HttpGenericService);

  /** Lists the active groups of the selected cohort. */
  listGroups(
    cohortId: () => string | undefined,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<CohortGroup[] | undefined> {
    return this.httpService.resource<CohortGroup[]>(() => {
      const id = cohortId();
      return id
        ? {
            url: `/course/course-cohorts/${encodeURIComponent(id)}/groups`,
            ...quietContext(options.quiet === true),
          }
        : undefined;
    });
  }

  /** Lists one role of the cohort. Professors and students both come from this endpoint. */
  listByRole(
    cohortId: () => string | undefined,
    role: () => 'STUDENT' | 'PROFESSOR',
    search: () => string,
  ): HttpResourceRef<CohortParticipantPageResponse | undefined> {
    return this.httpService.resource<CohortParticipantPageResponse>(() => {
      const id = cohortId();
      if (!id) return undefined;

      const params = new URLSearchParams({
        role: role(),
        page: '0',
        size: PARTICIPANTS_PAGE_SIZE.toString(),
      });
      const query = search().trim();
      if (query) params.set('search', query);

      return `/course/course-cohorts/${encodeURIComponent(id)}/participants?${params.toString()}`;
    });
  }

  /** Lists students and their complete group memberships for the current page. */
  listStudents(
    cohortId: () => string | undefined,
    page: () => number,
    search: () => string,
    sizeOrOptions?: (() => number) | { quiet?: boolean },
    maybeOptions: { quiet?: boolean } = {},
  ): HttpResourceRef<CohortParticipantPageResponse | undefined> {
    const sizeFn =
      typeof sizeOrOptions === 'function' ? sizeOrOptions : (): number => PARTICIPANTS_PAGE_SIZE;
    const options =
      typeof sizeOrOptions === 'object' && sizeOrOptions !== null ? sizeOrOptions : maybeOptions;
    return this.httpService.resource<CohortParticipantPageResponse>(() => {
      const id = cohortId();
      if (!id) return undefined;

      const params = new URLSearchParams({
        role: 'STUDENT',
        page: page().toString(),
        size: sizeFn().toString(),
      });
      const query = search().trim();
      if (query) params.set('search', query);

      return {
        url: `/course/course-cohorts/${encodeURIComponent(id)}/participants?${params.toString()}`,
        ...quietContext(options.quiet === true),
      };
    });
  }

  createGroup(cohortId: string, request: CreateCohortGroupRequest): Observable<CohortGroup> {
    return this.httpService.post<CohortGroup, CreateCohortGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups`,
      request,
      quietContext(),
    );
  }

  updateGroup(
    cohortId: string,
    groupId: string,
    request: UpdateCohortGroupRequest,
  ): Observable<CohortGroup> {
    return this.httpService.put<CohortGroup, UpdateCohortGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups/${encodeURIComponent(groupId)}`,
      request,
      quietContext(),
    );
  }

  deleteGroup(cohortId: string, groupId: string): Observable<void> {
    return this.httpService.delete<void>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups/${encodeURIComponent(groupId)}`,
      quietContext(),
    );
  }

  addStudentToGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
  ): Observable<CohortParticipant> {
    const request: AssignParticipantGroupRequest = { cohortGroupId };
    return this.httpService.put<CohortParticipant, AssignParticipantGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/group`,
      request,
      quietContext(),
    );
  }

  moveStudentToGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
  ): Observable<CohortParticipant> {
    const request: AssignParticipantGroupRequest = { cohortGroupId };
    return this.httpService.patch<CohortParticipant, AssignParticipantGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/group`,
      request,
      quietContext(),
    );
  }

  removeStudentFromGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
  ): Observable<CohortParticipant> {
    return this.httpService.delete<CohortParticipant>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/groups/${encodeURIComponent(cohortGroupId)}`,
      quietContext(),
    );
  }
}
