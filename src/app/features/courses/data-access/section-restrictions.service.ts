import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, Observable, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { fetchAllPages } from '../../../core/http/fetch-all-pages';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { ApiResponse } from '../../../core/models/api-response.model';

import {
  CourseSectionPageResponse,
  CourseSectionItem,
  SectionRestrictionConfiguration,
} from './course-section.models';

/**
 * Queries sections and persists their real restriction configuration. Every caller shows the
 * failure itself (the restriction editor next to its fields, the section cards by leaving the
 * restrictions out), so none of these requests shows the global toast.
 */
/** Maximum page size accepted by the cohort sections endpoint. */
const SECTION_PAGE_SIZE = 50;

@Injectable({ providedIn: 'root' })
export class SectionRestrictionsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Lists every section of the cohort, all pages read: the backend answers at most
   * {@link SECTION_PAGE_SIZE} per page and a prerequisite may be any of them.
   */
  listSections(cohortId: () => string | undefined): ResourceRef<CourseSectionItem[] | undefined> {
    return rxResource({
      params: () => cohortId(),
      stream: ({ params: id }) => (id ? this.fetchAllSectionPages(id) : of(undefined)),
    });
  }

  private fetchAllSectionPages(cohortId: string): Observable<CourseSectionItem[]> {
    return fetchAllPages(page =>
      this.http
        .get<CourseSectionPageResponse>(
          `/course/course-cohorts/${encodeURIComponent(cohortId)}/sections?page=${page}&size=${SECTION_PAGE_SIZE}`,
          { context: skipErrorToast() },
        )
        .pipe(
          map(response => ({ items: response.content ?? [], totalPages: response.totalPages })),
        ),
    );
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
