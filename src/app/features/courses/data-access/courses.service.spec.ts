import { TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { CourseBaseResponse, InstitutionResponse } from './course-base.models';
import { CoursesService } from './courses.service';

class HttpGenericServiceStub {
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  getResponse: Observable<unknown> = of({
    id: 'institution-1',
    name: 'Universidad Tecnológica Nacional',
  });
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
    return this.getResponse as Observable<T>;
  }

  getBlob(endpoint: string, options?: RequestOptions): Observable<Blob> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return this.getResponse as Observable<Blob>;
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

  it('builds the roster resource with pagination and search parameters', () => {
    service.getCohortRosterResource(
      () => 'cohort-101',
      () => ' 11999 ',
      () => 2,
      () => 25,
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/cohort-101/roster?page=2&size=25&search=11999',
    );
  });

  it('omits the search param when the query is blank and encodes the cohort id', () => {
    service.getCohortRosterResource(
      () => 'archivos/cohorte',
      () => '   ',
      () => 0,
      () => 10,
    );

    expect(httpService.resourceEndpoint).toBe(
      '/course/course-cohorts/archivos%2Fcohorte/roster?page=0&size=10',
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
    httpService.getResponse = of(blob);

    let result: Blob | undefined;
    service.exportCohortRosterCsv('cohort-101').subscribe(value => (result = value));

    expect(httpService.getEndpoint).toBe('/course/course-cohorts/cohort-101/roster/export');
    expect(httpService.getOptions).toBeUndefined();
    expect(result).toBe(blob);
  });

  it('rejects the export when the cohort id is missing without requesting', () => {
    service.exportCohortRosterCsv('').subscribe({
      error: (error: Error) => expect(error.message).toBe('Falta el identificador de la cohorte.'),
    });

    expect(httpService.getEndpoint).toBe('');
  });
});
