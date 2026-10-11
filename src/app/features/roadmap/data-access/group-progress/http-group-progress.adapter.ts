import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { GroupProgressDataPort } from './group-progress-data.port';
import { GroupProgress } from './group-progress.models';

/** API prefix under `environment.apiUrl`: the gateway routes `/api/roadmap/**` to tpi-roadmap. */
const ROADMAP_API_PREFIX = '/roadmap';

/**
 * HTTP implementation of {@link GroupProgressDataPort} against `tpi-roadmap`
 * (`GET /courses/{courseId}/groups/{groupId}/progress`, T-45.2). The case-converter interceptor
 * already turns the snake_case wire into the camelCase model, so only the envelope is unwrapped.
 * Errors stay in the resource for the page, which shows its error state.
 */
@Injectable()
export class HttpGroupProgressAdapter extends GroupProgressDataPort {
  private readonly http = inject(HttpGenericService);

  override groupProgress(
    courseCohortId: () => string | undefined,
    groupId: () => string | undefined,
  ): HttpResourceRef<GroupProgress | undefined> {
    return this.http.resource<GroupProgress>(
      () => {
        const course = courseCohortId();
        const group = groupId();
        return course && group
          ? `${ROADMAP_API_PREFIX}/courses/${encodeURIComponent(course)}/groups/${encodeURIComponent(group)}/progress`
          : undefined;
      },
      { parse: (raw: unknown): GroupProgress => (raw as ApiResponse<GroupProgress>).data },
    );
  }
}
