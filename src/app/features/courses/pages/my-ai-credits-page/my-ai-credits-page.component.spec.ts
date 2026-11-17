import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject } from 'rxjs';

import { RegionalFormatService, todayDateValue } from '../../../../core/format';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { COURSE_CREDITS_POLL_MS } from '../../data-access/course-ai-credit-context';
import { MyAiCreditsPageComponent, RANGE_APPLY_DELAY_MS } from './my-ai-credits-page.component';
import { HttpErrorResponse } from '@angular/common/http';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import { fakeHttpResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import {
  CreditEconomyV2Service,
  type CreditEconomyScope,
} from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import type { StudentCreditPosition } from '../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import { MANAGED_FROZEN_POSITION } from '../../../../shared/ai-credits/testing/credit-economy-v2.fixtures';

const COHORT = '11111111-1111-4111-8111-111111111111';
const URL = '/api/llm/me/ai-consumption';

/** A student summary as llm-service answers GET /me/ai-consumption (no USD anywhere). */
function amount(credits: string): { credits: string; exact_credits: string } {
  return { credits, exact_credits: credits + '.000' };
}
function summary(
  availability: Record<string, string> = {},
  balance: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    course_cohort_id: COHORT,
    as_of: '2026-10-27T12:00:00Z',
    policy: {
      unit: 'CREDITS',
      version: 'CREDITS_V1',
      factor: '100000',
      exact_scale: 3,
      rounding: {},
      explanation: '',
    },
    balance: {
      allocated: amount('50000'),
      consumed: amount('12340'),
      reserved: amount('260'),
      available: amount('37400'),
      debt: amount('0'),
      commitment_shortfall: amount('0'),
      ...balance,
    },
    recorded_totals: {
      historical_consumption: amount('0'),
      settled_consumption: amount('12340'),
      top_ups: amount('0'),
      settlement_adjustments: null,
    },
    financial_quality: {
      has_estimated_settlements: false,
      has_partial_settlements: false,
      pending_attempts: 0,
      adjustment_breakdown_available: true,
      historical_coverage: 'FULL',
    },
    availability: {
      scope: 'SYSTEM_PAID_ASSISTANCE',
      budget_mode: 'ENFORCE',
      initialization_status: 'READY',
      status: 'CHECK_ON_REQUEST',
      ...availability,
    },
    physical_usage: {
      from: '2026-10-01',
      to: '2026-10-27',
      recorded_attempts: 9,
      tokens_in: 4200,
      tokens_out: 900,
      tokens_total: 5100,
      known_tokens_in: 4200,
      known_tokens_out: 900,
      known_tokens_total: 5100,
      partial_attempts: 0,
      unknown_attempts: 0,
      pending_attempts: 0,
      has_estimates: false,
      has_legacy_usage: false,
    },
  };
}

const HISTORY_URL = URL + '/history';
const OTHER = '22222222-2222-4222-8222-222222222222';

/** One page of GET /me/ai-consumption/history as llm-service answers it (no USD, no student). */
function historyPage(
  items: Record<string, unknown>[] = [],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    course_cohort_id: COHORT,
    view: 'MOVEMENTS',
    as_of: '2026-10-27T12:00:00Z',
    policy: summary()['policy'],
    items,
    coverage: {},
    next_cursor: null,
    ...extra,
  };
}
function movement(
  id: string,
  kind: string,
  direction: string,
  credits: string,
): Record<string, unknown> {
  return {
    id,
    kind,
    occurred_at: '2026-10-26T15:00:00Z',
    direction,
    posted_delta: amount(credits),
    reservation: null,
    quality: 'CALCULATED',
    late: false,
    related_attempt_id: null,
  };
}

