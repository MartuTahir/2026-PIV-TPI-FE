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

  /**
   * Lists students and their complete group memberships for the current page. `quiet` skips the
   * global toast, for a screen that shows the failure itself.
   */
  listStudents(
    cohortId: () => string | undefined,
    page: () => number,
    search: () => string,
    options: { quiet?: boolean } = {},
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

      const url = `/course/course-cohorts/${encodeURIComponent(id)}/participants?${params.toString()}`;
      return options.quiet ? { url, context: skipErrorToast() } : url;
    });
  }

  // Creating, renaming and deleting groups only happen in the groups page, which shows the
  // failure in the drawer field or in the confirmation: no global toast.
  createGroup(cohortId: string, request: CreateCohortGroupRequest): Observable<CohortGroup> {
    return this.httpService.post<CohortGroup, CreateCohortGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups`,
      request,
      { context: skipErrorToast() },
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
      { context: skipErrorToast() },
    );
  }

  deleteGroup(cohortId: string, groupId: string): Observable<void> {
    return this.httpService.delete<void>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/groups/${encodeURIComponent(groupId)}`,
      { context: skipErrorToast() },
    );
  }

  /** `quiet` skips the global toast, for a screen that reports the failure itself. */
  addStudentToGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
    options: { quiet?: boolean } = {},
  ): Observable<CohortParticipant> {
    const request: AssignParticipantGroupRequest = { cohortGroupId };
    return this.httpService.put<CohortParticipant, AssignParticipantGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/group`,
      request,
      options.quiet ? { context: skipErrorToast() } : undefined,
    );
  }

  moveStudentToGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
  ): Observable<CohortParticipant> {
    const request: AssignParticipantGroupRequest = { cohortGroupId };
    // Only the groups page moves students, and it reports the failures in one callout.
    return this.httpService.patch<CohortParticipant, AssignParticipantGroupRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/group`,
      request,
      { context: skipErrorToast() },
    );
  }

  /** `quiet` skips the global toast, for a screen that reports the failure itself. */
  removeStudentFromGroup(
    cohortId: string,
    participantId: string,
    cohortGroupId: string,
    options: { quiet?: boolean } = {},
  ): Observable<CohortParticipant> {
    return this.httpService.delete<CohortParticipant>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants/${encodeURIComponent(participantId)}/groups/${encodeURIComponent(cohortGroupId)}`,
      options.quiet ? { context: skipErrorToast() } : undefined,
    );
  }
}
