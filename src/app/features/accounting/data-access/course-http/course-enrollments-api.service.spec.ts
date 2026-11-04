import { HttpContext, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from './course-enrollments-api.service';

const ENROLLMENT: BackendCourseEnrollment = {
  enrollmentId: 'e-1',
  cohortId: 'c-1',
  courseBaseName: 'MSI',
  courseBaseDescription: 'Metodologia de Sistemas de Informacion',
  cohortStatus: 'ACTIVE',
  startDate: '2026-03-01',
  endDate: '2026-07-31',
  enrollmentStatus: 'VALIDATED',
  enrolledDatetime: '2026-09-27T21:49:41.804Z',
};

describe('CourseEnrollmentsApiService', () => {
  let api: CourseEnrollmentsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CourseEnrollmentsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the enrollments of the authenticated student', async () => {
    const enrollments = firstValueFrom(api.getMyEnrollments());

    http
      .expectOne(r => r.url === '/api/course/enrollments/me')
      .flush({ content: [ENROLLMENT], page: 0, size: 100, total_elements: 1, total_pages: 1 });

    expect(await enrollments).toEqual([ENROLLMENT]);
  });

  it('forwards an optional request context to suppress global error toasts', () => {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);

    api.getMyEnrollments(context).subscribe();

    const request = http.expectOne(r => r.url === '/api/course/enrollments/me');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ content: [ENROLLMENT], page: 0, size: 100, total_elements: 1, total_pages: 1 });
  });

  it('queries the enrollments only once someone is signed in', async () => {
    const enabled = signal(false);
    const enrollments = TestBed.runInInjectionContext(() => api.myEnrollmentsResource(enabled));

    TestBed.tick();
    http.expectNone(() => true);

    enabled.set(true);
    TestBed.tick();
    const request = http.expectOne(r => r.url === '/api/course/enrollments/me');
    // The economy screens show their own load error.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ content: [ENROLLMENT], page: 0, size: 100, total_elements: 1, total_pages: 1 });
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    expect(enrollments.value()).toEqual([ENROLLMENT]);
  });
});
