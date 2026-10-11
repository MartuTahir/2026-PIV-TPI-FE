import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import {
  EnrollmentPageResponse,
  EnrollmentResponse,
} from '../../courses/data-access/enrollment.models';
import { PublishDesafioRequest, PublishDesafioResponse } from '../types/desafio-publish.model';
import { DesafioPublishService } from './desafio-publish.service';

function enrollment(overrides: Partial<EnrollmentResponse> & { id: string }): EnrollmentResponse {
  return {
    courseCohortId: 'cohort-1',
    studentId: `student-${overrides.id}`,
    status: 'VALIDATED',
    enrollmentType: 'REGULAR',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

class HttpGenericServiceStub {
  postEndpoint = '';
  postBody: unknown;
  postOptions: RequestOptions | undefined;
  publishResponse: PublishDesafioResponse = { eventId: 'event-1', notifiedCount: 0 };

  getEndpoint = '';
  getResponses = new Map<string, Observable<unknown>>();

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    this.postOptions = options;
    return of(this.publishResponse as unknown as T);
  }

  get<T>(endpoint: string): Observable<T> {
    this.getEndpoint = endpoint;
    return (this.getResponses.get(endpoint) ?? of({} as T)) as Observable<T>;
  }
}

describe('DesafioPublishService', () => {
  let service: DesafioPublishService;
  let http: HttpGenericServiceStub;

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(DesafioPublishService);
  });

  it('posts the publish request to the right URL without skipping the case conversion', () => {
    const payload: PublishDesafioRequest = {
      docenteId: 'docente-1',
      comisionId: 'cohort-1',
      title: 'Desafío final',
      dueDate: '2026-10-01T12:00:00.000Z',
      customNotificationText: 'Dale para adelante',
      studentUserIds: ['student-a', 'student-b'],
    };
    http.publishResponse = { eventId: 'event-123', notifiedCount: 2 };

    let result: PublishDesafioResponse | undefined;
    service.publish('desafio-1', payload).subscribe(res => (result = res));

    expect(http.postEndpoint).toBe('/notifications/docente/desafios/desafio-1/publish');
    expect(http.postBody).toEqual(payload);
    expect(http.postOptions?.context?.get(SKIP_CASE_CONVERSION) ?? false).toBe(false);
    expect(result).toEqual({ eventId: 'event-123', notifiedCount: 2 });
  });

  it('walks every page, filters non-VALIDATED and inactive enrollments, and maps studentId', () => {
    const page0: EnrollmentPageResponse = {
      content: [
        enrollment({ id: 'e1' }),
        enrollment({ id: 'e2', status: 'PENDING' }),
        enrollment({ id: 'e3', active: false }),
      ],
      page: 0,
      size: 2,
      totalElements: 4,
      totalPages: 2,
    };
    const page1: EnrollmentPageResponse = {
      content: [enrollment({ id: 'e4' })],
      page: 1,
      size: 2,
      totalElements: 4,
      totalPages: 2,
    };
    http.getResponses.set(
      '/course/course-cohorts/cohort-1/enrollments?status=VALIDATED&page=0&size=100',
      of(page0),
    );
    http.getResponses.set(
      '/course/course-cohorts/cohort-1/enrollments?status=VALIDATED&page=1&size=100',
      of(page1),
    );

    let result: string[] = [];
    service.getValidatedActiveStudentIds('cohort-1').subscribe(ids => (result = ids));

    expect(result).toEqual(['student-e1', 'student-e4']);
  });

  it('returns an empty list when the cohort has no validated active students', () => {
    const page0: EnrollmentPageResponse = {
      content: [enrollment({ id: 'e1', status: 'PENDING' })],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    };
    http.getResponses.set(
      '/course/course-cohorts/cohort-empty/enrollments?status=VALIDATED&page=0&size=100',
      of(page0),
    );

    let result: string[] = [];
    service.getValidatedActiveStudentIds('cohort-empty').subscribe(ids => (result = ids));

    expect(result).toEqual([]);
  });
});
