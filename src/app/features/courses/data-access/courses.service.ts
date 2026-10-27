import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, Observable, of, switchMap, throwError } from 'rxjs';

import { HttpGenericService, errorStatus } from '../../../core/http';
import { mapBlobProblem } from '../../../core/http/blob-problem';
import { I18nPort } from '../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from './course-base.models';
import { CohortGitConfigResponse, CohortGitInstallationStartResponse } from './cohort-git.models';
import {
  CohortParticipant,
  CohortParticipantPageResponse,
  isParticipantInactive,
} from './cohort-participant.models';
import {
  CohortTeachingStaff,
  cohortTeachingTeam,
  participantToTutorEntry,
} from './cohort-tutors.util';
import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { UpdateCohortConfigurationRequest } from './cohort-settings.models';
import {
  CohortParametersConfiguration,
  CohortParametersPatchRequest,
} from './cohort-parameters.models';
import {
  CloneCourseCohortRequest,
  CohortStatus,
  CourseCohortPageResponse,
  CourseCohortResponse,
  CreateCourseCohortRequest,
  MembershipRole,
  MyCohortSummary,
  SetInvitationCodeRequest,
} from './course-cohort.models';
import { EnrollmentPageResponse, EnrollmentResponse, EnrollmentStatus } from './enrollment.models';
import {
  CourseCohortProfessorItem,
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from './professor-assignment.models';
import {
  COHORT_ROSTER_ENDPOINT,
  COHORT_ROSTER_EXPORT_ENDPOINT,
  CohortRosterPageResponse,
} from './roster.models';
import {
  InvitationRosterPageResponse,
  InvitationStatus,
  InvitationSummary,
  ResendInvitationsResponse,
  SendInvitationsResponse,
} from './cohort-invitations.models';

/**
 * Options for a request whose failure the screen shows next to the form: the auth interceptor
 * skips its generic toast. A new context per request, because the interceptor writes to it.
 */
function inlineErrorOptions(): { context: HttpContext } {
  return { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };
}

/**
 * Example data-access service for the Courses feature.
 *
 * This is intentionally a minimal scaffolding example. Replace the
 * placeholder endpoint and add real typed models once the actual API
 * contract for this feature is defined.
 */
@Injectable({ providedIn: 'root' })
export class CoursesService {
  private readonly httpService = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort, { optional: true });

  /** Retrieves the active Institution used to create Course Bases. */
  getInstitutionByName(
    name: string,
    options: { quiet?: boolean } = {},
  ): Observable<InstitutionResponse> {
    return this.httpService.get<InstitutionResponse>('/course/institution', {
      params: { name },
      ...(options.quiet ? inlineErrorOptions() : {}),
    });
  }

  /** Retrieves the list of active Course Bases for a given institution. */
  getCourseBasesByInstitution(
    institutionId: string,
    options: { quiet?: boolean } = {},
  ): Observable<CourseBaseResponse[]> {
    return this.httpService.get<CourseBaseResponse[]>(
      `/course/course-base/institution/${institutionId}`,
      options.quiet ? inlineErrorOptions() : undefined,
    );
  }

  /** Creates a Course Base in the courses microservice. */
  createCourseBase(payload: CreateCourseBaseRequest): Observable<CourseBaseResponse> {
    return this.httpService.post<CourseBaseResponse, CreateCourseBaseRequest>(
      '/course/course-base',
      payload,
      inlineErrorOptions(),
    );
  }

  /** Creates a Course Cohort in the courses microservice. */
  createCourseCohort(payload: CreateCourseCohortRequest): Observable<CourseCohortResponse> {
    const cleanPayload: CreateCourseCohortRequest = {
      courseBaseId: payload.courseBaseId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      ...(payload.professorId ? { professorId: payload.professorId } : {}),
      ...(payload.professorIds && payload.professorIds.length > 0
        ? { professorIds: payload.professorIds }
        : {}),
      ...(payload.organization ? { organization: payload.organization } : {}),
      ...(payload.settings ? { settings: payload.settings } : {}),
      ...(payload.aiEnabled !== undefined ? { aiEnabled: payload.aiEnabled } : {}),
    };
    return this.httpService.post<CourseCohortResponse, CreateCourseCohortRequest>(
      '/course/course-cohorts',
      cleanPayload,
      inlineErrorOptions(),
    );
  }

  /** Clones an existing Course Cohort in the courses microservice. */
  cloneCourseCohort(
    originCohortId: string,
    payload: CloneCourseCohortRequest,
  ): Observable<CourseCohortResponse> {
    return this.httpService.post<CourseCohortResponse, CloneCourseCohortRequest>(
      `/course/course-cohorts/${originCohortId}/clone`,
      payload,
      inlineErrorOptions(),
    );
  }

  /**
   * Regenerates the invitation code for an active or draft Course Cohort. Quiet: the
   * participants page shows the failure next to the code.
   */
  regenerateInvitationCode(cohortId: string): Observable<CourseCohortResponse> {
    return this.httpService.post<CourseCohortResponse, Record<string, never>>(
      `/course/course-cohorts/${cohortId}/invitation-code`,
      {},
      inlineErrorOptions(),
    );
  }

  /**
   * Replaces the invitation code with a custom one chosen by the professor or manager. Quiet:
   * the code modal shows the failure (a taken code, 409, included).
   */
  setInvitationCode(cohortId: string, invitationCode: string): Observable<CourseCohortResponse> {
    return this.httpService.put<CourseCohortResponse, SetInvitationCodeRequest>(
      `/course/course-cohorts/${cohortId}/invitation-code`,
      { invitationCode },
      inlineErrorOptions(),
    );
  }

  /**
   * Activates a draft Course Cohort after backend readiness validations succeed.
   * When `aiEnabled` is omitted the cohort keeps its current AI setting. The settings
   * page explains every failure inline (and re-reads the cohort when the Gateway timed
   * out, since the activation may have finished anyway), so no global toast.
   */
  activateCourseCohort(cohortId: string, aiEnabled?: boolean): Observable<CourseCohortResponse> {
    return this.httpService.patch<CourseCohortResponse>(
      `/course/course-cohorts/${cohortId}/activate`,
      aiEnabled === undefined ? {} : { aiEnabled },
      inlineErrorOptions(),
    );
  }

  /**
   * Archives an active Course Cohort. Rejected with 409 (reason in `code`) while
   * something academic is pending, including attempts still waiting for a grade
   * in the evaluator, or 502/503 when Motor de Desafíos or the evaluator cannot
   * confirm. The settings page explains every failure inline, so no global toast.
   */
  archiveCourseCohort(cohortId: string): Observable<CourseCohortResponse> {
    return this.httpService.post<CourseCohortResponse, Record<string, never>>(
      `/course/course-cohorts/${cohortId}/archive`,
      {},
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** Logically deactivates a Course Cohort. */
  deactivateCourseCohort(cohortId: string): Observable<void> {
    return this.httpService.patch<void>(
      `/course/course-cohorts/${cohortId}/deactivate`,
      {},
      inlineErrorOptions(),
    );
  }

  /** Retrieves the safe Git configuration of a Course Cohort. */
  getCohortGitConfig(cohortId: string): Observable<CohortGitConfigResponse> {
    return this.httpService.get<CohortGitConfigResponse>(`/course/course-cohorts/${cohortId}/git`);
  }

  /**
   * Declarative query resource with the safe Git configuration of a cohort.
   * A 409 means "not linked yet" and is a valid initial state, so the request
   * skips the generic error toast and lets the screen explain it inline.
   */
  getCohortGitConfigResource(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CohortGitConfigResponse | undefined> {
    return this.httpService.resource<CohortGitConfigResponse>(() => {
      const id = cohortId();
      if (!id) {
        return undefined;
      }
      return {
        url: `/course/course-cohorts/${encodeURIComponent(id)}/git`,
        ...inlineErrorOptions(),
      };
    });
  }

  /**
   * Starts the GitHub App installation flow for a cohort. The caller navigates
   * to the returned `redirectUrl` in the same tab; GitHub returns to the
   * backend callback, which redirects back to the cohort settings screen.
   */
  startCohortGithubInstallation(cohortId: string): Observable<CohortGitInstallationStartResponse> {
    return this.httpService.post<CohortGitInstallationStartResponse, Record<string, never>>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/git/installations/github/start`,
      {},
      inlineErrorOptions(),
    );
  }

  /**
   * Retrieves available professors for cohort assignment.
   * Queries GET /api/users on the User/Identity microservice via the API gateway.
   * The staff directory (`users.directory.read`) is enough; account administration is not needed.
   * Every caller shows the failure next to its form, so the global toast is skipped.
   */
  getProfessors(
    options: { quiet?: boolean } = {},
  ): Observable<{ id: string; name: string; email?: string; role?: string }[]> {
    return this.httpService
      .get<
        {
          id: string;
          firstNames?: string;
          lastNames?: string;
          name?: string;
          email?: string;
          role?: string;
          accountStatus?: string;
        }[]
      >('/users', options.quiet !== false ? inlineErrorOptions() : undefined)
      .pipe(
        map(users =>
          users
            .filter(u => u.accountStatus !== 'DEACTIVATED')
            .map(u => {
              const fullName = `${u.firstNames ?? ''} ${u.lastNames ?? ''}`.trim();
              const displayName =
                u.name ?? (fullName.length > 0 ? fullName : undefined) ?? u.email ?? 'Profesor';
              return {
                id: u.id,
                name: displayName,
                email: u.email,
                role: u.role,
              };
            }),
        ),
      );
  }

  /**
   * Professors the cohort form can offer. GET /api/users is the ADMIN/GESTOR directory, so a
   * professor is refused it by design (403) and can only assign themselves: that answer is an
   * empty list, not a failure. Any other error still reaches the caller, which must show it.
   */
  getAssignableProfessors(): Observable<
    { id: string; name: string; email?: string; role?: string }[]
  > {
    return this.getProfessors().pipe(
      catchError((error: unknown) =>
        errorStatus(error) === 403 ? of([]) : throwError(() => error),
      ),
    );
  }

  /**
   * Cohorts of the authenticated user, whatever their role: GET /course/course-cohorts/me
   * answers students too (their enrolled cohorts), not only professors and managers.
   * A student's cohorts come without `professorRole`, `settings` or `invitationCode`.
   * Returns the first page, up to `size` cohorts, optionally filtered by `status`.
   * `quiet` skips the global toast for a caller that shows the failure itself.
   */
  getMyCohorts(
    status?: CohortStatus,
    size = 100,
    options: { quiet?: boolean } = {},
  ): Observable<MyCohortSummary[]> {
    const params = new URLSearchParams({ page: '0', size: size.toString() });
    if (status) {
      params.set('status', status);
    }
    // `quiet` skips the global toast, for a screen that shows the failure itself.
    return this.httpService
      .get<CourseCohortPageResponse>(
        `/course/course-cohorts/me?${params.toString()}`,
        options.quiet ? inlineErrorOptions() : undefined,
      )
      .pipe(map(page => page.content ?? []));
  }

  /**
   * Declarative query resource to fetch the cohorts of the authenticated user
   * (any role, see {@link getMyCohorts}).
   * Dynamically tracks signal reads for status, page, and size. `quiet` skips the
   * global error toast, for screens that show the failure themselves.
   */
  getMyCohortsResource(
    statusSignal?: () => CohortStatus | 'ALL' | null | undefined,
    pageSignal?: () => number,
    sizeSignal?: () => number,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return this.httpService.resource<CourseCohortPageResponse>(() => {
      const status = statusSignal?.();
      const page = pageSignal?.() ?? 0;
      const size = sizeSignal?.() ?? 10;
      const params = new URLSearchParams();
      params.set('page', page.toString());
      params.set('size', size.toString());
      if (status && status !== 'ALL') {
        params.set('status', status);
      }
      const url = `/course/course-cohorts/me?${params.toString()}`;
      return options.quiet ? { url, ...inlineErrorOptions() } : url;
    });
  }

  /**
   * Declarative query resource to fetch the official roster of a cohort.
   * Dynamically tracks signal reads for cohort id, search term, page, and size.
   * The search term is matched against the institutional email, the
   * principal identifier of the student in the unified padron (BE-2),
   * sourced from the unified ENROLLMENT_REQUESTS entity. `quiet` skips the global toast, for a
   * screen that shows the failure itself.
   */
  getCohortRosterResource(
    cohortId: () => string | null | undefined,
    search: () => string,
    page: () => number,
    size: () => number,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<CohortRosterPageResponse | undefined> {
    return this.httpService.resource<CohortRosterPageResponse>(() => {
      const id = cohortId();
      if (!id) {
        return '';
      }
      const params = new URLSearchParams();
      params.set('page', page().toString());
      params.set('size', size().toString());
      const query = search().trim();
      if (query) {
        params.set('search', query);
      }
      const url = `${COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encodeURIComponent(id))}?${params.toString()}`;
      return options.quiet ? { url, ...inlineErrorOptions() } : url;
    });
  }

  /**
   * Downloads the full official roster as a CSV file.
   * The backend generates the CSV payload from a dedicated export endpoint,
   * so no client-side pagination or serialization is required.
   */
  exportCohortRosterCsv(cohortId: string): Observable<Blob> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador del curso.'));
    }
    return this.httpService.getBlob(
      COHORT_ROSTER_EXPORT_ENDPOINT.replace('{cohortId}', encodeURIComponent(cohortId)),
      inlineErrorOptions(),
    );
  }

  /**
   * Retrieves detailed information of a course cohort by its ID.
   * Includes fallback to /course-cohorts/me if the direct /course-cohorts/{id} endpoint
   * is not yet available in the backend environment, and recovers course base name
   * when the backend returns it empty, and completes the professors with the staff
   * assigned after the cohort was created. `quiet` skips the global error toast of every
   * request, for callers that show the failure themselves.
   */
  getCohortById(id: string, options: { quiet?: boolean } = {}): Observable<CourseCohortDetail> {
    const errorOptions = (): { context: HttpContext } | undefined =>
      options.quiet ? inlineErrorOptions() : undefined;
    const detail$ = this.httpService.get<CourseCohortDetail>(
      `/course/course-cohorts/${id}`,
      errorOptions(),
    );
    return detail$.pipe(
      switchMap(cohort => {
        const needsCourseBaseName = !cohort.courseBaseName && !cohort.settings?.['displayName'];

        // A missing name is not worth a message: it falls back to the cohort's own name.
        const nameObs$ = needsCourseBaseName
          ? this.httpService
              .get<CourseCohortPageResponse>(
                `/course/course-cohorts/me?size=100`,
                inlineErrorOptions(),
              )
              .pipe(
                map(page => page.content.find(c => c.id === id)?.courseBaseName ?? ''),
                catchError(() => of('')),
              )
          : of(cohort.courseBaseName);

        // The settings only hold the professors chosen when the cohort was created:
        // the participants endpoint also lists the ones assigned afterwards.
        return forkJoin({ name: nameObs$, staff: this.getCohortTeachingStaff(id) }).pipe(
          map(({ name, staff }) => {
            const profs = cohortTeachingTeam(cohort.settings, staff);
            const staffChanged = staff.active.length > 0 || staff.withdrawn.length > 0;
            if (!staffChanged && (cohort.courseBaseName || !name)) {
              return cohort;
            }
            const updatedSettings = cohort.settings ? { ...cohort.settings } : {};
            if (staffChanged) {
              updatedSettings['professors'] = profs;
            }
            return {
              ...cohort,
              courseBaseName: cohort.courseBaseName || name,
              ...(cohort.settings !== undefined || staffChanged
                ? { settings: updatedSettings }
                : {}),
            };
          }),
        );
      }),
      catchError(() => {
        // Fallback for tpi-course environments where GET /course-cohorts/{id} (US-07)
        // is not yet merged: look up within professor's cohorts (/me).
        return this.httpService
          .get<CourseCohortPageResponse>(`/course/course-cohorts/me?size=100`, errorOptions())
          .pipe(
            map(page => {
              const match = page.content.find(c => c.id === id);
              if (!match) {
                throw new Error('Curso no encontrado.');
              }
              return {
                id: match.id,
                courseBaseId: '',
                courseBaseName: match.courseBaseName,
                status: match.status,
                startDate: match.startDate,
                endDate: match.endDate,
                professorRole: match.professorRole,
                invitationCode: match.invitationCode,
                settings: match.settings,
                aiEnabled: match.aiEnabled,
                authoringEnabled: match.authoringEnabled,
                calibrationStatus: match.calibrationStatus,
                shortDescription: match.shortDescription ?? match.courseBaseShortDescription,
                longDescription: match.longDescription ?? match.courseBaseLongDescription,
                courseBaseShortDescription: match.courseBaseShortDescription,
                courseBaseLongDescription: match.courseBaseLongDescription,
              } satisfies CourseCohortDetail;
            }),
          );
      }),
    );
  }

  /**
   * Professors of a cohort (titular and read-only), split into active and withdrawn.
   * Students may read it, so it backs the teaching team shown in their views.
   * A failed request yields no staff, leaving the settings as the only source.
   */
  getCohortTeachingStaff(cohortId: string): Observable<CohortTeachingStaff> {
    const byRole = (role: string): Observable<CohortParticipant[]> =>
      this.httpService
        .get<CohortParticipantPageResponse>(
          `/course/course-cohorts/${cohortId}/participants?role=${role}&size=50`,
          { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
        )
        .pipe(
          map(page => page?.content ?? []),
          catchError(() => of([] as CohortParticipant[])),
        );
    return forkJoin([byRole('PROFESSOR'), byRole('PROFESSOR_READ_ONLY')]).pipe(
      map(([titular, readOnly]) => {
        const participants = [...titular, ...readOnly];
        return {
          active: participants
            .filter(p => !isParticipantInactive(p.status))
            .map(participantToTutorEntry),
          withdrawn: participants
            .filter(p => isParticipantInactive(p.status))
            .map(participantToTutorEntry),
        };
      }),
    );
  }

  /**
   * Declarative resource with the teaching staff of several cohorts, keyed by cohort id.
   * Re-fetches when the id list changes; an empty list makes no request.
   */
  getCohortsTeachingStaffResource(
    cohortIds: () => readonly string[],
  ): ResourceRef<ReadonlyMap<string, CohortTeachingStaff> | undefined> {
    return rxResource({
      params: () => {
        const ids = cohortIds();
        return ids.length > 0 ? { ids } : undefined;
      },
      stream: ({ params }) =>
        forkJoin(params.ids.map(id => this.getCohortTeachingStaff(id))).pipe(
          map(staff => new Map(params.ids.map((id, index) => [id, staff[index]]))),
        ),
    });
  }

  /**
   * Resolves the authenticated user's role and membership permissions for a cohort.
   * Includes fallback deriving permissions from the cohort data when running against
   * tpi-course which does not expose a dedicated /membership endpoint.
   */
  getMembership(id: string): Observable<CohortMembershipResponse> {
    return this.httpService
      .get<CohortMembershipResponse>(`/course/course-cohorts/${id}/membership`)
      .pipe(
        catchError(() => {
          return this.getCohortById(id).pipe(
            map(cohort => {
              const role = cohort.professorRole ?? MembershipRole.Professor;
              const isReadOnly = role === MembershipRole.ReadOnlyProfessor;
              const isManager = role === MembershipRole.Manager;
              return {
                courseCohortId: id,
                role: isManager
                  ? MembershipRole.Manager
                  : isReadOnly
                    ? MembershipRole.ReadOnlyProfessor
                    : MembershipRole.Professor,
                canRead: true,
                canWrite: !isReadOnly,
              } satisfies CohortMembershipResponse;
            }),
          );
        }),
      );
  }

  /**
   * Declarative query resource listing the professors already assigned to a
   * course cohort. The cohort id signal drives automatic re-fetches on navigation.
   * The assignment drawer shows its failure, so the global toast is skipped.
   * @param courseCohortId Signal returning the cohort identifier (or undefined).
   */
  listCourseCohortProfessors(
    courseCohortId: () => string | undefined,
  ): HttpResourceRef<CourseCohortProfessorPageResponse | undefined> {
    return this.httpService.resource<CourseCohortProfessorPageResponse>(() => {
      const id = courseCohortId?.();
      if (!id) {
        return undefined;
      }
      return {
        url: `/course/course-cohorts/${id}/professors?page=0&size=20&sort=professorId,asc`,
        ...inlineErrorOptions(),
      };
    });
  }

  /**
   * Assigns a user as professor (write or read-only) to a course cohort.
   * @param courseCohortId Identifier of the course cohort to assign the professor to.
   * @param payload Contains the user id and the professor role to grant.
   */
  inviteProfessor(
    courseCohortId: string,
    payload: InviteProfessorRequest,
  ): Observable<CourseCohortProfessorItem> {
    // The assignment drawer shows which assignments failed and why.
    return this.httpService.post<CourseCohortProfessorItem, InviteProfessorRequest>(
      `/course/course-cohorts/${courseCohortId}/professors`,
      payload,
      inlineErrorOptions(),
    );
  }

  /**
   * Declarative query resource to fetch the enrollments of a cohort, optionally
   * filtered by status. Used by the "Solicitudes Pendientes" page with a fixed
   * PENDING filter, but reusable for any status. `quiet` skips the global error toast, for
   * screens that show the failure themselves.
   */
  getCohortEnrollmentsResource(
    cohortIdSignal: () => string | undefined,
    statusSignal?: () => EnrollmentStatus | undefined,
    pageSignal?: () => number,
    sizeSignal?: () => number,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<EnrollmentPageResponse | undefined> {
    return this.httpService.resource<EnrollmentPageResponse>(() => {
      const cohortId = cohortIdSignal();
      if (!cohortId) {
        return undefined;
      }
      const status = statusSignal?.();
      const page = pageSignal?.() ?? 0;
      const size = sizeSignal?.() ?? 20;
      const params = new URLSearchParams();
      params.set('page', page.toString());
      params.set('size', size.toString());
      if (status) {
        params.set('status', status);
      }
      const url = `/course/course-cohorts/${cohortId}/enrollments?${params.toString()}`;
      return options.quiet ? { url, ...inlineErrorOptions() } : url;
    });
  }

  /** Approves a pending enrollment by professor exception, with a mandatory reason. */
  approveEnrollmentException(enrollmentId: string, reason: string): Observable<EnrollmentResponse> {
    return this.httpService.post<EnrollmentResponse, { reason: string }>(
      `/course/enrollments/${enrollmentId}/approve-exception`,
      { reason },
      inlineErrorOptions(),
    );
  }

  /** Rejects a pending enrollment request, with a mandatory reason. */
  rejectEnrollment(enrollmentId: string, reason: string): Observable<EnrollmentResponse> {
    return this.httpService.post<EnrollmentResponse, { reason: string }>(
      `/course/enrollments/${enrollmentId}/reject`,
      { reason },
      inlineErrorOptions(),
    );
  }

  /** Withdraws an active, validated enrollment, with a mandatory reason (audited). */
  withdrawEnrollment(enrollmentId: string, reason: string): Observable<EnrollmentResponse> {
    return this.httpService.post<EnrollmentResponse, { reason: string }>(
      `/course/enrollments/${enrollmentId}/withdraw`,
      { reason },
      inlineErrorOptions(),
    );
  }

  /** Reactivates a previously withdrawn enrollment or pending roster participant. */
  reactivateEnrollment(enrollmentId: string): Observable<EnrollmentResponse> {
    return this.httpService.post<EnrollmentResponse, Record<string, never>>(
      `/course/enrollments/${enrollmentId}/reactivate`,
      {},
    );
  }

  /**
   * Updates the configurable data of a course cohort (display name, description,
   * color and dates). Only the fields present in the payload change.
   * @param courseCohortId Identifier of the course cohort to update.
   * @param payload Fields to update; an empty text clears that setting.
   */
  updateCohortConfiguration(
    courseCohortId: string,
    payload: UpdateCohortConfigurationRequest,
  ): Observable<CourseCohortDetail> {
    return this.httpService.patch<CourseCohortDetail, UpdateCohortConfigurationRequest>(
      `/course/course-cohorts/${courseCohortId}`,
      payload,
      inlineErrorOptions(),
    );
  }

  /** Reads the effective Courses parameters for one cohort, including its revision. */
  getCohortParametersResource(
    cohortId: () => string | null | undefined,
  ): HttpResourceRef<CohortParametersConfiguration | undefined> {
    // The parameters page shows the load, save and restore errors in its editor.
    return this.httpService.resource<CohortParametersConfiguration>(() => {
      const id = cohortId();
      return id
        ? {
            url: `/course/course-cohorts/${encodeURIComponent(id)}/configuration`,
            ...inlineErrorOptions(),
          }
        : undefined;
    });
  }

  /** Creates or updates only the cohort parameter overrides supplied by the editor. */
  patchCohortParameters(
    cohortId: string,
    revision: number,
    payload: CohortParametersPatchRequest,
  ): Observable<CohortParametersConfiguration> {
    return this.httpService.patch<CohortParametersConfiguration, CohortParametersPatchRequest>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/configuration`,
      payload,
      {
        headers: { 'Content-Type': 'application/json', 'If-Match': `"${revision}"` },
        ...inlineErrorOptions(),
      },
    );
  }

  /** Removes a cohort override so Courses resolves the current global default again. */
  restoreCohortParameter(
    cohortId: string,
    key: string,
    revision: number,
  ): Observable<CohortParametersConfiguration> {
    return this.httpService.delete<CohortParametersConfiguration>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/configuration/${encodeURIComponent(key)}`,
      { headers: { 'If-Match': `"${revision}"` }, ...inlineErrorOptions() },
    );
  }

  /**
   * Declarative query resource for the roster annotated with the invitation
   * state, optionally filtered by `invitationStatus` (the students endpoint).
   *
   * The filter keeps its camelCase name on purpose: query parameters are not
   * converted by `caseConverterInterceptor`, and Courses keeps them camelCase
   * (its snake_case migration renamed HTTP bodies only).
   */
  getCohortInvitationRosterResource(
    cohortId: () => string | null | undefined,
    search: () => string,
    page: () => number,
    size: () => number,
    status: () => InvitationStatus | 'ALL' | null | undefined,
  ): HttpResourceRef<InvitationRosterPageResponse | undefined> {
    return this.httpService.resource<InvitationRosterPageResponse>(() => {
      const id = cohortId();
      if (!id) {
        return '';
      }
      const params = new URLSearchParams();
      params.set('page', page().toString());
      params.set('size', size().toString());
      const query = search().trim();
      if (query) {
        params.set('search', query);
      }
      const invitationStatus = status();
      if (invitationStatus && invitationStatus !== 'ALL') {
        params.set('invitationStatus', invitationStatus);
      }
      // The invitations panel shows its own callout when the roster fails.
      return {
        url: `${COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encodeURIComponent(id))}?${params.toString()}`,
        ...inlineErrorOptions(),
      };
    });
  }

  /** Counters of every invitation status for one cohort. */
  getInvitationSummaryResource(
    cohortId: () => string | null | undefined,
  ): HttpResourceRef<InvitationSummary | undefined> {
    // The invitations panel shows its own notice when the summary fails.
    return this.httpService.resource<InvitationSummary>(() => {
      const id = cohortId();
      return id
        ? {
            url: `/course/course-cohorts/${encodeURIComponent(id)}/invitations/summary`,
            ...inlineErrorOptions(),
          }
        : undefined;
    });
  }

  /** Asks Courses to invite every entry nobody invited yet. The panel shows the outcome. */
  sendPendingInvitations(cohortId: string): Observable<SendInvitationsResponse> {
    return this.httpService.post<SendInvitationsResponse, Record<string, never>>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/invitations/send`,
      {},
      inlineErrorOptions(),
    );
  }

  /** Invites the given entries again, rotating their links. The panel shows the outcome. */
  resendInvitations(
    cohortId: string,
    rosterEntryIds: string[],
  ): Observable<ResendInvitationsResponse> {
    return this.httpService.post<ResendInvitationsResponse, { rosterEntryIds: string[] }>(
      `/course/course-cohorts/${encodeURIComponent(cohortId)}/invitations/resend`,
      { rosterEntryIds },
      inlineErrorOptions(),
    );
  }

  /**
   * Downloads the "did not reach the student" report as a CSV. Until
   * Notificaciones reports real bounces, FAILED and BOUNCED mean "not
   * delivered".
   */
  exportInvitationReportCsv(
    cohortId: string,
    statuses: readonly InvitationStatus[] = ['FAILED', 'BOUNCED'],
  ): Observable<Blob> {
    if (!cohortId) {
      return throwError(() => new Error('Falta el identificador del curso.'));
    }
    const params = new URLSearchParams();
    if (statuses.length > 0) {
      params.set('status', statuses.join(','));
    }
    const query = params.toString();
    // The invitations panel shows a failed export in its action callout.
    return mapBlobProblem(
      this.httpService.getBlob(
        `/course/course-cohorts/${encodeURIComponent(cohortId)}/invitations/report/csv${query ? `?${query}` : ''}`,
        inlineErrorOptions(),
      ),
      this.i18n,
    );
  }
}
