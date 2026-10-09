import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';
import { PermissionsService } from '../../../../../core/services/permissions.service';

import { CourseCohortPageResponse } from '../../../../courses/data-access/course-cohort.models';
import { AdminUser } from '../../../data-access/admin-users.model';
import { TeacherPanel, teacherPanelEndpoint } from './teacher-panel.models';

/** Cohorts offered in the course picker: one page, more than a person teaches or runs at once. */
export const MY_COURSES_PAGE_SIZE = 100;

/** First page of the user's cohorts in every status, as `CoursesService.getMyCohorts` asks for it. */
export const MY_COURSES_ENDPOINT = `/course/course-cohorts/me?page=0&size=${MY_COURSES_PAGE_SIZE}`;

/**
 * Data access of the teacher panel (HU12). The backend scopes the answer to the caller: an ADMIN
 * reads any course, and a PROFESSOR only their own (everything else is a 403 with no data).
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
   */
  myCoursesResource(): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return this.httpService.resource<CourseCohortPageResponse>(() =>
      this.permissions.can('listOwnCohorts') ? MY_COURSES_ENDPOINT : undefined,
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

  /**
   * Users directory of T01, to put a name, an email and a legajo to the ids of the panel. One call
   * for the whole directory, not one per student. Only an ADMIN or a GESTOR may read it, so for
   * anyone else it fails and the panel falls back to showing ids.
   *
   * @param enabled reactive switch; while false nothing is requested
   */
  directoryResource(enabled: () => boolean): HttpResourceRef<AdminUser[] | undefined> {
    return this.httpService.resource<AdminUser[]>(() => (enabled() ? API.users : undefined));
  }
}
