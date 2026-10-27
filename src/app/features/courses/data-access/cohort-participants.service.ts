import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/interceptors/auth.interceptor';

import {
  AssignParticipantGroupRequest,
  ChangeParticipantRoleRequest,
  ChangeParticipantStatusRequest,
  COHORT_PARTICIPANT_GROUP_ENDPOINT,
  COHORT_PARTICIPANT_ROLE_ENDPOINT,
  COHORT_PARTICIPANT_STATUS_ENDPOINT,
  COHORT_PARTICIPANTS_ENDPOINT,
  COHORT_PROFESSOR_ENDPOINT,
  CohortParticipant,
  CohortParticipantPageResponse,
  UpdateCohortProfessorStatusRequest,
} from './cohort-participant.models';

/**
 * Reactive data-access service for managing and querying cohort participants.
 * Combines Angular 22's native `httpResource` for declarative queries with
 * Observable mutations for role and group assignments.
 */
@Injectable({ providedIn: 'root' })
export class CohortParticipantsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Declarative query resource to fetch the unified participants of a cohort.
   * Dynamically tracks signal reads for cohort ID, search term, role filter, page, and size.
   */
  getCohortParticipantsResource(
    cohortId: () => string | null | undefined,
    search: () => string = () => '',
    role: () => string = () => '',
    page: () => number = () => 0,
    size: () => number = () => 100,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<CohortParticipantPageResponse | undefined> {
    return this.httpService.resource<CohortParticipantPageResponse>(() => {
      const id = cohortId();
      if (!id) {
        return '';
      }

      const params = new URLSearchParams();
      params.set('page', page().toString());
      params.set('size', size().toString());

      const roleFilter = role().trim();
      if (roleFilter) {
        params.set('role', roleFilter);
      }

      const query = search().trim();
      if (query) {
        params.set('search', query);
      }

      const endpoint = COHORT_PARTICIPANTS_ENDPOINT.replace('{cohortId}', encodeURIComponent(id));
      const url = `${endpoint}?${params.toString()}`;
      return options.quiet ? { url, context: skipErrorToast() } : url;
    });
  }

  /**
   * Updates a participant's role within the cohort.
   * Calls `PATCH /course/course-cohorts/{cohortId}/participants/{participantId}/role`.
   */
  changeParticipantRole(
    cohortId: string,
    participantId: string,
    payload: ChangeParticipantRoleRequest,
  ): Observable<CohortParticipant> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador del curso.'));
    }
    if (!participantId) {
      return throwError(() => new Error('Falta el identificador del participante.'));
    }

    const endpoint = COHORT_PARTICIPANT_ROLE_ENDPOINT.replace(
      '{cohortId}',
      encodeURIComponent(cohortId),
    ).replace('{participantId}', encodeURIComponent(participantId));

    // The page shows the failure in one toast of its own, so the global one is skipped.
    return this.httpService.patch<CohortParticipant>(endpoint, payload, {
      context: skipErrorToast(),
    });
  }

  /**
   * Withdraws or reactivates a teaching-staff assignment (professor, read-only professor or
   * manager). Calls `PATCH /course/course-cohorts/{cohortId}/professors/{professorId}`, where
   * `professorId` is the participant `id` of that assignment.
   */
  updateProfessorStatus(
    cohortId: string,
    professorId: string,
    payload: UpdateCohortProfessorStatusRequest,
    options: { quiet?: boolean } = {},
  ): Observable<CohortParticipant> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador del curso.'));
    }
    if (!professorId) {
      return throwError(() => new Error('Falta el identificador del participante.'));
    }

    const endpoint = COHORT_PROFESSOR_ENDPOINT.replace(
      '{cohortId}',
      encodeURIComponent(cohortId),
    ).replace('{professorId}', encodeURIComponent(professorId));

    return this.httpService.patch<CohortParticipant>(
      endpoint,
      payload,
      options.quiet ? { context: skipErrorToast() } : undefined,
    );
  }

  /**
   * Assigns or clears a student's cohort group.
   * Calls `PUT /course/course-cohorts/{cohortId}/participants/{participantId}/group`.
   */
  assignParticipantGroup(
    cohortId: string,
    participantId: string,
    payload: AssignParticipantGroupRequest,
  ): Observable<CohortParticipant> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador del curso.'));
    }
    if (!participantId) {
      return throwError(() => new Error('Falta el identificador del participante.'));
    }

    const endpoint = COHORT_PARTICIPANT_GROUP_ENDPOINT.replace(
      '{cohortId}',
      encodeURIComponent(cohortId),
    ).replace('{participantId}', encodeURIComponent(participantId));

    return this.httpService.put<CohortParticipant>(endpoint, payload);
  }

  /**
   * Updates a participant's status (e.g. 'INACTIVE' for baja, 'ACTIVE' for alta).
   * Calls `PATCH /course/course-cohorts/{cohortId}/participants/{participantId}/status`.
   */
  changeParticipantStatus(
    cohortId: string,
    participantId: string,
    payload: ChangeParticipantStatusRequest,
  ): Observable<CohortParticipant> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador del curso.'));
    }
    if (!participantId) {
      return throwError(() => new Error('Falta el identificador del participante.'));
    }

    const endpoint = COHORT_PARTICIPANT_STATUS_ENDPOINT.replace(
      '{cohortId}',
      encodeURIComponent(cohortId),
    ).replace('{participantId}', encodeURIComponent(participantId));

    return this.httpService.patch<CohortParticipant>(endpoint, payload);
  }
}