describe('MyAiCreditsPageComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<MyAiCreditsPageComponent>>;
  let http: HttpTestingController;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  /** The V2 position, driven by each test; none read means the V1 screen alone. */
  let position: ReturnType<typeof fakeHttpResource<StudentCreditPosition | undefined>>;
  let positionScope: (() => CreditEconomyScope | undefined) | undefined;

  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({ cohortId: COHORT }));
    position = fakeHttpResource<StudentCreditPosition | undefined>(undefined);
    positionScope = undefined;
    const part = {
      paramMap: params,
      snapshot: { paramMap: convertToParamMap({ cohortId: COHORT }) },
    };
    await TestBed.configureTestingModule({
      imports: [MyAiCreditsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { ...part, pathFromRoot: [part] } },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: signal({ id: COHORT, aiEnabled: true }),
            isStudent: signal(true),
            canWrite: signal(false),
          },
        },
        { provide: TokenStoreService, useValue: { userId: signal('student') } },
        {
          provide: CreditEconomyV2Service,
          useValue: {
            myPositionResource: (scope: () => CreditEconomyScope | undefined): typeof position => {
              positionScope = scope;
              return position;
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MyAiCreditsPageComponent);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));

  function tick(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }
  /**
   * Lets an answer reach the page while a request it starts stays open: `whenStable` would wait for
   * that request, which the test answers next.
   */
  async function next(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    tick();
  }
  /** Lets the typed range apply, as when the student stops typing. */
  async function pause(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, RANGE_APPLY_DELAY_MS + 20));
    tick();
  }
  async function load(
    body: Record<string, unknown>,
    history: Record<string, unknown> = historyPage(),
  ): Promise<void> {
    tick();
    http.expectOne(req => req.url === URL).flush(body);
    http.expectOne(req => req.url === HISTORY_URL).flush(history);
    await fixture.whenStable();
    tick();
  }
  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('asks only for the own credits of the course, never for a student id', () => {
    tick();
    const request = http.expectOne(req => req.url === URL);
    expect(request.request.params.keys()).toEqual(['course_cohort_id']);
    expect(request.request.params.get('course_cohort_id')).toBe(COHORT);
    request.flush(summary());
    const history = http.expectOne(req => req.url === HISTORY_URL);
    expect(history.request.params.keys().sort()).toEqual(['course_cohort_id', 'limit', 'view']);
    expect(history.request.params.get('view')).toBe('MOVEMENTS');
    history.flush(historyPage());
  });

  it('shows where the own credits come from and the own purchases, linking only to the course market', async () => {
    expect(positionScope).toBeDefined();
    position.value.set(
      transformKeys(MANAGED_FROZEN_POSITION, snakeToCamel) as StudentCreditPosition,
    );
    await load(summary());
    expect(positionScope?.()).toEqual({ cohortId: COHORT });
    const host = fixture.nativeElement as HTMLElement;
    expect(text()).toContain('Origen de los créditos');
    expect(text()).toContain('Docente · Compra directa');
    expect(text()).toContain('Compras en el Mercado');
    expect(host.querySelector('app-student-credit-economy a')?.getAttribute('href')).toBe(
      `/courses/${COHORT}/market`,
    );
    // The V1 balance stays first, and the movements stay below.
    expect(host.querySelector('#my-credits-balance')).not.toBeNull();
    expect(host.querySelector('#my-credits-history')).not.toBeNull();
  });

  it('leads the MANAGED balance with what can be spent now, and shows the accounting one apart', async () => {
    // 100.000 accounting credits, of which only 20.000 are spendable: the rest is frozen.
    position.value.set(
      transformKeys(MANAGED_FROZEN_POSITION, snakeToCamel) as StudentCreditPosition,
    );
    await load(summary());
    const balance = (fixture.nativeElement as HTMLElement).querySelector('section.balance');
    const main = balance?.querySelector('.main')?.textContent ?? '';
    expect(main).toContain('Disponible para usar');
    expect(main).toContain('20.000');
    expect(main).not.toContain('Créditos que todavía podés usar');
    expect(main).not.toContain('37.400');
    const secondary = balance?.querySelector('.secondary')?.textContent ?? '';
    expect(secondary).toContain('Saldo contable');
    expect(secondary).toContain('100.000');
    expect(secondary).toContain('Incluye créditos congelados o restringidos');
  });

  it('says the spendable balance is unknown instead of zero when MANAGED cannot read it', async () => {
    const managed = transformKeys(MANAGED_FROZEN_POSITION, snakeToCamel) as StudentCreditPosition;
    position.value.set({ ...managed, balance: { ...managed.balance, usable: 'n/a' } });
    await load(summary());
    const main =
      (fixture.nativeElement as HTMLElement).querySelector('section.balance .main')?.textContent ??
      '';
    expect(main).toContain('Disponible para usar');
    expect(main).toContain('Sin datos');
  });

  it('keeps the spendable balance unknown when a MANAGED course fails to answer, never the V1 one', async () => {
    position.value.set(
      transformKeys(MANAGED_FROZEN_POSITION, snakeToCamel) as StudentCreditPosition,
    );
    await load(summary());
    expect(text()).toContain('Disponible para usar');
    // The next read of the V2 position fails: the course was MANAGED a moment ago.
    position.value.set(undefined);
    position.error.set(new HttpErrorResponse({ status: 503 }));
    tick();
    const main =
      (fixture.nativeElement as HTMLElement).querySelector('section.balance .main')?.textContent ??
      '';
    expect(main).toContain('Disponible para usar');
    expect(main).toContain('Sin datos');
    expect(main).not.toContain('37.400');
    expect(main).not.toContain('Créditos que todavía podés usar');
  });

  it('does not present the V1 figure as spendable before the course mode is known', async () => {
    // The V2 position is still on its way: the course may be MANAGED, where the V1 figure is the
    // accounting balance and may hold frozen rights.
    position.isLoading.set(true);
    await load(summary());
    const main = (): string =>
      (fixture.nativeElement as HTMLElement).querySelector('section.balance .main')?.textContent ??
      '';
    expect(fixture.componentInstance.availableState()).toBe('checking');
    expect(main()).toContain('Consultando…');
    // It fails without a known mode: the figure is shown, with the caveat it may hold restrictions.
    position.isLoading.set(false);
    position.error.set(new HttpErrorResponse({ status: 503 }));
    tick();
    expect(fixture.componentInstance.availableState()).toBe('unverified');
    expect(main()).not.toContain('Consultando…');
    expect(main()).toContain('puede incluir créditos restringidos');
  });

  it('keeps the V1 balance when the V2 economy is not enabled, and stops asking for it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      fixture.destroy();
      fixture = TestBed.createComponent(MyAiCreditsPageComponent);
      position.error.set(
        new HttpErrorResponse({ status: 404, error: { code: 'ROUTE_NOT_FOUND', status: 404 } }),
      );
      await load(summary());
      // A course without a V2 economy shows nothing of it: no permanent notice.
      expect(text()).not.toContain('Origen de los créditos');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('#my-credits-balance'),
      ).not.toBeNull();
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      http.expectOne(req => req.url === URL).flush(summary());
      await fixture.whenStable();
      expect(position.reload).not.toHaveBeenCalled();
      // A failure that may pass is read again on the next poll.
      position.error.set(new HttpErrorResponse({ status: 503 }));
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      http.expectOne(req => req.url === URL).flush(summary());
      await fixture.whenStable();
      expect(position.reload).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows what is left first, then what was received and used, and nothing technical', async () => {
    await load(summary());
    expect(text()).toContain('Disponibles');
    expect(text()).toContain('37.400');
    expect(text()).toContain('50.000');
    expect(text()).toContain('12.340');
    // Tokens, USD and the "checked on each request" status stay out; reserved credits are only a
    // notice, never a balance of their own.
    expect(text()).not.toContain('Reservad');
    expect(text()).not.toContain('5100');
    expect(text()).not.toMatch(/USD|US\$/);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-credit-availability'),
    ).toBeNull();
    const help = (fixture.nativeElement as HTMLElement).querySelector('app-help-hint button');
    expect(help?.getAttribute('aria-label')).toBe('Ayuda: Tus créditos de IA');
    expect(text()).not.toContain('myAiCredits.');
    // The read time follows the regional preference, like the times of the movements.
    const updated = TestBed.inject(RegionalFormatService).dateTime('2026-10-27T12:00:00Z');
    expect(text()).toContain(`Actualizado: ${updated}`);
  });

  it('says when the course does not limit by credits, without zeros of an account never opened', async () => {
    await load(
      summary(
        { budget_mode: 'OFF', initialization_status: 'UNINITIALIZED', status: 'NOT_ENFORCED' },
        {
          allocated: amount('0'),
          consumed: amount('0'),
          reserved: amount('0'),
          available: amount('0'),
        },
      ),
    );
    expect(text()).toContain('Sin límite de créditos');
    expect(text()).not.toContain('Disponibles');
  });

  it('shows the credits the teachers gave before the account opens in a course without limits', async () => {
    await load(
      summary(
        { budget_mode: 'OFF', initialization_status: 'UNINITIALIZED', status: 'NOT_ENFORCED' },
        {
          allocated: amount('80000'),
          consumed: amount('0'),
          reserved: amount('0'),
          available: amount('80000'),
        },
      ),
    );
    expect(text()).toContain('Sin límite de créditos');
    expect(text()).toContain('Disponibles');
    expect(text()).toContain('80.000');
  });

  it('warns about missing balance and about debt', async () => {
    await load(
      summary({ status: 'INSUFFICIENT_BUDGET' }, { available: amount('0'), debt: amount('1200') }),
    );
    expect(text()).toContain('Bloqueado: sin créditos');
    expect(text()).toContain('Usaste 1.200 créditos más');
    expect(text()).toContain('Pedile a tu equipo docente que te asigne más créditos');
  });

  it('tells a student without a course budget whom to ask, and stays quiet when not blocked', async () => {
    await load(summary({ status: 'PENDING_COURSE_POOL' }));
    expect(text()).toContain('Bloqueado: falta presupuesto del curso');
    expect(text()).toContain('Avisale a tu equipo docente');
    expect(text()).toContain('Podés seguir resolviendo y entregar');
  });

  it('adds no blocked help while the AI assistance is available', async () => {
    await load(summary({ status: 'INITIALIZATION_REQUIRED' }));
    expect(text()).toContain('Se activa en el primer uso');
    expect(text()).not.toContain('equipo docente');
  });

  it('shows a denial without retry and without server detail', async () => {
    tick();
    http
      .expectOne(req => req.url === URL)
      .flush({ detail: 'PRIVATE' }, { status: 403, statusText: 'Denied' });
    http
      .expectOne(req => req.url === HISTORY_URL)
      .flush({ detail: 'PRIVATE' }, { status: 403, statusText: 'Denied' });
    await fixture.whenStable();
    tick();
    expect(text()).toContain('No tenés permiso para hacer esto.');
    expect(text()).not.toContain('PRIVATE');
    expect(text()).not.toContain('Reintentar');
  });

  it('names each movement for the student, in credits, without USD or technical detail', async () => {
    await load(
      summary(),
      historyPage([
        movement('a', 'INITIAL_ALLOCATION', 'CREDIT', '50000'),
        movement('b', 'TOP_UP', 'CREDIT', '5000'),
        movement('c', 'SETTLEMENT', 'DEBIT', '120'),
        movement('d', 'RECONCILIATION', 'CREDIT', '10'),
        movement('e', 'SOMETHING_NEW', 'NONE', '0'),
      ]),
    );
    for (const label of [
      'Asignación del curso',
      'Recarga',
      'Uso de asistencia',
      'Reintegro de créditos',
      'Movimiento registrado',
    ]) {
      expect(text()).toContain(label);
    }
    expect(text()).toContain('+5.000');
    expect(text()).toContain('-120');
    expect(text()).not.toMatch(/USD|US\$|CALCULATED|Compra|Ajuste/);
  });

  it('names a correction by its direction and says why beside the time', async () => {
    await load(
      summary(),
      historyPage([
        movement('a', 'ADJUSTMENT', 'CREDIT', '140'),
        movement('b', 'ADJUSTMENT', 'DEBIT', '60'),
        movement('c', 'RECONCILIATION', 'NONE', '0'),
      ]),
    );
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.row')].map(
      row => row.textContent ?? '',
    );
    expect(rows[0]).toContain('Reintegro de créditos');
    expect(rows[0]).toContain('El uso costó menos de lo estimado');
    expect(rows[1]).toContain('Cobro adicional');
    expect(rows[1]).toContain('El uso costó más de lo estimado');
    expect(rows[2]).toContain('Costo confirmado');
    expect(rows[2]).toContain('Sin cambios en tus créditos');
  });

  it('says what each use was for, and nothing when the service recorded no feature', async () => {
    await load(
      summary(),
      historyPage([
        { ...movement('a', 'CONSUMPTION', 'DEBIT', '1850'), domain: 'tutor' },
        { ...movement('b', 'ADJUSTMENT', 'CREDIT', '140'), domain: 'agent' },
        { ...movement('c', 'CONSUMPTION', 'DEBIT', '300'), domain: 'unattributed' },
        { ...movement('d', 'TOP_UP', 'CREDIT', '5000'), domain: null },
        movement('e', 'CONSUMPTION', 'DEBIT', '90'),
      ]),
    );
    const names = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.row .name')].map(
      name => name.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(names).toEqual([
      'Uso de asistencia · Tutor',
      'Reintegro de créditos · Agente del curso',
      'Uso de asistencia',
      'Recarga',
      'Uso de asistencia',
    ]);
    expect(text()).not.toContain('Sin funcionalidad informada');
  });

  it('tells the reserved credits only while some are held, and never lists the reservations', async () => {
    await load(summary());
    expect(text()).toContain('Tenés 260 créditos reservados');
    expect(text()).toContain('No son un consumo');
    expect(text()).not.toContain('Reservas');
    const request = http.match(req => req.url === HISTORY_URL);
    expect(request).toHaveLength(0);
  });

  it('says nothing about reservations when no credits are held', async () => {
    await load(summary({}, { reserved: amount('0') }));
    expect(text()).not.toContain('reservados');
  });

  it('keeps a movement without a posted amount as no data, never as zero', async () => {
    await load(
      summary(),
      historyPage([{ ...movement('x', 'ADJUSTMENT', 'CREDIT', '0'), posted_delta: null }]),
    );
    expect(text()).toContain('Reintegro de créditos');
    expect(text()).toContain('Sin datos');
  });

  it('says each day once and keeps every movement of the day on its own line', async () => {
    const at = (occurredAt: string, id: string): Record<string, unknown> => ({
      ...movement(id, 'CONSUMPTION', 'DEBIT', '100'),
      occurred_at: occurredAt,
    });
    await load(
      summary(),
      historyPage([
        at(new Date().toISOString(), 'now'),
        at('2026-10-26T15:00:00Z', 'a'),
        at('2026-10-26T13:00:00Z', 'b'),
        at('2026-10-25T15:00:00Z', 'c'),
      ]),
    );
    const host = fixture.nativeElement as HTMLElement;
    const days = [...host.querySelectorAll('.day-label')].map(node => node.textContent?.trim());
    expect(days).toEqual(['Hoy', '26/10/2026', '25/10/2026']);
    // Nothing is added up: the two uses of the same day stay two rows.
    expect(host.querySelectorAll('.list')[1].querySelectorAll('.row')).toHaveLength(2);
  });

  /** One movement on each of these UTC days, newest first, as the service sends them. */
  function onDays(...days: string[]): Record<string, unknown>[] {
    return days.map(day => ({
      ...movement(day, 'CONSUMPTION', 'DEBIT', '100'),
      occurred_at: `${day}T15:00:00Z`,
    }));
  }
  function dayLabels(): (string | undefined)[] {
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.day-label')].map(node =>
      node.textContent?.trim(),
    );
  }

  it('shows the three most recent days and leaves older ones to the date search', async () => {
    await load(
      summary(),
      historyPage(onDays('2026-10-26', '2026-10-25', '2026-10-24', '2026-10-20'), {
        next_cursor: 'older',
      }),
    );
    expect(dayLabels()).toEqual(['26/10/2026', '25/10/2026', '24/10/2026']);
    expect(text()).not.toContain('20/10/2026');
    // The filter bar sits above the list, as the UI standard asks.
    const host = fixture.nativeElement as HTMLElement;
    const bar = host.querySelector('app-list-filter-bar')!;
    expect(bar.compareDocumentPosition(host.querySelector('.list')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // The recent days are complete, so the next page is not offered: older ones come by date.
    expect(text()).not.toContain('Ver más');
  });

  it('asks the history for the chosen days and can go back to the recent ones', async () => {
    await load(
      summary(),
      historyPage(onDays('2026-10-26', '2026-10-25', '2026-10-24', '2026-10-20')),
    );
    const page = fixture.componentInstance;
    page.setRangeDay('from', '2026-10-01');
    page.setRangeDay('to', '2026-10-21');
    await pause();
    const ranged = http.expectOne(req => req.url === HISTORY_URL);
    expect(ranged.request.params.get('from')).toBe('2026-10-01');
    expect(ranged.request.params.get('to')).toBe('2026-10-21');
    ranged.flush(historyPage(onDays('2026-10-20', '2026-10-15', '2026-10-10', '2026-10-05')));
    await fixture.whenStable();
    tick();
    // Within a range every day shows, not only three, and the bar offers to clear it.
    expect(dayLabels()).toEqual(['20/10/2026', '15/10/2026', '10/10/2026', '05/10/2026']);
    expect(text()).toContain('(1)');

    page.clearRange();
    tick();
    const recent = http.expectOne(req => req.url === HISTORY_URL);
    expect(recent.request.params.has('from')).toBe(false);
    recent.flush(historyPage(onDays('2026-10-26')));
    await fixture.whenStable();
    tick();
    expect(dayLabels()).toEqual(['26/10/2026']);
  });

  it('opens Until on today with the recent days, and asks up to today once Since is typed', async () => {
    await load(
      summary(),
      historyPage(onDays('2026-10-26', '2026-10-25', '2026-10-24', '2026-10-20')),
    );
    const page = fixture.componentInstance;
    const [from, to] = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        'input[type="date"]',
      ),
    ];
    expect(from.value).toBe('');
    expect(to.value).toBe(todayDateValue());
    // The default is not a filter: the recent days stay, with nothing to clear.
    expect(dayLabels()).toEqual(['26/10/2026', '25/10/2026', '24/10/2026']);
    expect(text()).not.toContain('(1)');

    page.setRangeDay('from', '2026-10-01');
    await pause();
    const ranged = http.expectOne(req => req.url === HISTORY_URL);
    expect(ranged.request.params.get('from')).toBe('2026-10-01');
    expect(ranged.request.params.get('to')).toBe(todayDateValue());
    ranged.flush(historyPage(onDays('2026-10-20')));
    await fixture.whenStable();

    // Emptying Since again goes back to the recent days, Until still on today.
    page.setRangeDay('from', '');
    await pause();
    const recent = http.expectOne(req => req.url === HISTORY_URL);
    expect(recent.request.params.has('from')).toBe(false);
    expect(recent.request.params.has('to')).toBe(false);
    recent.flush(historyPage(onDays('2026-10-26')));
    await fixture.whenStable();
    page.clearRange();
    expect(page.context.to()).toBe(todayDateValue());
  });

  it('waits for both days without an error, and asks for nothing while the range is wrong', async () => {
    await load(
      summary(),
      historyPage(onDays('2026-10-26', '2026-10-25', '2026-10-24', '2026-10-20')),
    );
    const page = fixture.componentInstance;
    page.setRangeDay('to', '2026-10-01');
    await pause();
    // Half a range is someone still typing, not a mistake.
    expect(page.context.rangeError()).toBe(false);
    page.setRangeDay('from', '2026-10-21');
    await pause();
    expect(page.context.rangeError()).toBe(true);
    expect(http.match(req => req.url === HISTORY_URL)).toHaveLength(0);
  });

  it('keeps the focus where the student types, and says nothing until typing pauses', async () => {
    await load(summary(), historyPage(onDays('2026-10-26')));
    const page = fixture.componentInstance;
    const [from] = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        'input[type="date"]',
      ),
    ];
    page.setRangeDay('to', '2026-11-01');
    from.focus();
    // Each digit of a year already makes a date. While they come, no error is said (it would be
    // spoken on every digit) and the next digits still reach the same field.
    for (const year of ['0002', '0020', '0202', '2026']) {
      page.setRangeDay('from', `${year}-10-25`);
      tick();
      expect(page.context.rangeError()).toBe(false);
      expect(document.activeElement).toBe(from);
    }
    await pause();
    expect(page.context.rangeError()).toBe(false);
    expect(document.activeElement).toBe(from);
    http.expectOne(req => req.url === HISTORY_URL && req.params.get('from') === '2026-10-25');
  });

  it('asks the history once per pause, not once per digit of a complete date', async () => {
    await load(summary(), historyPage(onDays('2026-10-26')));
    const page = fixture.componentInstance;
    page.setRangeDay('from', '2026-10-25');
    page.setRangeDay('to', '2026-11-01');
    await pause();
    http.expectOne(req => req.url === HISTORY_URL).flush(historyPage(onDays('2026-10-26')));
    await fixture.whenStable();
    // Changing the day of a complete date: "2", then "21". Each digit is a valid range.
    page.setRangeDay('from', '2026-10-02');
    tick();
    page.setRangeDay('from', '2026-10-21');
    tick();
    expect(http.match(req => req.url === HISTORY_URL)).toHaveLength(0);
    await pause();
    const requests = http.match(req => req.url === HISTORY_URL);
    expect(requests.map(req => req.request.params.get('from'))).toEqual(['2026-10-21']);
  });

  it('loads the next page with its cursor and keeps what was already shown', async () => {
    await load(
      summary(),
      historyPage([movement('a', 'TOP_UP', 'CREDIT', '5000')], { next_cursor: 'opaque' }),
    );
    const more = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(node =>
      node.textContent?.includes('Ver más'),
    );
    more!.click();
    tick();
    const next = http.expectOne(req => req.url === HISTORY_URL);
    expect(next.request.params.get('cursor')).toBe('opaque');
    next.flush(historyPage([movement('b', 'CONSUMPTION', 'DEBIT', '120')]));
    await fixture.whenStable();
    tick();
    expect(text()).toContain('Recarga');
    expect(text()).toContain('Uso de asistencia');
    expect(text()).not.toContain('Ver más');
    // The button is gone with the last page: the focus lands on the first movement it brought,
    // not on the top of the page.
    await fixture.whenStable();
    expect((document.activeElement as HTMLElement | null)?.dataset['movement']).toBe('b');
  });

  it('keeps a history refresh asked for while "Ver más" loads, and does it once that page arrives', async () => {
    await load(
      summary(),
      historyPage([movement('a', 'TOP_UP', 'CREDIT', '5000')], { next_cursor: 'opaque' }),
    );
    fixture.componentInstance.loadMore();
    tick();
    const older = http.expectOne(
      req => req.url === HISTORY_URL && req.params.get('cursor') === 'opaque',
    );
    // The balance moves while the older page is still on its way.
    fixture.componentInstance.summary.reload();
    tick();
    http
      .expectOne(req => req.url === URL)
      .flush(summary({}, { consumed: amount('12640'), available: amount('37100') }));
    await next();
    // Nothing is lost: the refresh waits for the running read instead of being dropped.
    http.expectNone(req => req.url === HISTORY_URL && !req.params.has('cursor'));
    older.flush(historyPage([movement('b', 'TOP_UP', 'CREDIT', '100')]));
    await next();
    const fresh = http.expectOne(req => req.url === HISTORY_URL && !req.params.has('cursor'));
    fresh.flush(
      historyPage([
        movement('c', 'CONSUMPTION', 'DEBIT', '300'),
        movement('a', 'TOP_UP', 'CREDIT', '5000'),
      ]),
    );
    await fixture.whenStable();
    tick();
    expect(text()).toContain('37.100');
    expect(text()).toContain('Uso de asistencia');
  });

  it('tells a failed history apart from the balance, which stays on screen', async () => {
    tick();
    http.expectOne(req => req.url === URL).flush(summary());
    http
      .expectOne(req => req.url === HISTORY_URL)
      .flush({ detail: 'PRIVATE' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    tick();
    expect(text()).toContain('37.400');
    expect(text()).toContain('Reintentar');
    expect(text()).not.toContain('PRIVATE');
  });

  it('keeps the last balance when a refresh fails, and updates it once a retry answers', async () => {
    await load(summary());
    fixture.componentInstance.summary.reload();
    tick();
    http
      .expectOne(req => req.url === URL)
      .flush({ detail: 'PRIVATE' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    tick();
    // A failed refresh is not an empty account: the balance stays, with what happened beside it.
    expect(text()).toContain('37.400');
    expect(text()).toContain('No pudimos actualizar los créditos');
    expect(text()).not.toContain('PRIVATE');
    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      button => button.textContent?.includes('Reintentar'),
    );
    retry!.click();
    tick();
    http.expectOne(req => req.url === URL).flush(summary({}, { available: amount('30000') }));
    await next();
    // Another balance than the one kept: the history is read again too.
    http.expectOne(req => req.url === HISTORY_URL).flush(historyPage());
    await fixture.whenStable();
    tick();
    expect(text()).toContain('30.000');
    expect(text()).not.toContain('No pudimos actualizar los créditos');
  });

  it('reads the balance again on its own every poll, silently', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      fixture.destroy();
      fixture = TestBed.createComponent(MyAiCreditsPageComponent);
      await load(summary());
      http.expectNone(req => req.url === URL);
      vi.advanceTimersByTime(COURSE_CREDITS_POLL_MS);
      tick();
      http.expectOne(req => req.url === URL).flush(summary());
      await fixture.whenStable();
      tick();
      // Same balance: the history is not asked for, and nothing on screen says a read happened.
      http.expectNone(req => req.url === HISTORY_URL);
      expect(text()).toContain('37.400');
      expect(text()).not.toContain('Cargando');
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the history again when an automatic refresh brings another balance, not otherwise', async () => {
    await load(summary(), historyPage([movement('a', 'TOP_UP', 'CREDIT', '5000')]));
    // Everything updates on its own: there is nothing to press.
    expect(text()).not.toContain('Actualizar datos');
    fixture.componentInstance.summary.reload();
    tick();
    http.expectOne(req => req.url === URL).flush(summary());
    await fixture.whenStable();
    tick();
    http.expectNone(req => req.url === HISTORY_URL);
    fixture.componentInstance.summary.reload();
    tick();
    http
      .expectOne(req => req.url === URL)
      .flush(summary({}, { consumed: amount('12640'), available: amount('37100') }));
    await next();
    const history = http.expectOne(req => req.url === HISTORY_URL);
    expect(history.request.params.has('cursor')).toBe(false);
    // The first page replaces the list: the new use comes first and nothing is repeated.
    history.flush(
      historyPage([
        movement('c', 'CONSUMPTION', 'DEBIT', '300'),
        movement('a', 'TOP_UP', 'CREDIT', '5000'),
      ]),
    );
    await fixture.whenStable();
    tick();
    expect(text()).toContain('37.100');
    expect(text()).toContain('Uso de asistencia');
    expect(text().split('Recarga')).toHaveLength(2);
  });

  it('says the balance may still change while some uses are not settled', async () => {
    const pending = summary();
    pending['financial_quality'] = {
      ...(pending['financial_quality'] as Record<string, unknown>),
      pending_attempts: 1,
    };
    await load(pending);
    expect(text()).toContain('todavía se están confirmando');
  });

  it('says nothing about unsettled uses when every use is settled', async () => {
    await load(summary());
    expect(text()).not.toContain('todavía se están confirmando');
  });

  it('never offers the kept balance of another course when the new one fails', async () => {
    await load(summary());
    params.next(convertToParamMap({ cohortId: OTHER }));
    tick();
    http
      .expectOne(req => req.url === URL && req.params.get('course_cohort_id') === OTHER)
      .flush({ detail: 'PRIVATE' }, { status: 503, statusText: 'Unavailable' });
    http
      .expectOne(req => req.url === HISTORY_URL && req.params.get('course_cohort_id') === OTHER)
      .flush(historyPage([], { course_cohort_id: OTHER }));
    await fixture.whenStable();
    tick();
    expect(text()).not.toContain('37.400');
    expect(text()).not.toContain('No pudimos actualizar los créditos');
    expect(text()).toContain('Reintentar');
  });

  it('hides the last balance once access is denied', async () => {
    await load(summary());
    fixture.componentInstance.summary.reload();
    tick();
    http
      .expectOne(req => req.url === URL)
      .flush({ detail: 'PRIVATE' }, { status: 403, statusText: 'Denied' });
    await fixture.whenStable();
    tick();
    expect(text()).not.toContain('37.400');
    expect(text()).toContain('No tenés permiso para hacer esto.');
    expect(text()).not.toContain('Reintentar');
  });

  it('never shows the balance or the history of the previous course after a change', async () => {
    await load(summary(), historyPage([movement('a', 'TOP_UP', 'CREDIT', '5000')]));
    expect(text()).toContain('37.400');
    params.next(convertToParamMap({ cohortId: OTHER }));
    tick();
    expect(text()).not.toContain('37.400');
    expect(text()).not.toContain('Recarga');
    http
      .expectOne(req => req.url === URL && req.params.get('course_cohort_id') === OTHER)
      .flush({ ...summary(), course_cohort_id: OTHER });
    http
      .expectOne(req => req.url === HISTORY_URL && req.params.get('course_cohort_id') === OTHER)
      .flush(historyPage([], { course_cohort_id: OTHER }));
    await fixture.whenStable();
    tick();
    expect(text()).toContain('Todavía no hay movimientos.');
  });
});
