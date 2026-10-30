import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/interceptors/auth.interceptor';

import {
  AssignParticipantGroupRequest,
  ChangeParticipantRoleRequest,
  COHORT_PARTICIPANT_GROUP_ENDPOINT,
  COHORT_PARTICIPANT_ROLE_ENDPOINT,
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
  /** Bumped when another screen changes the participants, so every open list reads them again. */
  private readonly revision = signal(0);

  /** Tells the open participant lists that the participants changed elsewhere, e.g. staff added. */
  participantsChanged(): void {
    this.revision.update(value => value + 1);
  }

  /**
   * Declarative query resource to fetch the unified participants of a cohort.
   * Dynamically tracks signal reads for cohort ID, search term, role filter, page, and size,
   * and loads again after {@link participantsChanged}.
   * `quiet` skips the global toast for a screen that shows the load error itself.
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
      // Each read builds a new request, so a bump reloads with the same filters.
      this.revision();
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
      return {
        url: `${endpoint}?${params.toString()}`,
        ...(options.quiet ? { context: skipErrorToast() } : {}),
      };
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

    // A one-off action: the page toasts the failure. The request skips the global toast, which stays silent on validation and access errors.
    return this.httpService.patch<CohortParticipant>(endpoint, payload, {
      context: skipErrorToast(),
    });
  }

  /**
   * Withdraws or reactivates a teaching-staff assignment (professor, read-only professor or
   * manager). Calls `PATCH /course/course-cohorts/{cohortId}/professors/{professorId}`, where
   * `professorId` is the participant `id` of that assignment.
   *
   * The screen shows the failure itself: the withdrawal modal next to the reason, a reactivation
   * in a toast of the page. The request skips the global toast, which stays silent on validation and access errors.
   */
  updateProfessorStatus(
    cohortId: string,
    professorId: string,
    payload: UpdateCohortProfessorStatusRequest,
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

    return this.httpService.patch<CohortParticipant>(endpoint, payload, {
      context: skipErrorToast(),
    });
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
}
