import { HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { CourseBaseResponse, InstitutionResponse } from './course-base.models';
import { CohortMembershipResponse, CourseCohortDetail } from './cohort-detail.models';
import { CourseCohortPageResponse } from './course-cohort.models';
import { CourseCohortProfessorItem } from './professor-assignment.models';
import { CoursesService } from './courses.service';

class HttpGenericServiceStub {
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  postEndpoint = '';
  postBody: string | undefined;
  postOptions: RequestOptions | undefined;
  resourceEndpoint = '';

  getResponses = new Map<string, Observable<unknown>>();

  resource<T>(urlOrRequestFn: () => string | undefined): HttpResourceRef<T | undefined> {
    const res = urlOrRequestFn();
    this.resourceEndpoint = typeof res === 'string' ? res : '';
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;

    if (this.getResponses.has(endpoint)) {
      return this.getResponses.get(endpoint) as Observable<T>;
    }
    return of({ id: 'institution-1', name: 'Universidad Tecnológica Nacional' } as T);
  }

  post<T>(endpoint: string, body: string, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return of({ id: 'course-1', name: 'Programación IV' } as T);
  }

  patchEndpoint = '';
  patchBody: string | undefined;
  patchOptions: RequestOptions | undefined;

  patch<T>(endpoint: string, body: string, options?: RequestOptions): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    this.patchOptions = options;
    return of({ id: 'cohort-1', settings: { displayName: 'Comisión 1' } } as T);
  }
}

describe('CoursesService', () => {
  let service: CoursesService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(CoursesService);
  });

  it('queries an institution by name', () => {
    let response: InstitutionResponse | undefined;
    service
      .getInstitutionByName('Universidad Tecnológica Nacional')
      .subscribe(value => (response = value));

    expect(httpService.getEndpoint).toBe('/course/institution');
    expect(httpService.getOptions).toEqual({
      params: { name: 'Universidad Tecnológica Nacional' },
    });
    expect(response?.id).toBe('institution-1');
  });

  it('serializes the Course Base payload to preserve camelCase backend fields', () => {
    let response: CourseBaseResponse | undefined;
    service
      .createCourseBase({ institutionId: 'institution-1', name: 'Programación IV' })
      .subscribe(value => (response = value));

    expect(httpService.postEndpoint).toBe('/course/course-base');
    expect(httpService.postBody).toBe('{"institutionId":"institution-1","name":"Programación IV"}');
    expect(httpService.postOptions).toEqual({ headers: { 'Content-Type': 'application/json' } });
    expect(response?.id).toBe('course-1');
  });

  it('serializes the professor invitation payload to preserve camelCase backend fields', () => {
    let response: CourseCohortProfessorItem | undefined;
    service
      .inviteProfessor('cohort-1', {
        professorId: 'prof-001',
        rol: 'PROFESSOR_READ_ONLY',
      })
      .subscribe(value => (response = value));

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-1/professors');
    expect(httpService.postBody).toBe('{"professorId":"prof-001","rol":"PROFESSOR_READ_ONLY"}');
    expect(httpService.postOptions).toEqual({ headers: { 'Content-Type': 'application/json' } });
    expect(response?.id).toBe('course-1');
  });

  it('builds the reactive roster query resource with pagination and sort params', () => {
    service.listCourseCohortProfessors(() => 'cohort-1');

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-1/professors?page=0&size=20&sort=professorId,asc',
    );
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
  });

  it('sends only the changed configuration fields as camelCase JSON in a PATCH', () => {
    let result: CourseCohortDetail | undefined;
    service
      .updateCohortConfiguration('cohort-1', {
        endDate: '2026-08-15',
        settings: { displayName: 'Comisión 1', color: '', maxStudents: null },
      })
      .subscribe(c => (result = c));

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-1');
    expect(httpService.patchBody).toBe(
      '{"endDate":"2026-08-15","settings":{"displayName":"Comisión 1","color":"","maxStudents":null}}',
    );
    expect(httpService.patchOptions).toEqual({ headers: { 'Content-Type': 'application/json' } });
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
});
