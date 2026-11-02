import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject, ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { catchError, forkJoin, map, of } from 'rxjs';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { GroupProgressDataPort } from './group-progress-data.port';
import { GroupProgress, GroupProgressResult } from './group-progress.models';

/** API prefix under `environment.apiUrl`: the gateway routes `/api/roadmap/**` to tpi-roadmap. */
const ROADMAP_API_PREFIX = '/roadmap';

/**
 * HTTP implementation of {@link GroupProgressDataPort} against `tpi-roadmap`
 * (`GET /courses/{courseId}/groups/{groupId}/progress`, T-45.2, T-45.10). The case-converter
 * interceptor already turns the snake_case wire into the camelCase model, so only the envelope is unwrapped.
 * Errors stay in the resource for the page, which shows its error state.
 */
@Injectable()
export class HttpGroupProgressAdapter extends GroupProgressDataPort {
  private readonly http = inject(HttpGenericService);

  override groupProgress(
    courseCohortId: () => string | undefined,
    groupId: () => string | undefined,
    page: () => number,
    pageSize: () => number,
  ): HttpResourceRef<GroupProgress | undefined> {
    return this.http.resource<GroupProgress>(
      () => {
        const course = courseCohortId();
        const group = groupId();
        return course && group
          ? {
              url: `${ROADMAP_API_PREFIX}/courses/${encodeURIComponent(course)}/groups/${encodeURIComponent(group)}/progress`,
              params: { page: page(), size: pageSize() },
              // The page shows a failed read as its error state, with a retry: no toast on top.
              context: new HttpContext().set(SKIP_ERROR_TOAST, true),
            }
          : undefined;
      },
      { parse: (raw: unknown): GroupProgress => (raw as ApiResponse<GroupProgress>).data },
    );
  }

  override cohortGroupsProgress(
    courseCohortId: () => string | undefined,
    groupIds: () => readonly string[] | undefined,
  ): ResourceRef<GroupProgressResult[] | undefined> {
    return rxResource({
      params: () => {
        const course = courseCohortId();
        const groups = groupIds();
        return course && groups ? { course, groups } : undefined;
      },
      stream: ({ params }) => {
        const { course, groups } = params;
        if (groups.length === 0) {
          return of([]);
        }
        return forkJoin(
          groups.map(groupId =>
            this.http
              .get<ApiResponse<GroupProgress>>(
                `${ROADMAP_API_PREFIX}/courses/${encodeURIComponent(course)}/groups/${encodeURIComponent(groupId)}/progress`,
                { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
              )
              .pipe(
                map(
                  (raw: unknown): GroupProgressResult => (raw as ApiResponse<GroupProgress>).data,
                ),
                catchError(() =>
                  of<GroupProgressResult>({ group: { id: groupId, name: '' }, error: true }),
                ),
              ),
          ),
        );
      },
    });
  }
}
