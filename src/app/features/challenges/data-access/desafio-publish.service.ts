import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { EnrollmentPageResponse } from '../../courses/data-access/enrollment.models';
import { PublishDesafioRequest, PublishDesafioResponse } from '../types/desafio-publish.model';

/** tpi-notifications (Tema 11) is camelCase-native, confirmed via its swagger.json. */
const DESAFIO_PUBLISH_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

/** Page size used while walking a cohort's enrollments to build the publish student list. */
const ENROLLMENTS_PAGE_SIZE = 100;

/**
 * Safety net against an unexpected backend pagination bug (e.g. `totalPages`
 * never decreasing): caps how many pages this walk will ever request.
 */
const MAX_ENROLLMENT_PAGES = 1000;

/**
 * Data-access service for the "Publicar desafío" trigger (HU2/5, Tema 11).
 * Connects to the already-existing, already-tested tpi-notifications endpoint
 * via `HttpGenericService` using `/notifications/docente/desafios` (the gateway
 * only routes `/api/<service>/**`), and separately reduces a
 * course cohort's enrollments (tpi-course, `/course/course-cohorts/{id}/enrollments`)
 * down to the flat list of validated, active student ids the publish endpoint requires.
 */
@Injectable({ providedIn: 'root' })
export class DesafioPublishService {
  private readonly httpService = inject(HttpGenericService);
  private readonly endpoint = '/notifications/docente/desafios';

  /**
   * Fires the notification and marks the challenge ready for publication on the
   * backend side. Caller must be the `docenteId` in the payload, else 403.
   *
   * @param desafioId The challenge UUID.
   * @param request Publish payload (docente, cohort, title, due date, message, students).
   */
  publish(desafioId: string, request: PublishDesafioRequest): Observable<PublishDesafioResponse> {
    return this.httpService.post<PublishDesafioResponse>(
      `${this.endpoint}/${desafioId}/publish`,
      request,
      DESAFIO_PUBLISH_REQUEST_OPTIONS,
    );
  }

  /**
   * Walks every page of a cohort's `VALIDATED` enrollments (the publish endpoint
   * requires at least one student id, so the full set must be resolved before
   * publishing can proceed), keeps only the still-`active` ones, and maps them
   * down to a flat list of student ids.
   *
   * @param cohortId The course cohort ("comisión") UUID.
   */
  getValidatedActiveStudentIds(cohortId: string): Observable<string[]> {
    const fetchPage = (page: number): Observable<EnrollmentPageResponse> =>
      this.httpService.get<EnrollmentPageResponse>(
        `/course/course-cohorts/${cohortId}/enrollments?status=VALIDATED&page=${page}&size=${ENROLLMENTS_PAGE_SIZE}`,
      );

    return fetchPage(0).pipe(
      expand(res =>
        res.page + 1 < res.totalPages && res.page + 1 < MAX_ENROLLMENT_PAGES
          ? fetchPage(res.page + 1)
          : EMPTY,
      ),
      reduce((acc, res) => acc.concat(res.content ?? []), [] as EnrollmentPageResponse['content']),
      map(entries =>
        entries.filter(entry => entry.status === 'VALIDATED' && entry.active).map(e => e.studentId),
      ),
    );
  }
}
