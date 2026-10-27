import {
  HttpContext,
  HttpErrorResponse,
  HttpResourceRef,
  HttpResourceRequest,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { CohortTeachingStaff } from './cohort-tutors.util';
import { CourseCohortPageResponse } from './course-cohort.models';
import { CourseCohortProfessorItem } from './professor-assignment.models';
import { CoursesService } from './courses.service';

class HttpGenericServiceStub {
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
  resourceEndpoint = '';
  resourceContext: HttpContext | undefined;

  getResponses = new Map<string, Observable<unknown>>();

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    const res = urlOrRequestFn();
    this.resourceEndpoint = typeof res === 'string' ? res : (res?.url ?? '');
    this.resourceContext = typeof res === 'object' && res !== null ? res.context : undefined;
    return {} as HttpResourceRef<T | undefined>;
  }

  readonly getOptionsByEndpoint = new Map<string, RequestOptions | undefined>();

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    this.getOptionsByEndpoint.set(endpoint, options);

    if (this.getResponses.has(endpoint)) {
      return this.getResponses.get(endpoint) as Observable<T>;
    }
    if (endpoint.includes('/users')) {
      return of([
        {
          id: '2db91e4f-a408-4b4f-85ec-a68804984cad',
          firstNames: 'Carlos',
          lastNames: 'Casamayor',
          email: 'carlos@frc.utn.edu.ar',
          role: 'PROFESSOR',
          accountStatus: 'ACTIVE',
        },
        {
          id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
          firstNames: 'Joaquín',
          lastNames: 'Almada',
          email: 'joaquin@frc.utn.edu.ar',
          role: 'PROFESSOR',
          accountStatus: 'ACTIVE',
        },
      ] as T);
    }
    return of({ id: 'institution-1', name: 'Universidad Tecnológica Nacional' } as T);
  }

  getBlobResponse: Observable<Blob> = of(new Blob([]));

  getBlob(endpoint: string, options?: RequestOptions): Observable<Blob> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return this.getBlobResponse;
  }

  post<T, B = unknown>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return of({ id: 'course-1', name: 'Programación IV' } as T);
  }

  patchEndpoint = '';
  patchBody: unknown;
  patchOptions: RequestOptions | undefined;

  deleteOptions: RequestOptions | undefined;

  delete<T>(_endpoint: string, options?: RequestOptions): Observable<T> {
    this.deleteOptions = options;
    return of({} as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    this.patchOptions = options;
    return of({ id: 'cohort-1', settings: { displayName: 'Comisión 1' } } as T);
  }

  putEndpoint = '';
  putBody: unknown;

  putOptions: RequestOptions | undefined;

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.putEndpoint = endpoint;
    this.putBody = body;
    this.putOptions = options;
    return of({ id: 'cohort-1', invitationCode: 'MI-CODIGO' } as T);
  }
}

