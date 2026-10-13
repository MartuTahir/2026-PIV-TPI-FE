import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { PermissionsService } from '../../../../../core/services/permissions.service';

import { CourseCohortPageResponse } from '../../../../courses/data-access/course-cohort.models';
import { SourceIngestionStats } from '../../06-ingestion-monitor/data-access/ingestion-event.model';
import {
  SOURCES_FRESHNESS_ENDPOINT,
  TeacherPanel,
  teacherPanelEndpoint,
} from './teacher-panel.models';

/** Cohorts offered in the course picker: one page, more than a person teaches or runs at once. */
export const MY_COURSES_PAGE_SIZE = 100;

/** First page of the user's cohorts in every status, as `CoursesService.getMyCohorts` asks for it. */
export const MY_COURSES_ENDPOINT = `/course/course-cohorts/me?page=0&size=${MY_COURSES_PAGE_SIZE}`;

/**
 * Data access of the teacher panel (HU12). The backend scopes the answer to the caller: an ADMIN
 * reads any course, and a PROFESSOR only their own (everything else is a 403 with no data). The
 * panel carries ids and no names: the page resolves them one id at a time with `UserLookupService`.
 */
@Injectable({ providedIn: 'root' })
export class TeacherPanelService {
  private readonly httpService = inject(HttpGenericService);
  private readonly permissions = inject(PermissionsService);

  /**
   * Cohorts of the signed-in user (T02 `GET /course/course-cohorts/me`), to pick the course of the
   * panel from a list. T02 answers that endpoint with a 403 to an ADMIN, and the auth interceptor
   * turns an unhandled error into a toast, so it is only asked for by a role T02 serves
   * (`listOwnCohorts`). Everyone else keeps typing the course id, until T02 lets an ADMIN list the
   * cohorts (tpi-course#75).
   *
   * The list is optional: when it cannot be read the form keeps the typed identifier, so the
   * failure raises no global toast (`SKIP_ERROR_TOAST`).
   */
  myCoursesResource(): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return this.httpService.resource<CourseCohortPageResponse>(() =>
      this.permissions.can('listOwnCohorts')
        ? { url: MY_COURSES_ENDPOINT, context: new HttpContext().set(SKIP_ERROR_TOAST, true) }
        : undefined,
    );
  }

  /**
   * Freshness of every source of ingestion, read on its own because the badge of the panel follows
   * the sources every few seconds and the panel is too heavy for that. It is idle until `enabled`
   * says there is a panel on screen with a freshness to follow.
   *
   * The read is optional (it is ADMIN only on the backend): when it cannot be made the badge keeps
   * the freshness the panel came with, so the failure raises no global toast (`SKIP_ERROR_TOAST`).
   *
   * @param enabled reactive switch: true while the panel on screen carries a freshness
   */
  freshnessResource(enabled: () => boolean): HttpResourceRef<SourceIngestionStats[] | undefined> {
    return this.httpService.resource<SourceIngestionStats[]>(() =>
      enabled()
        ? {
            url: SOURCES_FRESHNESS_ENDPOINT,
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined,
    );
  }

  /**
   * Panel of the course returned by `courseId`, re-read whenever it changes. A blank or missing
   * id keeps the resource idle, so nothing is requested until there is a course to ask for.
   * Resources must be created from an injection context (e.g. a component field initializer).
   *
   * @param courseId reactive source of the course id, usually a route param signal
   */
  panelResource(courseId: () => string | undefined): HttpResourceRef<TeacherPanel | undefined> {
    return this.httpService.resource<TeacherPanel>(() => {
      const id = courseId()?.trim();
      return id ? teacherPanelEndpoint(id) : undefined;
    });
  }
}
