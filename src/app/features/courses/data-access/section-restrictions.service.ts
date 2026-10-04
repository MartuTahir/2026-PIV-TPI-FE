import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';

import {
  CourseSectionPageResponse,
  SectionRestrictionConfiguration,
} from './course-section.models';

/** Queries sections and persists their real restriction configuration. */
@Injectable({ providedIn: 'root' })
export class SectionRestrictionsService {
  private readonly http = inject(HttpGenericService);

  /** Lists real backend sections; the page only mocks their editing experience. */
  listSections(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CourseSectionPageResponse | undefined> {
    return this.http.resource<CourseSectionPageResponse>(() => {
      const id = cohortId();
      return id ? `/course/course-cohorts/${id}/sections?page=0&size=50` : undefined;
    });
  }

  /** Loads the current persisted restrictions for the selected section. */
  restrictions(
    sectionId: () => string | undefined,
  ): HttpResourceRef<SectionRestrictionConfiguration | undefined> {
    return this.http.resource<SectionRestrictionConfiguration>(() => {
      const id = sectionId();
      return id ? `/course/course-sections/${id}/restrictions` : undefined;
    });
  }

  /** Atomically replaces the selected section's complete restriction set. */
  replaceRestrictions(
    sectionId: string,
    configuration: SectionRestrictionConfiguration,
  ): Observable<SectionRestrictionConfiguration> {
    // Keep camelCase fields from the generated OpenAPI contract intact.
    return this.http.put<SectionRestrictionConfiguration, string>(
      `/course/course-sections/${sectionId}/restrictions`,
      JSON.stringify(configuration),
      { headers: { 'Content-Type': 'application/json' } },
    );
  }
}
