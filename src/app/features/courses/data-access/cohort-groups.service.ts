import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';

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

/** Data-access boundary for group administration inside a course cohort. */
@Injectable({ providedIn: 'root' })
export class CohortGroupsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Lists the active groups of the selected cohort. `quiet` skips the global toast, for a screen
   * that shows the failure itself.
   */
  listGroups(
    cohortId: () => string | undefined,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<CohortGroup[] | undefined> {
    return this.httpService.resource<CohortGroup[]>(() => {
      const id = cohortId();
      if (!id) return undefined;
      const url = `/course/course-cohorts/${encodeURIComponent(id)}/groups`;
      return options.quiet ? { url, context: skipErrorToast() } : url;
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
  ): HttpResourceRef<CohortParticipantPageResponse | undefined> {
    return this.httpService.resource<CohortParticipantPageResponse>(() => {
      const id = cohortId();
      if (!id) return undefined;

      const params = new URLSearchParams({
        role: 'STUDENT',
        page: page().toString(),
        size: PARTICIPANTS_PAGE_SIZE.toString(),
      });
      const query = search().trim();
      if (query) params.set('search', query);

      return `/course/course-cohorts/${encodeURIComponent(id)}/participants?${params.toString()}`;
    });
  }

  createGroup(cohortId: string, request: CreateCohortGroupRequest): Observable<CohortGroup> {
    return this.httpService.post<CohortGroup, CreateCohortGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups`,
      request,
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
    );
  }

  deleteGroup(cohortId: string, groupId: string): Observable<void> {
    return this.httpService.delete<void>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups/${encodeURIComponent(groupId)}`,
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
    );
  }

  removeStudentFromGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
  ): Observable<CohortParticipant> {
    return this.httpService.delete<CohortParticipant>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/groups/${encodeURIComponent(cohortGroupId)}`,
    );
  }
}
