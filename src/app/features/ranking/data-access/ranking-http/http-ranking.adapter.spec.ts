import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/auth/auth.service';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { StaffRankingView, StudentRankingView } from '../ranking.models';
import { HttpRankingAdapter } from './http-ranking.adapter';

const COURSE = 'cccccccc-0000-0000-0000-000000000001';
const ME = '11111111-2222-3333-4444-555555555555';
const URL = `${environment.apiUrl}/roadmap/courses/${COURSE}/ranking`;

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

    expect(await pending).toEqual({ role: 'TEACHER', rows: [], cutoffs: null, totalEnrolled: 0 });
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
});