describe('CoursesService', () => {
  let service: CoursesService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), { provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(CoursesService);
  });

  it('queries an institution by name', () => {
    service.getInstitutionByName('Universidad Tecnológica Nacional').subscribe();

    expect(httpService.getEndpoint).toBe('/course/institution');
    expect(httpService.getOptions).toEqual({
      params: { name: 'Universidad Tecnológica Nacional' },
    });
  });

  it('sends the Course Base payload as an object for the interceptor to convert', () => {
    service
      .createCourseBase({
        institutionId: 'inst-1',
        name: 'Programación IV',
        shortDescription: 'Materia avanzada',
        longDescription: 'Materia avanzada de desarrollo',
      })
      .subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-base');
    expect(httpService.postBody).toEqual({
      institutionId: 'inst-1',
      name: 'Programación IV',
      shortDescription: 'Materia avanzada',
      longDescription: 'Materia avanzada de desarrollo',
    });
    // The drawer shows the failure next to the form, so the interceptor must not toast it too.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('queries active course bases by institution', () => {
    service.getCourseBasesByInstitution('inst-1').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-base/institution/inst-1');
  });

  it('sends the Course Cohort payload as an object for the interceptor to convert', () => {
    service
      .createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2026-04-01',
        endDate: '2026-07-31',
        professorId: 'prof-1',
      })
      .subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts');
    expect(httpService.postBody).toEqual({
      courseBaseId: 'course-1',
      startDate: '2026-04-01',
      endDate: '2026-07-31',
      professorId: 'prof-1',
    });
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends the AI choice when creating a Course Cohort', () => {
    service
      .createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2026-04-01',
        endDate: '2026-07-31',
        aiEnabled: false,
      })
      .subscribe();

    expect(httpService.postBody).toEqual({
      courseBaseId: 'course-1',
      startDate: '2026-04-01',
      endDate: '2026-07-31',
      aiEnabled: false,
    });
  });

  it('posts to regenerate invitation code endpoint', () => {
    service.regenerateInvitationCode('cohort-uuid-123').subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/invitation-code');
    // The participants page shows the failure next to the code.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('puts the custom invitation code to the invitation code endpoint', () => {
    let invitationCode: string | null | undefined;
    service
      .setInvitationCode('cohort-uuid-123', 'MI-CODIGO')
      .subscribe(cohort => (invitationCode = cohort.invitationCode));

    expect(httpService.putEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/invitation-code');
    // camelCase here: caseConverterInterceptor sends it as { invitation_code }.
    expect(httpService.putBody).toEqual({ invitationCode: 'MI-CODIGO' });
    expect(invitationCode).toBe('MI-CODIGO');
    // The code modal shows the failure, a taken code included.
    expect(httpService.putOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends patch request to activateCourseCohort endpoint', () => {
    service.activateCourseCohort('cohort-uuid-123').subscribe();

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/activate');
    expect(httpService.patchBody).toEqual({});
    // The settings page shows the refusal itself, so no global toast.
    expect(httpService.patchOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends the AI choice when activating a cohort', () => {
    service.activateCourseCohort('cohort-uuid-123', false).subscribe();

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/activate');
    expect(httpService.patchBody).toEqual({ aiEnabled: false });
  });

  it('posts to the archive endpoint of the cohort', () => {
    service.archiveCourseCohort('cohort-uuid-123').subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/archive');
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends patch request to deactivateCourseCohort endpoint', () => {
    service.deactivateCourseCohort('cohort-uuid-123').subscribe();

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/deactivate');
    // Both screens that remove a course show the failure themselves, so no global toast.
    expect(httpService.patchOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('queries available professors', () => {
    let professors: { id: string; name: string }[] | undefined;
    service.getProfessors().subscribe(list => (professors = list));

    expect(professors).toBeDefined();
    expect(professors?.length).toBeGreaterThanOrEqual(2);
    // Every caller shows the failure next to its form.
    expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('gives an empty professor list to a role the users directory refuses by design', () => {
    httpService.getResponses.set(
      '/users',
      throwError(() => new HttpErrorResponse({ status: 403 })),
    );
    let professors: { id: string; name: string }[] | undefined;

    service.getAssignableProfessors().subscribe(list => (professors = list));

    expect(professors).toEqual([]);
  });

  it('lets any other professor list failure reach the caller', () => {
    const failure = new HttpErrorResponse({ status: 500 });
    httpService.getResponses.set(
      '/users',
      throwError(() => failure),
    );
    let error: unknown;

    service.getAssignableProfessors().subscribe({ error: (e: unknown) => (error = e) });

    expect(error).toBe(failure);
  });

  it('can suppress global error toasts for lookup failures handled by the screen', () => {
    service.getInstitutionByName('UTN', { quiet: true }).subscribe();
    expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);

    service.getCourseBasesByInstitution('inst-1', { quiet: true }).subscribe();
    expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);

    service.getProfessors({ quiet: true }).subscribe();
    expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends the professor invitation payload as an object for the interceptor to convert', () => {
    let response: CourseCohortProfessorItem | undefined;
    service
      .inviteProfessor('cohort-1', {
        professorId: 'prof-001',
        rol: 'PROFESSOR_READ_ONLY',
      })
      .subscribe(value => (response = value));

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-1/professors');
    expect(httpService.postBody).toEqual({ professorId: 'prof-001', rol: 'PROFESSOR_READ_ONLY' });
    // The assignment drawer shows which assignments failed and why.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(response?.id).toBe('course-1');
  });

  it('builds the reactive roster query resource with pagination and sort params', () => {
    service.listCourseCohortProfessors(() => 'cohort-1');

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-1/professors?page=0&size=20&sort=professorId,asc',
    );
    // The assignment drawer shows the failure itself.
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('skips the roster request when the cohort id is not available yet', () => {
    service.listCourseCohortProfessors(() => undefined);

    expect(httpService.resourceEndpoint).toBe('');
  });

  it('builds the reactive query resource with correct parameters via getMyCohortsResource', () => {
    service.getMyCohortsResource(
      () => 'DRAFT',
      () => 2,
      () => 15,
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/me?page=2&size=15&status=DRAFT',
    );
  });

  it('omits status filter in getMyCohortsResource when status is ALL', () => {
    service.getMyCohortsResource(
      () => 'ALL',
      () => 0,
      () => 10,
    );

    expect(httpService.resourceEndpoint).toBe('/course/course-cohorts/me?page=0&size=10');
    expect(httpService.resourceContext).toBeUndefined();
  });

  it('skips the global toast for a screen that shows the cohorts error itself', () => {
    service.getMyCohortsResource(
      () => 'ALL',
      () => 0,
      () => 10,
      { quiet: true },
    );

    expect(httpService.resourceEndpoint).toBe('/course/course-cohorts/me?page=0&size=10');
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('skips the global error toast in getMyCohortsResource only when asked to be quiet', () => {
    service.getMyCohortsResource(() => 'ALL');
    expect(httpService.resourceContext).toBeUndefined();

    service.getMyCohortsResource(
      () => 'ALL',
      () => 0,
      () => 10,
      { quiet: true },
    );
    expect(httpService.resourceEndpoint).toBe('/course/course-cohorts/me?page=0&size=10');
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('builds the roster resource with pagination and search parameters', () => {
    service.getCohortRosterResource(
      () => 'cohort-101',
      () => ' 11999 ',
      () => 2,
      () => 25,
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-101/students?page=2&size=25&search=11999',
    );
  });

  it('omits the search param when the query is blank and encodes the cohort id', () => {
    service.getCohortRosterResource(
      () => 'archivos/curso',
      () => '   ',
      () => 0,
      () => 10,
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/archivos%2Fcurso/students?page=0&size=10',
    );
  });

  it('returns no request when the cohort id is not available yet', () => {
    service.getCohortRosterResource(
      () => null,
      () => '',
      () => 0,
      () => 10,
    );

    expect(httpService.resourceEndpoint).toBe('');
  });

  it('downloads the full roster CSV as a Blob from the export endpoint', () => {
    const blob = new Blob(['legajo,nombre,apellido,email\r\n'], { type: 'text/csv' });
    httpService.getBlobResponse = of(blob);

    let result: Blob | undefined;
    service.exportCohortRosterCsv('cohort-101').subscribe(value => (result = value));

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-101/student-roster');
    // The roster page shows its own callout, so the interceptor skips the global toast.
    expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(result).toBe(blob);
  });

  it('rejects the export when the cohort id is missing without requesting', () => {
    service.exportCohortRosterCsv('').subscribe({
      error: (error: Error) => expect(error.message).toBe('Falta el identificador del curso.'),
    });

    expect(httpService.getEndpoint).toBe('');
  });

  it('queries cohort detail by ID directly when available', () => {
    const mockDetail: CourseCohortDetail = {
      id: 'cohort-99',
      courseBaseId: 'base-1',
      courseBaseName: 'Algoritmos',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-01',
      professorRole: 'PROFESSOR',
    };
    httpService.getResponses.set('/course/course-cohorts/cohort-99', of(mockDetail));

    let result: CourseCohortDetail | undefined;
    service.getCohortById('cohort-99').subscribe(c => (result = c));

    expect(result).toEqual(mockDetail);
    expect(
      httpService.getOptionsByEndpoint.get('/course/course-cohorts/cohort-99'),
    ).toBeUndefined();
  });

  it('lists my cohorts with the global toast unless the caller shows the error itself', () => {
    service.getMyCohorts('ACTIVE').subscribe();
    const loud = httpService.getOptionsByEndpoint.get(
      '/course/course-cohorts/me?page=0&size=100&status=ACTIVE',
    );
    expect(loud).toBeUndefined();

    service.getMyCohorts('ACTIVE', 100, { quiet: true }).subscribe();
    const quiet = httpService.getOptionsByEndpoint.get(
      '/course/course-cohorts/me?page=0&size=100&status=ACTIVE',
    );
    expect(quiet?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads the cohort without the global toast for a screen that shows the error itself', () => {
    httpService.getResponses.set(
      '/course/course-cohorts/cohort-99',
      of({ id: 'cohort-99', courseBaseName: 'Programación IV' } as CourseCohortDetail),
    );

    service.getCohortById('cohort-99', { quiet: true }).subscribe();

    const options = httpService.getOptionsByEndpoint.get('/course/course-cohorts/cohort-99');
    expect(options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('skips the global error toast of the cohort detail only when asked to be quiet', () => {
    const detailUrl = '/course/course-cohorts/cohort-99';
    httpService.getResponses.set(
      detailUrl,
      of({ id: 'cohort-99', courseBaseName: 'Algoritmos', settings: { displayName: 'K1' } }),
    );
    const get = vi.spyOn(httpService, 'get');
    const detailContext = (): HttpContext | undefined =>
      get.mock.calls.filter(([url]) => url === detailUrl).at(-1)?.[1]?.context;

    service.getCohortById('cohort-99').subscribe();
    expect(detailContext()?.get(SKIP_ERROR_TOAST)).toBeFalsy();

    service.getCohortById('cohort-99', { quiet: true }).subscribe();
    expect(detailContext()?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  describe('teaching staff', () => {
    const professorsUrl = (cohortId: string, role: string): string =>
      '/course/course-cohorts/' + cohortId + '/participants?role=' + role + '&size=50';
    const page = (content: unknown[]): Observable<unknown> =>
      of({ content, page: 0, size: 50, totalElements: content.length, totalPages: 1 });
    const professor = (userId: string, fullName: string, extra: object = {}): unknown => ({
      id: 'part-' + userId,
      userId,
      fullName,
      email: userId + '@frc.utn.edu.ar',
      role: 'PROFESSOR',
      status: 'ACTIVE',
      ...extra,
    });
    const savedCohort: CourseCohortDetail = {
      id: 'cohort-7',
      courseBaseId: 'base-1',
      courseBaseName: 'Algoritmos',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-01',
      settings: { professors: [{ id: 'prof-1', name: 'Prof. Original', role: 'Profesor' }] },
    };

    it('splits the titular and read-only professors into active and withdrawn', () => {
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR'),
        page([
          professor('prof-1', 'Prof. Original'),
          professor('prof-4', 'Prof. Baja', { status: 'WITHDRAWN' }),
        ]),
      );
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR_READ_ONLY'),
        page([professor('prof-2', 'Prof. Lectora', { role: 'PROFESSOR_READ_ONLY' })]),
      );

      let staff: CohortTeachingStaff | undefined;
      service.getCohortTeachingStaff('cohort-7').subscribe(result => (staff = result));

      expect(staff?.active.map(tutor => tutor.id)).toEqual(['prof-1', 'prof-2']);
      expect(staff?.withdrawn.map(tutor => tutor.id)).toEqual(['prof-4']);
      expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('lists the professors assigned after the creation next to the saved ones', () => {
      httpService.getResponses.set('/course/course-cohorts/cohort-7', of(savedCohort));
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR'),
        page([professor('prof-1', 'Prof. Original'), professor('prof-2', 'Prof. Nueva')]),
      );

      let result: CourseCohortDetail | undefined;
      service.getCohortById('cohort-7').subscribe(cohort => (result = cohort));

      const professors = result?.settings?.['professors'] as { id: string; name: string }[];
      expect(professors.map(tutor => tutor.name)).toEqual(['Prof. Original', 'Prof. Nueva']);
    });

    it('keeps the saved professors when the staff cannot be read', () => {
      httpService.getResponses.set('/course/course-cohorts/cohort-7', of(savedCohort));
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR'),
        throwError(() => new Error('403')),
      );
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR_READ_ONLY'),
        throwError(() => new Error('403')),
      );

      let result: CourseCohortDetail | undefined;
      service.getCohortById('cohort-7').subscribe(cohort => (result = cohort));

      expect(result).toEqual(savedCohort);
    });

    it('fills the professors from the staff when the settings have none', () => {
      httpService.getResponses.set(
        '/course/course-cohorts/cohort-7',
        of({ ...savedCohort, settings: undefined }),
      );
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR'),
        page([professor('prof-2', 'Prof. Nueva')]),
      );

      let result: CourseCohortDetail | undefined;
      service.getCohortById('cohort-7').subscribe(cohort => (result = cohort));

      expect(result?.settings?.['professors']).toEqual([
        { id: 'prof-2', name: 'Prof. Nueva', email: 'prof-2@frc.utn.edu.ar', role: 'PROFESSOR' },
      ]);
    });

    it('drops a saved professor who was withdrawn', () => {
      httpService.getResponses.set('/course/course-cohorts/cohort-7', of(savedCohort));
      httpService.getResponses.set(
        professorsUrl('cohort-7', 'PROFESSOR'),
        page([professor('prof-1', 'Prof. Original', { status: 'WITHDRAWN' })]),
      );

      let result: CourseCohortDetail | undefined;
      service.getCohortById('cohort-7').subscribe(cohort => (result = cohort));

      expect(result?.settings?.['professors']).toEqual([]);
    });
  });

  it('falls back to /course-cohorts/me when getCohortById returns 404', () => {
    httpService.getResponses.set(
      '/course/course-cohorts/cohort-fallback',
      throwError(() => new Error('404 Not Found')),
    );

    const mockPage: CourseCohortPageResponse = {
      content: [
        {
          id: 'cohort-fallback',
          courseBaseName: 'Sistemas Operativos',
          status: 'ACTIVE',
          startDate: '2026-08-01',
          endDate: '2026-11-30',
          professorRole: 'PROFESSOR',
          invitationCode: 'SO-2026',
          settings: { displayName: 'Comisión Noche' },
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    };
    httpService.getResponses.set('/course/course-cohorts/me?size=100', of(mockPage));

    let result: CourseCohortDetail | undefined;
    service.getCohortById('cohort-fallback').subscribe(c => (result = c));

    expect(result?.id).toBe('cohort-fallback');
    expect(result?.courseBaseName).toBe('Sistemas Operativos');
    expect(result?.professorRole).toBe('PROFESSOR');
    expect(result?.settings).toEqual({ displayName: 'Comisión Noche' });
    // The /me summary does not invent flags the backend did not send.
    expect(result?.aiEnabled).toBeUndefined();
    expect(result?.authoringEnabled).toBeUndefined();
  });

  it('keeps the cohort read and its /me fallback quiet when asked', () => {
    const contexts: (boolean | undefined)[] = [];
    const get = httpService.get.bind(httpService);
    httpService.get = <T>(endpoint: string, options?: RequestOptions): Observable<T> => {
      contexts.push(options?.context?.get(SKIP_ERROR_TOAST));
      return get<T>(endpoint, options);
    };
    httpService.getResponses.set(
      '/course/course-cohorts/cohort-quiet',
      throwError(() => new Error('404 Not Found')),
    );
    httpService.getResponses.set(
      '/course/course-cohorts/me?size=100',
      of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }),
    );

    service.getCohortById('cohort-quiet', { quiet: true }).subscribe({ error: () => undefined });

    expect(contexts).toEqual([true, true]);
  });

  it('keeps the real authorship and AI flags in the /me fallback', () => {
    httpService.getResponses.set(
      '/course/course-cohorts/cohort-fallback',
      throwError(() => new Error('404 Not Found')),
    );

    const mockPage: CourseCohortPageResponse = {
      content: [
        {
          id: 'cohort-fallback',
          courseBaseName: 'Sistemas Operativos',
          status: 'ACTIVE',
          startDate: '2026-08-01',
          endDate: '2026-11-30',
          professorRole: 'PROFESSOR',
          aiEnabled: false,
          authoringEnabled: true,
          calibrationStatus: 'PENDING',
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    };
    httpService.getResponses.set('/course/course-cohorts/me?size=100', of(mockPage));

    let result: CourseCohortDetail | undefined;
    service.getCohortById('cohort-fallback').subscribe(c => (result = c));

    expect(result?.aiEnabled).toBe(false);
    expect(result?.authoringEnabled).toBe(true);
    expect(result?.calibrationStatus).toBe('PENDING');
  });

  it('sends only the authoring preference when only that preference changes', () => {
    service.updateCohortConfiguration('cohort-1', { authoringEnabled: true }).subscribe();

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-1');
    expect(httpService.patchBody).toEqual({ authoringEnabled: true });
  });

  it('reads, saves and restores the course parameters without the global toast', () => {
    service.getCohortParametersResource(() => 'cohort-1');
    expect(httpService.resourceEndpoint).toBe('/course/course-cohorts/cohort-1/configuration');
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);

    service.patchCohortParameters('cohort-1', 3, { overrides: [] } as never).subscribe();
    expect(httpService.patchOptions?.headers).toEqual({
      'Content-Type': 'application/json',
      'If-Match': '"3"',
    });
    expect(httpService.patchOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);

    service.restoreCohortParameter('cohort-1', 'PAR-03', 3).subscribe();
    expect(httpService.deleteOptions?.headers).toEqual({ 'If-Match': '"3"' });
    expect(httpService.deleteOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('sends only the changed configuration fields as an object in a PATCH', () => {
    let result: CourseCohortDetail | undefined;
    service
      .updateCohortConfiguration('cohort-1', {
        endDate: '2026-08-15',
        settings: { displayName: 'Comisión 1', color: '', maxStudents: null },
      })
      .subscribe(c => (result = c));

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-1');
    expect(httpService.patchBody).toEqual({
      endDate: '2026-08-15',
      settings: { displayName: 'Comisión 1', color: '', maxStudents: null },
    });
    expect(httpService.patchOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(result?.settings).toEqual({ displayName: 'Comisión 1' });
  });

  it('queries membership directly by cohort ID when available', () => {
    const mockMembership: CohortMembershipResponse = {
      courseCohortId: 'cohort-99',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    };
    httpService.getResponses.set('/course/course-cohorts/cohort-99/membership', of(mockMembership));

    let result: CohortMembershipResponse | undefined;
    service.getMembership('cohort-99').subscribe(m => (result = m));

    expect(result).toEqual(mockMembership);
  });

  it('falls back to deriving membership from cohort data when /membership is not exposed', () => {
    httpService.getResponses.set(
      '/course/course-cohorts/cohort-derivation/membership',
      throwError(() => new Error('404 Not Found')),
    );

    const mockDetail: CourseCohortDetail = {
      id: 'cohort-derivation',
      courseBaseId: 'base-2',
      courseBaseName: 'Bases de Datos',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-01',
      professorRole: 'PROFESSOR_READ_ONLY',
    };
    httpService.getResponses.set('/course/course-cohorts/cohort-derivation', of(mockDetail));

    let result: CohortMembershipResponse | undefined;
    service.getMembership('cohort-derivation').subscribe(m => (result = m));

    expect(result?.courseCohortId).toBe('cohort-derivation');
    expect(result?.role).toBe('PROFESSOR_READ_ONLY');
    expect(result?.canRead).toBe(true);
    expect(result?.canWrite).toBe(false);
  });

  it('builds the enrollments query resource with the PENDING status filter', () => {
    service.getCohortEnrollmentsResource(
      () => 'cohort-1',
      () => 'PENDING',
      () => 0,
      () => 20,
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-1/enrollments?page=0&size=20&status=PENDING',
    );
  });

  it('skips the global error toast of the enrollments resource only when asked to be quiet', () => {
    service.getCohortEnrollmentsResource(
      () => 'cohort-1',
      () => 'PENDING',
    );
    expect(httpService.resourceContext).toBeUndefined();

    service.getCohortEnrollmentsResource(
      () => 'cohort-1',
      () => 'PENDING',
      () => 0,
      () => 1,
      { quiet: true },
    );
    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-1/enrollments?page=0&size=1&status=PENDING',
    );
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('skips the enrollments request when the cohort id is not available yet', () => {
    service.getCohortEnrollmentsResource(
      () => undefined,
      () => 'PENDING',
    );

    expect(httpService.resourceEndpoint).toBe('');
  });

  it('posts the mandatory reason when approving an enrollment by exception', () => {
    service.approveEnrollmentException('enroll-1', 'Documentación válida').subscribe();

    expect(httpService.postEndpoint).toBe('/course/enrollments/enroll-1/approve-exception');
    expect(httpService.postBody).toEqual({ reason: 'Documentación válida' });
    // The modal shows the failure next to the reason, so the interceptor must not toast it too.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('posts the mandatory reason when rejecting an enrollment', () => {
    service.rejectEnrollment('enroll-2', 'Fuera de padrón').subscribe();

    expect(httpService.postEndpoint).toBe('/course/enrollments/enroll-2/reject');
    expect(httpService.postBody).toEqual({ reason: 'Fuera de padrón' });
    // The modal shows the failure next to the reason, so the interceptor must not toast it too.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('builds the invitation roster resource with search and status filter', () => {
    service.getCohortInvitationRosterResource(
      () => 'cohort-101',
      () => ' ana ',
      () => 1,
      () => 20,
      () => 'FAILED',
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-101/students?page=1&size=20&search=ana&invitationStatus=FAILED',
    );
    // The invitations panel shows its own callout when the roster fails.
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('omits the invitation status when the filter is ALL or empty', () => {
    service.getCohortInvitationRosterResource(
      () => 'cohort-101',
      () => '',
      () => 0,
      () => 20,
      () => 'ALL',
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-101/students?page=0&size=20',
    );
  });

  it('skips the invitation roster request without a cohort id', () => {
    service.getCohortInvitationRosterResource(
      () => null,
      () => '',
      () => 0,
      () => 20,
      () => 'ALL',
    );

    expect(httpService.resourceEndpoint).toBe('');
  });

  it('builds the invitation summary resource', () => {
    service.getInvitationSummaryResource(() => 'cohort-101');

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-101/invitations/summary',
    );
    // The invitations panel shows its own notice when the summary fails.
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('posts the resend invitation ids for the interceptor to convert', () => {
    service.resendInvitations('cohort-1', ['entry-1']).subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-1/invitations/resend');
    expect(httpService.postBody).toEqual({ rosterEntryIds: ['entry-1'] });
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('posts the bulk send of the entries nobody invited yet', () => {
    service.sendPendingInvitations('cohort-1').subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-1/invitations/send');
    expect(httpService.postBody).toEqual({});
    // The invitations panel shows the outcome of the send itself.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('downloads the not-delivered report with the default status filter', () => {
    service.exportInvitationReportCsv('cohort-1').subscribe();

    expect(httpService.getEndpoint).toBe(
      '/course/course-cohorts/cohort-1/invitations/report/csv?status=FAILED%2CBOUNCED',
    );
    // The invitations panel shows a failed export itself.
    expect(httpService.getOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('rejects the report export when the cohort id is missing', () => {
    service.exportInvitationReportCsv('').subscribe({
      error: (error: Error) => expect(error.message).toBe('Falta el identificador del curso.'),
    });

    expect(httpService.getEndpoint).toBe('');
  });

  it('posts the mandatory reason when withdrawing an enrollment', () => {
    service.withdrawEnrollment('enroll-3', 'Abandono de la cursada').subscribe();

    expect(httpService.postEndpoint).toBe('/course/enrollments/enroll-3/withdraw');
    expect(httpService.postBody).toEqual({ reason: 'Abandono de la cursada' });
    // The modal shows the failure next to the reason, so the interceptor must not toast it too.
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('posts to reactivate an enrollment or roster entry', () => {
    service.reactivateEnrollment('enroll-3').subscribe();

    expect(httpService.postEndpoint).toBe('/course/enrollments/enroll-3/reactivate');
    expect(httpService.postBody).toEqual({});
  });

  it('queries the safe Git configuration of a cohort', () => {
    service.getCohortGitConfig('cohort-git-1').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-git-1/git');
  });

  it('builds the reactive Git configuration resource with inline errors for the 409 state', () => {
    service.getCohortGitConfigResource(() => 'cohort-git-1');

    expect(httpService.resourceEndpoint).toBe('/course/course-cohorts/cohort-git-1/git');
    expect(httpService.resourceContext?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('skips the Git configuration request when the cohort id is not available yet', () => {
    service.getCohortGitConfigResource(() => undefined);

    expect(httpService.resourceEndpoint).toBe('');
  });

  it('posts the empty body that starts the GitHub installation flow with inline errors', () => {
    service.startCohortGithubInstallation('cohort-git-1').subscribe();

    expect(httpService.postEndpoint).toBe(
      '/course/course-cohorts/cohort-git-1/git/installations/github/start',
    );
    expect(httpService.postBody).toEqual({});
    expect(httpService.postOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
