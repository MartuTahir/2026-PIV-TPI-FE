import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import {
  AssignParticipantGroupRequest,
  CohortGroup,
  CohortParticipant,
  CohortParticipantPageResponse,
  CreateCohortGroupRequest,
} from './cohort-groups.models';

const PARTICIPANTS_PAGE_SIZE = 100;

function skipCaseConversion(): { context: HttpContext } {
  return { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) };
}

/** Data-access boundary for group administration inside a course cohort. */
@Injectable({ providedIn: 'root' })
export class CohortGroupsService {
  private readonly httpService = inject(HttpGenericService);

  /** Lists the active groups of the selected cohort. */
  listGroups(cohortId: () => string | undefined): HttpResourceRef<CohortGroup[] | undefined> {
    return this.httpService.resource<CohortGroup[]>(() => {
      const id = cohortId();
      return id ? `/course/course-cohorts/${encodeURIComponent(id)}/groups` : undefined;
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
      skipCaseConversion(),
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
      skipCaseConversion(),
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
      skipCaseConversion(),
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
