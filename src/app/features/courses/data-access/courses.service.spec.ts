import { TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { CoursesService } from './courses.service';

class HttpGenericServiceStub {
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  postEndpoint = '';
  postBody: string | undefined;
  postOptions: RequestOptions | undefined;
  resourceEndpoint = '';

  resource<T>(urlOrRequestFn: () => string | undefined): HttpResourceRef<T | undefined> {
    const res = urlOrRequestFn();
    this.resourceEndpoint = typeof res === 'string' ? res : '';
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    if (endpoint.includes('/users/professors')) {
      return of([
        { id: '2db91e4f-a408-4b4f-85ec-a68804984cad', name: 'Prof. Casamayor' },
        { id: '3fa85f64-5717-4562-b3fc-2c963f66afa6', name: 'Prof. Almada' },
      ] as T);
    }
    return of({ id: 'institution-1', name: 'Universidad Tecnológica Nacional' } as T);
  }

  patchEndpoint = '';
  patchBody: unknown;

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    this.postOptions = options;
    return of(undefined as T);
  }

  post<T>(endpoint: string, body: string, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return of({ id: 'course-1', name: 'Programación IV' } as T);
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
    service.getInstitutionByName('Universidad Tecnológica Nacional').subscribe();

    expect(httpService.getEndpoint).toBe('/course/institution');
    expect(httpService.getOptions).toEqual({
      params: { name: 'Universidad Tecnológica Nacional' },
    });
  });

  it('serializes the Course Base payload to preserve camelCase backend fields', () => {
    service
      .createCourseBase({
        institutionId: 'inst-1',
        name: 'Programación IV',
        description: 'Materia avanzada de desarrollo',
      })
      .subscribe();

    expect(httpService.postEndpoint).toBe('/course/course-base');
    expect(httpService.postBody).toBe(
      '{"institutionId":"inst-1","name":"Programación IV","description":"Materia avanzada de desarrollo"}',
    );
    expect(httpService.postOptions).toEqual({ headers: { 'Content-Type': 'application/json' } });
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

  it('queries available professors with fallback', () => {
    let professors: { id: string; name: string }[] | undefined;
    service.getProfessors().subscribe(list => (professors = list));

    expect(professors).toBeDefined();
    expect(professors?.length).toBeGreaterThanOrEqual(2);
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

  it('queries cohort detail by ID', () => {
    service.getCohortById('cohort-99').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-99');
  });

  it('queries membership by cohort ID', () => {
    service.getMembership('cohort-99').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-99/membership');
  });
});
