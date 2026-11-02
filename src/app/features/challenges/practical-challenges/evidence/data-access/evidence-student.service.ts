import { Injectable, ResourceRef, computed, inject } from '@angular/core';
import { rxResource, toObservable } from '@angular/core/rxjs-interop';

import { EMPTY, Observable, expand, filter, last, map, takeUntil } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import {
  COHORT_PARTICIPANTS_ENDPOINT,
  CohortParticipant,
  CohortParticipantPageResponse,
} from '../../../../courses/data-access/cohort-participant.models';

/**
 * Resolves only the authorized attempt owner, including cohorts larger than one page. The roster
 * depends on the teacher's role in the cohort (a 403 is an expected answer): the screens fall back
 * to "name not available", so no failure is toasted.
 */
@Injectable({ providedIn: 'root' })
export class EvidenceStudentService {
  private readonly http = inject(HttpGenericService);

  nameResource(
    identity: () => { attemptId: string; studentId: string; cohortId: string } | undefined,
  ): ResourceRef<string | null | undefined> {
    const selection = computed(identity);
    const changes = toObservable(selection);
    return rxResource({
      params: selection,
      stream: ({ params }) => {
        const endpoint = COHORT_PARTICIPANTS_ENDPOINT.replace(
          '{cohortId}',
          encodeURIComponent(params.cohortId),
        );
        const page = (index: number): Observable<CohortParticipantPageResponse> =>
          this.http
            .get<CohortParticipantPageResponse>(`${endpoint}?page=${index}&size=100&role=STUDENT`, {
              context: skipErrorToast(),
            })
            .pipe(
              map(result => {
                if (
                  result.page !== index ||
                  !Number.isInteger(result.totalPages) ||
                  result.totalPages < 0 ||
                  !Array.isArray(result.content) ||
                  (!result.content.length && index + 1 < result.totalPages)
                ) {
                  throw new Error('Invalid participant pagination');
                }
                return result;
              }),
            );
        const find = (result: CohortParticipantPageResponse): CohortParticipant | undefined =>
          result.content.find(person => person.userId === params.studentId);
        return page(0).pipe(
          expand(
            result =>
              !find(result) && result.page + 1 < result.totalPages ? page(result.page + 1) : EMPTY,
            1,
          ),
          last(),
          map(result => {
            const person = find(result);
            const fullName = person?.fullName?.trim();
            if (fullName) return fullName;
            const name = [person?.firstName, person?.lastName].filter(Boolean).join(' ').trim();
            return name ? name : null;
          }),
          // Also cancel when selection becomes idle, not only when a new load starts.
          takeUntil(changes.pipe(filter(current => current !== params))),
        );
      },
    });
  }
}
