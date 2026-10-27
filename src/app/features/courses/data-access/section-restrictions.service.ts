import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { ApiResponse } from '../../../core/models/api-response.model';

import {
  CourseSectionPageResponse,
  SectionRestrictionConfiguration,
} from './course-section.models';

/**
 * Queries sections and persists their real restriction configuration. Every caller shows its
 * own error (the section settings page, the section drawer) or absorbs it on purpose (the
 * restriction summaries of the general content), so no request raises the global toast.
 */
/** The largest page the sections endpoint answers. */
const SECTIONS_PAGE_SIZE = 50;

@Injectable({ providedIn: 'root' })
export class SectionRestrictionsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Every section of the cohort, walking all the pages (the backend caps a page at 50): a
   * condition may point at any of them, and a missing one would block saving the restrictions.
   * Must be called in an injection context.
   */
  listSections(
    cohortId: () => string | undefined,
  ): ResourceRef<CourseSectionPageResponse | undefined> {
    return rxResource({
      params: () => cohortId(),
      stream: ({ params: id }) => {
        const page = (index: number): Observable<CourseSectionPageResponse> =>
          this.http.get<CourseSectionPageResponse>(
            `/course/course-cohorts/${id}/sections?page=${index}&size=${SECTIONS_PAGE_SIZE}`,
            { context: skipErrorToast() },
          );
        return page(0).pipe(
          expand(response =>
            response.page + 1 < response.totalPages ? page(response.page + 1) : EMPTY,
          ),
          reduce(
            (all, response): CourseSectionPageResponse => ({
              ...response,
              page: 0,
              content: [...all.content, ...(response.content ?? [])],
            }),
            { content: [], page: 0, size: SECTIONS_PAGE_SIZE, totalElements: 0, totalPages: 0 },
          ),
        );
      },
    });
  }

  /** Loads the current persisted restrictions for the selected section. */
  restrictions(
    sectionId: () => string | undefined,
  ): HttpResourceRef<SectionRestrictionConfiguration | undefined> {
    return this.http.resource<SectionRestrictionConfiguration>(() => {
      const id = sectionId();
      return id
        ? { url: `/course/course-sections/${id}/restrictions`, context: skipErrorToast() }
        : undefined;
    });
  }

  /** Retrieves the persisted restrictions for one section as an imperative request. */
  getRestrictions(sectionId: string): Observable<SectionRestrictionConfiguration> {
    return this.http
      .get<SectionRestrictionConfiguration | ApiResponse<SectionRestrictionConfiguration>>(
        `/course/course-sections/${encodeURIComponent(sectionId)}/restrictions`,
        { context: skipErrorToast() },
      )
      .pipe(map(response => ('data' in response ? response.data : response)));
  }

  /** Atomically replaces the selected section's complete restriction set. */
  replaceRestrictions(
    sectionId: string,
    configuration: SectionRestrictionConfiguration,
  ): Observable<SectionRestrictionConfiguration> {
    return this.http.put<SectionRestrictionConfiguration, SectionRestrictionConfiguration>(
      `/course/course-sections/${sectionId}/restrictions`,
      configuration,
      { context: skipErrorToast() },
    );
  }
}
