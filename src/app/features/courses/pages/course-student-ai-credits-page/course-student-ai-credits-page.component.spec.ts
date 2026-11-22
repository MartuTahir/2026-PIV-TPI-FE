import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, type ParamMap } from '@angular/router';

import { Subject } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import type { CourseAiRoster } from '../../data-access/course-ai-consumption.models';
import student from '../../testing/credits/professor-student.json';
import { CourseStudentAiCreditsPageComponent } from './course-student-ai-credits-page.component';

const BASE = '/api/llm/courses/' + student.course_cohort_id + '/ai-consumption/credits';
const DETAIL = BASE + '/students/' + student.student_id;
const HISTORY = BASE + '/history';

function amount(credits: string): { usd: string; credits: string; exact_credits: string } {
  return { usd: '0.0000', credits, exact_credits: credits + '.000' };
}
/** One movement of the teacher history as llm-service sends it. */
function movement(
  id: string,
  direction: 'CREDIT' | 'DEBIT',
  credits: string,
  extra: { source?: string | null; domain?: string | null } = {},
): Record<string, unknown> {
  return {
    student_id: student.student_id,
    id,
    kind: direction === 'CREDIT' ? 'ALLOCATION' : 'CONSUMPTION',
    occurred_at: '2026-10-26T15:00:00Z',
    direction,
    posted_delta: amount(credits),
    reservation: null,
    quality: 'CALCULATED',
    late: false,
    related_attempt_id: null,
    domain: extra.domain ?? null,
    source: extra.source ?? null,
  };
}
function historyPage(
  items: Record<string, unknown>[],
  nextCursor: string | null = null,
): Record<string, unknown> {
  return {
    course_cohort_id: student.course_cohort_id,
    as_of: '2026-10-27T12:00:00Z',
    policy: {},
    student_id: student.student_id,
    view: 'MOVEMENTS',
    items,
    coverage: {},
    next_cursor: nextCursor,
  };
}

describe('CourseStudentAiCreditsPageComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CourseStudentAiCreditsPageComponent>>;
  let http: HttpTestingController;
  let params: Subject<ParamMap>;
  const canWrite = signal(false);

  beforeEach(async () => {
    canWrite.set(false);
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
  async function flushMicrotasks(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      tick();
    }
  }
  async function historyRead(
    page: Record<string, unknown>,
  ): Promise<ReturnType<HttpTestingController['expectOne']>> {
    await flushMicrotasks();
    const req = http.expectOne(r => r.url === HISTORY);
    req.flush(page);
    await flushMicrotasks();
    return req;
  }
  async function load(
    detail: Record<string, unknown> = student,
    items: Record<string, unknown>[] = [],
  ): Promise<void> {
    tick();
    http.expectOne(r => r.url === DETAIL).flush(detail);
    await historyRead(historyPage(items));
    await fixture.whenStable();
    tick();
  }
  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }
  function text(): string {
    return host().textContent?.replace(/\s+/g, ' ') ?? '';
  }

  it('shows what the student received, used and has, and nothing technical', async () => {
    await load();
    const stats = [...host().querySelectorAll('generic-stat')].map(stat =>
      stat.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(stats).toEqual(['Recibidos 50.000', 'Usados 6.000', 'Disponibles 42.000']);
    expect(text()).not.toMatch(/Reserva|reservad|Deuda|deuda|Bloquead|Calidad|contable/);
    expect(host().querySelector('generic-select')).toBeNull();
    expect(host().querySelector('app-credit-availability')).toBeNull();
    expect(host().querySelector('app-student-credit-economy')).toBeNull();
  });

  it('shows a formatted range and a period-specific empty history', async () => {
    await load();
    expect(text()).toContain('Sin filtro de fechas');
    const page = fixture.componentInstance;
    page.context.from.set('2026-09-01');
    page.context.to.set('2026-09-03');
    page.applyRange();
    tick();
    http.expectOne(r => r.url === DETAIL).flush(student);
    const request = await historyRead(historyPage([]));
    expect(request.request.params.get('from')).toBe('2026-09-01');
    expect(request.request.params.get('to')).toBe('2026-09-03');
    expect(text()).toContain('01/09/2026 – 03/09/2026');
    expect(text()).not.toContain('Sin filtro de fechas');
    expect(text()).toContain('No hay movimientos en este período');
  });

  it('says 0 available without any warning', async () => {
    // A teacher who writes: no read-only notice either.
    canWrite.set(true);
    await load({
      ...student,
      balance: { ...student.balance, available: amount('0'), consumed: amount('50000') },
    });
    expect(text()).toContain('Disponibles 0');
    expect(host().querySelector('generic-callout')).toBeNull();
  });

  it('reads the whole history of the student, 100 at a time, and names each movement for a teacher', async () => {
    tick();
    http.expectOne(r => r.url === DETAIL).flush(student);
    const first = await historyRead(
      historyPage([movement('1', 'CREDIT', '10000', { source: 'PROFESSOR' })], 'next'),
    );
    expect(first.request.params.get('student_id')).toBe(student.student_id);
    expect(first.request.params.get('view')).toBe('MOVEMENTS');
    expect(first.request.params.get('limit')).toBe('100');
    expect(text()).toContain('Asignación del docente');
    expect(host().querySelector('.history .body')?.getAttribute('aria-busy')).toBe('true');
    await historyRead(
      historyPage([
        movement('2', 'CREDIT', '5000', { source: 'MARKET' }),
        movement('3', 'DEBIT', '2000', { domain: 'tutor' }),
        movement('4', 'DEBIT', '3000', { domain: 'assistant' }),
      ]),
    );
    for (const label of [
      'Asignación del docente',
      'Compra en Mercado',
      'Tutor',
      'Agente de código',
    ])
      expect(text()).toContain(label);
    expect(text()).not.toContain('Te asignó el docente');
  });

  it('pages the movements 10 at a time and stops at 2 000 with a notice', async () => {
    const many = Array.from({ length: 12 }, (_, i) => movement(`m${i}`, 'DEBIT', '10'));
    await load(student, many);
    const page = fixture.componentInstance;
    expect(page.pageItems()).toHaveLength(10);
    expect(host().querySelector('generic-pagination')).not.toBeNull();
    page.goToPage(1);
    tick();
    expect(page.pageItems()).toHaveLength(2);
    expect(page.capped()).toBe(false);
  });

  it('caps the history read at 20 pages', async () => {
    tick();
    http.expectOne(r => r.url === DETAIL).flush(student);
    for (let index = 0; index < 20; index++)
      await historyRead(historyPage([movement(`p${index}`, 'DEBIT', '10')], `c${index}`));
    await flushMicrotasks();
    http.expectNone(r => r.url === HISTORY);
    expect(text()).toContain('Se muestran los últimos 2000 movimientos');
  });

  it('takes a professor who can write to the Credits list with this student chosen', async () => {
    canWrite.set(true);
    await load();
    const link = [...host().querySelectorAll<HTMLAnchorElement>('a')].find(
      anchor => anchor.textContent?.trim() === 'Dar créditos',
    );
    expect(link?.getAttribute('href')).toBe(
      `/courses/${student.course_cohort_id}/ai-consumption/credits?student=${student.student_id}`,
    );
  });

  it('offers no credit action to a professor who cannot write', async () => {
    await load();
    expect(text()).not.toContain('Dar créditos');
  });

  it.each([403, 503])('tells a %s of the detail without the server detail', async status => {
    tick();
    http
      .expectOne(r => r.url === DETAIL)
      .flush({ detail: 'PRIVATE' }, { status, statusText: 'Failure' });
    await historyRead(historyPage([]));
    await fixture.whenStable();
    tick();
    expect(text()).not.toContain('PRIVATE');
    expect(host().querySelector('app-error-state')).not.toBeNull();
  });

  it('merges a fresh first page after a balance change and keeps it if the next refresh fails', async () => {
    const previous = movement('1', 'CREDIT', '10000', { source: 'PROFESSOR' });
    await load(student, [previous]);
    const page = fixture.componentInstance;

    page.refreshDetail();
    await flushMicrotasks();
    http
      .expectOne(r => r.url === DETAIL)
      .flush({
        ...student,
        balance: { ...student.balance, available: amount('41990') },
      });
    const newest = movement('2', 'DEBIT', '10', { domain: 'tutor' });
    const refresh = await historyRead(historyPage([newest, previous], 'unused-cursor'));
    expect(refresh.request.params.has('cursor')).toBe(false);
    expect(refresh.request.params.get('student_id')).toBe(student.student_id);
    http.expectNone(r => r.url === HISTORY);
    expect(page.movements().map(item => item.id)).toEqual(['2', '1']);

    page.refreshDetail();
    await flushMicrotasks();
    http
      .expectOne(r => r.url === DETAIL)
      .flush({
        ...student,
        balance: { ...student.balance, available: amount('41980') },
      });
    await flushMicrotasks();
    http.expectOne(r => r.url === HISTORY).flush({}, { status: 503, statusText: 'Unavailable' });
    await flushMicrotasks();
    expect(page.movements().map(item => item.id)).toEqual(['2', '1']);
    expect(host().querySelector('.history .body generic-callout')).not.toBeNull();
  });

  it('keeps the movements when a new read of the history fails, and offers a retry', async () => {
    await load(student, [movement('1', 'CREDIT', '10000', { source: 'PROFESSOR' })]);
    fixture.componentInstance.history.reload();
    await flushMicrotasks();
    http.expectOne(r => r.url === HISTORY).flush({}, { status: 503, statusText: 'Unavailable' });
    await flushMicrotasks();
    expect(text()).toContain('Asignación del docente');
    const retry = [...host().querySelectorAll('.body button')].find(
      button => button.textContent?.trim() === 'Reintentar',
    );
    expect(retry).toBeDefined();
  });
});
