import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { of } from 'rxjs';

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

describe('MyAiCreditsPageComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<MyAiCreditsPageComponent>>;
  let http: HttpTestingController;

  beforeEach(async () => {
    const part = {
      paramMap: of(convertToParamMap({ cohortId: COHORT })),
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
  async function load(body: Record<string, unknown>): Promise<void> {
    tick();
    http.expectOne(req => req.url === URL).flush(body);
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
    await fixture.whenStable();
    tick();
    expect(text()).toContain('No tenés permiso para hacer esto.');
    expect(text()).not.toContain('PRIVATE');
    expect(text()).not.toContain('Reintentar');
  });
});
