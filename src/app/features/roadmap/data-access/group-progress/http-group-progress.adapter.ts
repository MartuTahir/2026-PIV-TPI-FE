import { Injectable, inject } from '@angular/core';

import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { GroupProgressDataPort } from './group-progress-data.port';
import { GroupProgress } from './group-progress.models';

/** API prefix under `environment.apiUrl`: the gateway routes `/api/roadmap/**` to tpi-roadmap. */
const ROADMAP_API_PREFIX = '/roadmap';

/**
 * HTTP implementation of {@link GroupProgressDataPort} against `tpi-roadmap`
 * (`GET /courses/{courseId}/groups/{groupId}/progress`, T-45.2). The case-converter interceptor
 * already turns the snake_case wire into the camelCase model, so there is nothing to map. Errors
 * are left untouched for the page, which shows its error state.
 */
@Injectable()
export class HttpGroupProgressAdapter extends GroupProgressDataPort {
  private readonly http = inject(HttpGenericService);

  override getGroupProgress(courseCohortId: string, groupId: string): Observable<GroupProgress> {
    return this.http
      .get<ApiResponse<GroupProgress>>(
        `${ROADMAP_API_PREFIX}/courses/${encodeURIComponent(courseCohortId)}/groups/${encodeURIComponent(groupId)}/progress`,
      )
      .pipe(map((response: ApiResponse<GroupProgress>) => response.data));
  }
}
