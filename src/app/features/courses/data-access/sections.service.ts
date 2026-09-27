import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';

import { SectionPageResponse, SectionResponse } from './section.models';

/**
 * Data-access service for cohort sections (US #2197 — [G01]).
 *
 * Wraps the tpi-course endpoints:
 * - GET /course/course-cohorts/{courseCohortId}/sections  (paginated list)
 * - GET /course/course-sections/{courseSectionId}         (detail)
 *
 * Baja (isActive=false) sections are excluded by the backend, so the list
 * only surfaces active sections. This service is the base for the alta/edición
 * (T2), mostrar/ocultar/baja (T3) and reordenamiento (T4) tasks.
 */
@Injectable({ providedIn: 'root' })
export class SectionsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Declarative query resource listing the sections of a course cohort.
   * The cohort id, page and size signals drive automatic re-fetches; the
   * request is paused (returns undefined) while no cohort id is available.
   *
   * @param courseCohortId Signal returning the cohort identifier (or undefined).
   * @param page Signal returning the zero-based page index.
   * @param size Signal returning the page size (max 50 per the backend contract).
   */
  listCohortSections(
    courseCohortId: () => string | undefined,
    page: () => number,
    size: () => number,
  ): HttpResourceRef<SectionPageResponse | undefined> {
    return this.httpService.resource<SectionPageResponse>(() => {
      const id = courseCohortId();
      if (!id) {
        return undefined;
      }
      const params = new URLSearchParams();
      params.set('page', page().toString());
      params.set('size', size().toString());
      return `/course/course-cohorts/${id}/sections?${params.toString()}`;
    });
  }

  /**
   * Declarative query resource retrieving a single section by its identifier.
   * The request is paused (returns undefined) while no section id is available.
   *
   * @param courseSectionId Signal returning the section identifier (or undefined).
   */
  getSectionById(
    courseSectionId: () => string | undefined,
  ): HttpResourceRef<SectionResponse | undefined> {
    return this.httpService.resource<SectionResponse>(() => {
      const id = courseSectionId();
      if (!id) {
        return undefined;
      }
      return `/course/course-sections/${id}`;
    });
  }
}
