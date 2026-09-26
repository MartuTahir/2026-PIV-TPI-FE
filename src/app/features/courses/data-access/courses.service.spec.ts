import { HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { CourseBaseResponse, InstitutionResponse } from './course-base.models';
import { CourseCohortDetail } from './cohort-detail.models';
import { CourseCohortPageResponse } from './course-cohort.models';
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

  patch<T>(endpoint: string): Observable<T> {
    this.patchEndpoint = endpoint;
    return of(undefined as T);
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
      professorRole: 'PROFESOR',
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
          professorRole: 'PROFESOR',
          invitationCode: 'SO-2026',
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
    expect(result?.professorRole).toBe('PROFESOR');
  });

  it('queries active course bases by institution', () => {
    service.getCourseBasesByInstitution('inst-1').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-base/institution/inst-1');
  });

  it('serializes the Course Cohort payload to preserve camelCase backend fields', () => {
    service
      .createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2026-04-01',
        endDate: '2026-07-31',
        professorId: 'prof-1',
      })
      .subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts');
    expect(httpService.postBody).toBe(
      '{"courseBaseId":"course-1","startDate":"2026-04-01","endDate":"2026-07-31","professorId":"prof-1"}',
    );
    expect(httpService.postOptions).toEqual({ headers: { 'Content-Type': 'application/json' } });
  });

  it('posts to regenerate invitation code endpoint', () => {
    service.regenerateInvitationCode('cohort-uuid-123').subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/invitation-code');
  });

  it('sends patch request to deactivateCourseCohort endpoint', () => {
    service.deactivateCourseCohort('cohort-uuid-123').subscribe();

    expect(httpService.patchEndpoint).toBe('/course/course-cohorts/cohort-uuid-123/deactivate');
  });

  it('falls back to the default professors when the identity service is unavailable', () => {
    httpService.getResponses.set(
      '/users/professors',
      throwError(() => new Error('503 Service Unavailable')),
    );

    let professors: { id: string; name: string }[] | undefined;
    service.getProfessors().subscribe(list => (professors = list));

    expect(professors?.length).toBe(2);
  });
});
