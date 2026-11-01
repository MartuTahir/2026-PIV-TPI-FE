import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { MyAiCreditsPageComponent } from './my-ai-credits-page.component';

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

  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({ cohortId: COHORT }));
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

  it('shows what is left first, then what was received and used, and nothing technical', async () => {
    await load(summary());
    expect(text()).toContain('Disponibles');
    expect(text()).toContain('37.400');
    expect(text()).toContain('50.000');
    expect(text()).toContain('12.340');
    // Reserved credits, tokens, USD and the "checked on each request" status stay out.
    expect(text()).not.toContain('Reservad');
    expect(text()).not.toContain('5100');
    expect(text()).not.toMatch(/USD|US\$/);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-credit-availability'),
    ).toBeNull();
    const help = (fixture.nativeElement as HTMLElement).querySelector('app-help-hint button');
    expect(help?.getAttribute('aria-label')).toBe('Ayuda: Tus créditos de IA');
    expect(text()).not.toContain('myAiCredits.');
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

  it('warns about missing balance and about debt', async () => {
    await load(
      summary({ status: 'INSUFFICIENT_BUDGET' }, { available: amount('0'), debt: amount('1200') }),
    );
    expect(text()).toContain('Bloqueado: sin créditos');
    expect(text()).toContain('Usaste 1.200 créditos más');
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
      'Ajuste',
      'Movimiento registrado',
    ]) {
      expect(text()).toContain(label);
    }
    expect(text()).toContain('+5.000');
    expect(text()).toContain('-120');
    expect(text()).not.toMatch(/USD|US\$|CALCULATED|Compra/);
  });

  it('keeps an unknown release apart from zero in the reservations', async () => {
    await load(summary());
    fixture.componentInstance.setView('RESERVATIONS');
    tick();
    const request = http.expectOne(req => req.url === HISTORY_URL);
    expect(request.request.params.get('view')).toBe('RESERVATIONS');
    request.flush(
      historyPage(
        [
          {
            ...movement('r', 'REQUEST_ENVELOPE', 'NOT_POSTED', '0'),
            posted_delta: null,
            reservation: {
              original: amount('300'),
              current_held: amount('0'),
              released_amount: null,
              closed_at: null,
              coverage: 'PARTIAL',
              state: 'CLOSED',
            },
          },
        ],
        { view: 'RESERVATIONS' },
      ),
    );
    await fixture.whenStable();
    tick();
    expect(text()).toContain('No es un consumo');
    expect(text()).toContain('Reserva');
    expect(text()).toContain('Reservados');
    expect(text()).toContain('Liberados');
    expect(text()).toContain('Sin datos');
    expect(text()).not.toContain('Reserva sin cargo contabilizado');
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
    expect(text()).toContain('Todavía no hay registros en esta vista.');
  });
});
