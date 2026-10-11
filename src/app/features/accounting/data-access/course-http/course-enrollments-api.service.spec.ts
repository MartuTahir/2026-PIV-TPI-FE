import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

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

    http.expectOne('/api/course/enrollments/me').flush([ENROLLMENT]);

    expect(await enrollments).toEqual([ENROLLMENT]);
  });

  it('queries the enrollments only once someone is signed in', async () => {
    const enabled = signal(false);
    const enrollments = TestBed.runInInjectionContext(() => api.myEnrollmentsResource(enabled));

    TestBed.tick();
    http.expectNone(() => true);

    enabled.set(true);
    TestBed.tick();
    http.expectOne('/api/course/enrollments/me').flush([ENROLLMENT]);
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    expect(enrollments.value()).toEqual([ENROLLMENT]);
  });
});
