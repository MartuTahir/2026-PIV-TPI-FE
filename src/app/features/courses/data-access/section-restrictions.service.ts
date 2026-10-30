import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { ApiResponse } from '../../../core/models/api-response.model';

import {
  CourseSectionPageResponse,
  SectionRestrictionConfiguration,
} from './course-section.models';

/**
 * Queries sections and persists their real restriction configuration. Every caller shows the
 * failure itself (the restriction editor next to its fields, the section cards by leaving the
 * restrictions out), so none of these requests shows the global toast.
 */
@Injectable({ providedIn: 'root' })
export class SectionRestrictionsService {
  private readonly http = inject(HttpGenericService);

  /** Lists real backend sections; the page only mocks their editing experience. */
  listSections(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CourseSectionPageResponse | undefined> {
    return this.http.resource<CourseSectionPageResponse>(() => {
      const id = cohortId();
      return id
        ? { url: `/course/course-cohorts/${id}/sections?page=0&size=50`, context: skipErrorToast() }
        : undefined;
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
