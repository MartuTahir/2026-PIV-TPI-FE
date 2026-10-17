import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { PermissionsService } from '../../../../../core/services/permissions.service';

import { CourseCohortDetail } from '../../../../courses/data-access/cohort-detail.models';
import { CourseCohortPageResponse } from '../../../../courses/data-access/course-cohort.models';
import { SourceIngestionStats } from '../../06-ingestion-monitor/data-access/ingestion-event.model';
import {
  ManualNoticeResult,
  NOTICES_ENDPOINT,
  SOURCES_FRESHNESS_ENDPOINT,
  TeacherPanel,
  teacherPanelEndpoint,
} from './teacher-panel.models';

/** Cohorts offered in the course picker: one page, more than a person teaches or runs at once. */
export const MY_COURSES_PAGE_SIZE = 100;

/** First page of the user's cohorts in every status, as `CoursesService.getMyCohorts` asks for it. */
export const MY_COURSES_ENDPOINT = `/course/course-cohorts/me?page=0&size=${MY_COURSES_PAGE_SIZE}`;

/** One cohort of T02; the id is encoded, so one typed by hand cannot change the path. */
export function courseCohortEndpoint(courseId: string): string {
  return `/course/course-cohorts/${encodeURIComponent(courseId)}`;
}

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
   * panel from a list. It is only asked for by a role T02 serves it to (`pickTeacherPanelCourse`);
   * to an ADMIN, T02 lists every non-deleted cohort instead of their own.
   *
   * The list is optional: when it cannot be read the form keeps the typed identifier, so the
   * failure raises no global toast (`SKIP_ERROR_TOAST`).
   */
  myCoursesResource(): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return this.httpService.resource<CourseCohortPageResponse>(() =>
      this.permissions.can('pickTeacherPanelCourse')
        ? { url: MY_COURSES_ENDPOINT, context: new HttpContext().set(SKIP_ERROR_TOAST, true) }
        : undefined,
    );
  }

  /**
   * One cohort (T02 `GET /course/course-cohorts/{id}`), to show the course on screen by its name
   * instead of its identifier, when `/me` does not list it (e.g. beyond its first page). It is only
   * asked for by a role T02 serves it to (`readCohortById`): an ADMIN would get a 403 until
   * tpi-course#139 adds the role, so they get the identifier without a request that is bound to
   * fail. A blank or missing id keeps the resource idle: the page passes none when the user's list
   * already names the course, so nothing more is asked for.
   *
   * The name is optional: when it cannot be read the page shows the identifier, so the failure
   * raises no global toast (`SKIP_ERROR_TOAST`).
   *
   * @param courseId reactive source of the cohort id, the same course the panel is read for
   */
  courseResource(
    courseId: () => string | undefined,
  ): HttpResourceRef<CourseCohortDetail | undefined> {
    return this.httpService.resource<CourseCohortDetail>(() => {
      const id = courseId()?.trim();
      return id && this.permissions.can('readCohortById')
        ? { url: courseCohortEndpoint(id), context: new HttpContext().set(SKIP_ERROR_TOAST, true) }
        : undefined;
    });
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

  /**
   * Sends a manual pedagogical notice to one student. The idempotency key makes the call safe to
   * retry: the backend returns the stored notice instead of a duplicate.
   *
   * @param courseId course the student belongs to
   * @param studentId student who receives the notice
   * @param reason reason typed by the teacher
   * @param idempotencyKey client key (one per attempt, reused on retry)
   */
  sendManualNotice(
    courseId: string,
    studentId: string,
    reason: string,
    idempotencyKey: string,
  ): Observable<ManualNoticeResult> {
    return this.httpService.post<ManualNoticeResult>(
      NOTICES_ENDPOINT,
      { course_id: courseId, student_id: studentId, reason },
      { headers: { 'Idempotency-Key': idempotencyKey } },
    );
  }
}
