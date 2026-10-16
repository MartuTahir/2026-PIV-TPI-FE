import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/auth/auth.service';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { StaffRankingView, StudentRankingView } from '../ranking.models';
import { HttpRankingAdapter } from './http-ranking.adapter';

const COURSE = 'cccccccc-0000-0000-0000-000000000001';
const ME = '11111111-2222-3333-4444-555555555555';
const URL = `${environment.apiUrl}/roadmap/courses/${COURSE}/ranking`;
const ENROLLMENTS_URL = `${environment.apiUrl}/course/course-cohorts/${COURSE}/enrollments?page=0&size=100`;
const STUDENTS_URL = `${environment.apiUrl}/course/course-cohorts/${COURSE}/participants?role=STUDENT&page=0&size=100`;

/** A row exactly as tpi-roadmap serialises it: snake_case, nulls of the row omitted. */
function wireRow(position: number, identity: Record<string, string>): Record<string, unknown> {
  return {
    ...identity,
    xp_total: 900 - position,
    position,
    percentile: 100,
    zone: 'none',
    stats: {
      level: 2,
      badges: 1,
      lost_lives: null,
      completed_exercises: 4,
      mandatory_passed_pct: 50,
      tiebreak: position === 1 ? 'lost_lives' : null,
    },
  };
}

function envelope(data: unknown): Record<string, unknown> {
  return { data, success: true, timestamp: '2026-10-08T00:00:00Z' };
}

describe('HttpRankingAdapter', () => {
  let adapter: HttpRankingAdapter;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpRankingAdapter,
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({
              id: ME,
              email: 'camila@frc.utn.edu.ar',
              firstName: 'Camila',
              lastName: 'Sosa',
              role: 'student',
              legajo: '90001',
            }),
          },
        },
      ],
    });
    adapter = TestBed.inject(HttpRankingAdapter);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks tpi-roadmap for the ranking of the course', async () => {
    const pending = firstValueFrom(adapter.getRanking(COURSE));

    const request = http.expectOne(URL);
    expect(request.request.method).toBe('GET');
    request.flush(envelope({ role: 'STAFF', rows: [], cutoffs: null, total_enrolled: 0 }));
    http.expectOne(STUDENTS_URL).flush({ content: [] });
    http.expectOne(ENROLLMENTS_URL).flush({ content: [], total_pages: 1 });

    expect(await pending).toEqual({ role: 'TEACHER', rows: [], cutoffs: null, totalEnrolled: 0 });
  });

  it('reads the current lives of a student from their progress', async () => {
    const pending = firstValueFrom(adapter.getCurrentLives(COURSE, ME));

    const request = http.expectOne(
      `${environment.apiUrl}/roadmap/courses/${COURSE}/students/${ME}/progress`,
    );
    expect(request.request.method).toBe('GET');
    request.flush(envelope({ student_id: ME, current_lives: 2, xp_total: 120, nodes: [] }));

    expect(await pending).toBe(2);
  });

  it('maps the snake_case student view of the wire, with the own row identified', async () => {
    const pending = firstValueFrom(adapter.getRanking(COURSE));
    const other = wireRow(1, { pseudonym: 'Estudiante #01' });
    const mine = wireRow(2, { student_id: ME });

    http.expectOne(URL).flush(
      envelope({
        role: 'STUDENT',
        me: mine,
        top3: [other],
        bottom3: [other],
        cutoffs: null,
        list: [other, mine],
        total_enrolled: 2,
      }),
    );
    const view = (await pending) as StudentRankingView;

    expect(view.totalEnrolled).toBe(2);
    expect(view.me).toMatchObject({
      studentId: ME,
      name: 'Camila',
      lastName: 'Sosa',
      fileNumber: '90001',
      xpTotal: 898,
    });
    expect(view.list[0]).toMatchObject({
      pseudonym: 'Estudiante #01',
      xpTotal: 899,
      nodeLevel: 2,
      lostLives: null,
      completedExercises: 4,
      mandatoryPassedPct: 50,
      tiebreak: 'lostLives',
    });
  });

  it('names the staff rows from Courses, the file number from the enrolment and the photo from Users', async () => {
    const pending = firstValueFrom(adapter.getRanking(COURSE));

    http.expectOne(URL).flush(
      envelope({
        role: 'STAFF',
        rows: [wireRow(1, { student_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })],
        cutoffs: null,
        total_enrolled: 1,
      }),
    );
    const students = http.expectOne(STUDENTS_URL);
    expect(students.request.method).toBe('GET');
    students.flush({
      content: [
        {
          user_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          first_name: 'Lucía',
          last_name: 'Pérez',
        },
      ],
    });
    // The file number comes from the enrolment, by the same student id the ranking sends.
    http.expectOne(ENROLLMENTS_URL).flush({
      content: [{ student_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', student_number: '51234' }],
      total_pages: 1,
    });
    // The Users profile brings the photo.
    const profile = http.expectOne(req =>
      req.url.endsWith('/users/profile/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'),
    );
    profile.flush({
      id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      first_names: 'Lucía',
      last_names: 'Pérez',
      legajo: null,
      avatar_url: 'https://cdn.example/lucia.png',
    });
    const view = (await pending) as StaffRankingView;

    expect(view.rows[0]).toMatchObject({
      name: 'Lucía',
      lastName: 'Pérez',
      fileNumber: '51234',
      photoUrl: 'https://cdn.example/lucia.png',
    });
  });

  it('maps the staff view with its cutoff positions', async () => {
    const pending = firstValueFrom(adapter.getRanking(COURSE));

    http.expectOne(URL).flush(
      envelope({
        role: 'STAFF',
        rows: [wireRow(1, { student_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })],
        cutoffs: { p90: 1, p10: 10 },
        total_enrolled: 10,
      }),
    );
    // Courses down: the table still shows, with the short id in place of the name.
    http.expectOne(STUDENTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne(ENROLLMENTS_URL).flush(null, { status: 403, statusText: 'Forbidden' });
    http
      .expectOne(req => req.url.includes('/users/profile/'))
      .flush(null, { status: 404, statusText: 'Not Found' });
    const view = (await pending) as StaffRankingView;

    expect(view.role).toBe('TEACHER');
    expect(view.cutoffs).toEqual({ p90: 1, p10: 10 });
    expect(view.rows[0]).toMatchObject({ name: 'Estudiante', lastName: 'aaaaaaaa', position: 1 });
  });

  it('lets the HTTP error through, so the screen shows its error state', async () => {
    const pending = firstValueFrom(adapter.getRanking(COURSE));

    http.expectOne(URL).flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

    await expect(pending).rejects.toMatchObject({ status: 403 });
  });

  it('asks for the ranking without the global error toast: the page explains it (T-45.7)', () => {
    adapter.getRanking(COURSE).subscribe({ error: () => undefined });

    const request = http.expectOne(URL);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(null, { status: 503, statusText: 'Unavailable' });
  });

  it('maps data_status and generated_at of the wire', async () => {
    const pending = firstValueFrom(adapter.getRanking(COURSE));

    http.expectOne(URL).flush(
      envelope({
        role: 'STUDENT',
        me: null,
        top3: [],
        bottom3: [],
        cutoffs: null,
        list: [],
        total_enrolled: 0,
        data_status: 'DEGRADED',
        generated_at: '2026-10-16T12:00:00Z',
      }),
    );

    expect(await pending).toMatchObject({
      dataStatus: 'DEGRADED',
      generatedAt: '2026-10-16T12:00:00Z',
    });
  });
});
