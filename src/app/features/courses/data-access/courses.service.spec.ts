import { TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { CourseBaseResponse, InstitutionResponse } from './course-base.models';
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
    return of({ id: 'institution-1', name: 'Universidad Tecnológica Nacional' } as T);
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

  it('queries cohort detail by ID', () => {
    service.getCohortById('cohort-99').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-99');
  });

  it('queries membership by cohort ID', () => {
    service.getMembership('cohort-99').subscribe();

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-99/membership');
  });
});
