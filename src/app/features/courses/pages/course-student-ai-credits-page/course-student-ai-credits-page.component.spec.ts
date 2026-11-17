import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, type ParamMap } from '@angular/router';

import { Subject } from 'rxjs';

import { todayDateValue } from '../../../../core/format';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import {
  fakeHttpResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { HttpErrorResponse } from '@angular/common/http';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import { CreditEconomyV2Service } from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import type { CreditEconomyStudentScope } from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import type { StudentCreditPosition } from '../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import { MANAGED_FROZEN_POSITION } from '../../../../shared/ai-credits/testing/credit-economy-v2.fixtures';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { COURSE_CREDITS_POLL_MS } from '../../data-access/course-ai-credit-context';
import type { CourseAiRoster } from '../../data-access/course-ai-consumption.models';
import student from '../../testing/credits/professor-student.json';
import history from '../../testing/credits/professor-history.json';
import reservations from '../../testing/credits/professor-reservations.json';
import { CourseStudentAiCreditsPageComponent } from './course-student-ai-credits-page.component';

const BASE = '/api/llm/courses/' + student.course_cohort_id + '/ai-consumption/credits';
const DETAIL = BASE + '/students/' + student.student_id;
describe('CourseStudentAiCreditsPageComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CourseStudentAiCreditsPageComponent>>;
  let http: HttpTestingController;
  let params: Subject<ParamMap>;
  const canWrite = signal(false);
  /** The V2 position, driven by each test; none read means the V1 screen alone. */
  let position: ReturnType<typeof positionResource>;
  let positionScope: (() => CreditEconomyStudentScope | undefined) | undefined;
  function positionResource(): ReturnType<
    typeof fakeHttpResource<StudentCreditPosition | undefined>
  > & {
    set: (value: StudentCreditPosition | undefined) => void;
  } {
    const resource = fakeHttpResource<StudentCreditPosition | undefined>(undefined);
    return { ...resource, set: resource.value.set };
  }
  beforeEach(async () => {
    canWrite.set(false);
    position = positionResource();
    positionScope = undefined;
    params = new Subject<ParamMap>();
    const part = {
      paramMap: params.asObservable(),
      snapshot: {
        paramMap: convertToParamMap({
          cohortId: student.course_cohort_id,
          studentId: student.student_id,
        }),
      },
    };
    const roster = fakeResource<CourseAiRoster | undefined>({
      students: [
        {
          id: 'membership',
          userId: student.student_id,
          fullName: 'Ana Pérez',
          email: '',
          role: 'STUDENT',
          status: 'VALIDATED',
        },
      ],
      expectedCount: 1,
      pendingPages: 0,
      failedPages: [],
      complete: true,
    });
    const rosterResource = { ...roster, set: roster.value.set };
    await TestBed.configureTestingModule({
      imports: [CourseStudentAiCreditsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { ...part, pathFromRoot: [part] } },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: signal({ id: student.course_cohort_id, aiEnabled: true }),
            isStudent: signal(false),
            canWrite,
          },
        },
        { provide: TokenStoreService, useValue: { userId: signal('teacher') } },
        {
          provide: CourseAiConsumptionService,
          useValue: { studentsRosterResource: (): typeof rosterResource => rosterResource },
        },
        {
          provide: CreditEconomyV2Service,
          useValue: {
            studentPositionResource: (
              scope: () => CreditEconomyStudentScope | undefined,
            ): typeof position => {
              positionScope = scope;
              return position;
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CourseStudentAiCreditsPageComponent);
  });
  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    params.complete();
  });
  function tick(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    tick();
  }
  function request(url: string): ReturnType<HttpTestingController['expectOne']> {
    return http.expectOne(req => req.url === url);
  }
  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
  /** Answers every open history read; the movements are the view the page starts with. */
  function flushHistory(): void {
    for (const pending of http.match(req => req.url === BASE + '/history'))
      pending.flush({ ...history, student_id: student.student_id });
  }
  it('shows the balance and the credit movements, never the AI usage, and reads reservations when selected', async () => {
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    await settle();
    const page = fixture.componentInstance;
    expect(text()).toContain('Ana Pérez');
    expect(page.activityOptions().map(option => option.value)).toEqual([
      'MOVEMENTS',
      'RESERVATIONS',
    ]);
    // The usage of the student (features, evolution, tokens, cost) lives on the Consumption tab.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-course-credit-physical'),
    ).toBeNull();
    expect(text()).not.toContain('toda su actividad atribuida');
    expect(text()).not.toContain('courseAiCredits.');
    fixture.componentInstance.setActivityType('RESERVATIONS');
    tick();
    request(BASE + '/history').flush(reservations);
    await settle();
    expect(text()).toContain('Reserva sin cargo contabilizado');
    http.expectNone(req => req.url === DETAIL);
  });
  it('reads the V2 position of the student on the route and shows its breakdown below V1, without commerce', async () => {
    tick();
    expect(positionScope?.()).toEqual({
      cohortId: student.course_cohort_id,
      studentId: student.student_id,
    });
    request(DETAIL).flush(student);
    flushHistory();
    position.value.set(
      transformKeys(MANAGED_FROZEN_POSITION, snakeToCamel) as StudentCreditPosition,
    );
    await settle();
    const host = fixture.nativeElement as HTMLElement;
    expect(text()).toContain('Origen de los créditos');
    expect(text()).toContain('Docente · Compra directa');
    expect(text()).toContain('Compras en el Mercado');
    expect(host.querySelector('app-student-credit-economy a')).toBeNull();
    // The V1 figures stay on screen next to the V2 breakdown.
    expect(host.querySelector('app-course-credit-financial')).not.toBeNull();
  });
  it('keeps the V1 screen when the V2 economy is not enabled, and stops asking for it', async () => {
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    position.error.set(
      new HttpErrorResponse({ status: 404, error: { code: 'ROUTE_NOT_FOUND', status: 404 } }),
    );
    await settle();
    // A course without a V2 economy shows nothing of it: no permanent notice.
    expect(text()).not.toContain('Origen de los créditos');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-course-credit-financial'),
    ).not.toBeNull();
    fixture.componentInstance.refreshPosition();
    expect(position.reload).not.toHaveBeenCalled();
    position.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.componentInstance.refreshPosition();
    expect(position.reload).toHaveBeenCalledTimes(1);
  });
  it('takes a professor who can write to the Credits list with this student chosen', async () => {
    canWrite.set(true);
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    await settle();
    const link = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].find(
      anchor => anchor.textContent?.trim() === 'Cargar créditos',
    );
    expect(link?.getAttribute('href')).toBe(
      `/courses/${student.course_cohort_id}/ai-consumption/credits?student=${student.student_id}`,
    );
  });

  it('offers no credit action to a professor who cannot write', async () => {
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    await settle();
    expect(text()).not.toContain('Cargar créditos');
  });

  it('uses one date range for tokens, movements and reservations and keeps the current balance independent', async () => {
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    await settle();
    const page = fixture.componentInstance;
    page.context.from.set('2026-10-01');
    page.context.to.set('2026-10-23');
    page.applyRange();
    tick();
    const usage = request(DETAIL);
    expect(usage.request.params.get('from')).toBe('2026-10-01');
    usage.flush(student);
    const movements = request(BASE + '/history');
    expect(movements.request.params.get('to')).toBe('2026-10-23');
    movements.flush({ ...history, student_id: student.student_id });
    await settle();
    page.setActivityType('RESERVATIONS');
    tick();
    const held = request(BASE + '/history');
    expect(held.request.params.get('view')).toBe('RESERVATIONS');
    expect(held.request.params.get('from')).toBe('2026-10-01');
    expect(held.request.params.get('student_id')).toBe(student.student_id);
    expect(held.request.params.has('cursor')).toBe(false);
    held.flush(reservations);
    await settle();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-tabs')).toHaveLength(1);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('form')).toHaveLength(1);
    expect(text()).toContain('Reservas de cr\u00e9ditos');
    page.setActivityType('usage');
    tick();
    http.expectNone(() => true);
    expect(page.activityType()).toBe('RESERVATIONS');
    expect(page.context.range().from).toBe('2026-10-01');
  });
  it('opens Until on today, which applies no range and no error until Since is typed', async () => {
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    await settle();
    const page = fixture.componentInstance;
    const [from, to] = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        'input[type="date"]',
      ),
    ];
    expect(from.value).toBe('');
    expect(to.value).toBe(todayDateValue());
    /** Answers the reads an apply or a clear makes, none of them narrowed by a range. */
    const flushUnranged = async (): Promise<void> => {
      for (const pending of http.match(
        req => req.url === DETAIL || req.url === BASE + '/history',
      )) {
        expect(pending.request.params.has('from')).toBe(false);
        expect(pending.request.params.has('to')).toBe(false);
        pending.flush(
          pending.request.url === DETAIL ? student : { ...history, student_id: student.student_id },
        );
      }
      await settle();
    };
    page.applyRange();
    tick();
    expect(page.context.rangeError()).toBe(false);
    expect(page.context.range()).toEqual({});
    await flushUnranged();

    // Since alone asks for the period up to today.
    page.context.from.set(todayDateValue());
    page.applyRange();
    tick();
    const usage = request(DETAIL);
    expect(usage.request.params.get('from')).toBe(todayDateValue());
    expect(usage.request.params.get('to')).toBe(todayDateValue());
    usage.flush(student);
    flushHistory();
    await settle();

    page.context.clearRange();
    tick();
    expect(page.context.from()).toBe('');
    expect(page.context.to()).toBe(todayDateValue());
    await flushUnranged();
  });
  it('cancels late data from the previous student and resets history before querying the next', async () => {
    tick();
    const old = request(DETAIL);
    fixture.componentInstance.setActivityType('MOVEMENTS');
    tick();
    const oldHistory = request(BASE + '/history');
    params.next(convertToParamMap({ cohortId: student.course_cohort_id, studentId: 'student-2' }));
    tick();
    expect(old.cancelled).toBe(true);
    expect(oldHistory.cancelled).toBe(true);
    request(BASE + '/students/student-2').flush({ ...student, student_id: 'student-2' });
    request(BASE + '/history').flush({ ...history, student_id: 'student-2', items: [] });
    await settle();
    expect(fixture.componentInstance.cursor.historyItems()).toEqual([]);
  });
  it('cancels detail and history when the student parameter disappears', async () => {
    tick();
    const detailRequest = request(DETAIL);
    fixture.componentInstance.setActivityType('MOVEMENTS');
    tick();
    const historyRequest = request(BASE + '/history');
    params.next(convertToParamMap({ cohortId: student.course_cohort_id }));
    tick();
    await settle();
    expect(detailRequest.cancelled).toBe(true);
    expect(historyRequest.cancelled).toBe(true);
    expect(fixture.componentInstance.cursor.historyItems()).toEqual([]);
    http.expectNone(() => true);
  });
  it('treats an uninitialized account as valid and does not manufacture USD or credit totals', async () => {
    tick();
    request(DETAIL).flush({
      ...student,
      availability: {
        ...student.availability,
        initialization_status: 'UNINITIALIZED',
        status: 'INITIALIZATION_REQUIRED',
      },
    });
    flushHistory();
    await settle();
    // In a course that limits, the account opens on its own on the first AI use: not a block.
    expect(text()).toContain('Se activa en el primer uso');
    expect(text()).toContain('se abre sola');
    expect(text()).not.toContain('No se pudieron cargar');
  });
  it('says nothing about opening the account in a course without credit limits', async () => {
    tick();
    request(DETAIL).flush({
      ...student,
      availability: {
        ...student.availability,
        budget_mode: 'OFF',
        initialization_status: 'UNINITIALIZED',
        status: 'NOT_ENFORCED',
      },
    });
    flushHistory();
    await settle();
    expect(text()).toContain('Sin límite de créditos');
    expect(text()).not.toContain('todavía no se abrió');
  });
  it('shows denied access without a retry and never exposes server detail', async () => {
    tick();
    request(DETAIL).flush({ detail: 'PRIVATE' }, { status: 403, statusText: 'Denied' });
    flushHistory();
    await settle();
    expect(text()).toContain('No tenés permiso para hacer esto.');
    expect(text()).not.toContain('PRIVATE');
    expect(text()).not.toContain('Reintentar');
  });
  it('keeps the data and shows a callout, not a full error state, when a refresh fails', async () => {
    tick();
    request(DETAIL).flush(student);
    flushHistory();
    await settle();
    const page = fixture.componentInstance;
    const original = page.displayed();
    const host = fixture.nativeElement as HTMLElement;

    page.refreshDetail();
    tick();
    request(DETAIL).flush({}, { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(page.displayed()).toEqual(original);
    expect(host.querySelector('app-error-state')).toBeNull();
    const callout = Array.from(host.querySelectorAll('generic-callout')).find(item =>
      item.querySelector('button')?.textContent?.includes('Reintentar'),
    );
    expect(callout).toBeDefined();
  });

  it('reads the detail again on its own, keeping the selected view, dates and displayed data', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      fixture.destroy();
      fixture = TestBed.createComponent(CourseStudentAiCreditsPageComponent);
      tick();
      request(DETAIL).flush(student);
      flushHistory();
      await settle();
      const page = fixture.componentInstance;
      page.setActivityType('RESERVATIONS');
      tick();
      flushHistory();
      await settle();
      const original = page.displayed();
      // Nothing to press: the page has no refresh button and reads again on the poll.
      expect(text()).not.toContain('Actualizar datos');
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      expect(page.displayed()).toEqual(original);
      expect(page.activityType()).toBe('RESERVATIONS');
      expect((fixture.nativeElement as HTMLElement).querySelector('generic-skeleton')).toBeNull();
      request(DETAIL).flush({}, { status: 503, statusText: 'Unavailable' });
      await settle();
      expect(page.displayed()).toEqual(original);
      expect(text()).toContain('Reintent');
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      request(DETAIL).flush({}, { status: 403, statusText: 'Denied' });
      await settle();
      expect(page.displayed()).toBeUndefined();
      // A denial stops the reads.
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      http.expectNone(() => true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the history again only when a poll brings another account', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      fixture.destroy();
      fixture = TestBed.createComponent(CourseStudentAiCreditsPageComponent);
      tick();
      request(DETAIL).flush(student);
      flushHistory();
      await settle();
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      request(DETAIL).flush(student);
      await settle();
      http.expectNone(req => req.url === BASE + '/history');
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      request(DETAIL).flush({
        ...student,
        financial_quality: { ...student.financial_quality, pending_attempts: 0 },
      });
      await new Promise(resolve => setTimeout(resolve));
      tick();
      const reread = http.match(req => req.url === BASE + '/history');
      expect(reread).toHaveLength(1);
      expect(reread[0].request.params.has('cursor')).toBe(false);
      reread[0].flush({ ...history, student_id: student.student_id });
      await settle();
    } finally {
      vi.useRealTimers();
    }
  });
});
