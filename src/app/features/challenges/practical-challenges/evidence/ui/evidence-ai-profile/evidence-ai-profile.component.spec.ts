import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { EvidenceAiProfileComponent } from './evidence-ai-profile.component';

/** The profile of contract aiu-v1, as the backend sends it (snake_case). */
const PROFILE = {
  attempt_id: 'a1',
  ai_policy: 'ASSISTED',
  profile_version: 'aiu-v1',
  computed_at: '2026-11-12T10:00:00Z',
  available: true,
  indicators: {
    prompts_total: 6,
    turns_total: 4,
    before_first_prompt: { minutes: 1.5, own_edits: 0, own_runs: 0 },
    turns_with_prior_own_activity_ratio: 0.25,
    intents: {
      asks_solution: 4,
      asks_how_to: 1,
      asks_explanation: 1,
      asks_debug: 0,
      off_topic: 0,
      other: 0,
    },
    prompt_quality: {
      avg_chars: 120,
      with_error_or_trace_ratio: 0.1,
      with_code_reference_ratio: 0.2,
      with_context_ratio: 0.3,
      plan_like_prompts: 1,
    },
    iteration: { cycles: 1, re_asks: 2, answers_without_followup: 3 },
    ownership: {
      final_code_ai_similarity: 0.62,
      code_origin: {
        human_lines: 40,
        agent_applied_lines: 30,
        agent_applied_then_edited_lines: 5,
        ai_pasted_lines: 25,
        unknown_lines: 0,
      },
      agent_changes: {
        proposed: 7,
        accepted: 6,
        modified: 1,
        rejected: 0,
        reverted: 0,
        edited_after: 2,
      },
    },
    verification: { ai_changes_followed_by_own_run_ratio: 0.17, tests_improved_after_own_edits: 0 },
    limits: { policy_denials: 1, solution_requests: 4, guard_actions: 2 },
  },
  patterns: [
    { code: 'TRIAL_AND_ERROR', strength: 0.4, turn_ids: ['turn-2'] },
    { code: 'FULL_DELEGATION', strength: 0.82, turn_ids: ['turn-1', 'turn-3'] },
  ],
  feedback: [
    {
      code: 'ASKED_FOR_FULL_SOLUTION',
      kind: 'IMPROVE',
      params: { count: 4, total: 6 },
      turn_ids: ['turn-1'],
    },
    { code: 'GAVE_CONTEXT', kind: 'STRENGTH', params: {}, turn_ids: [] },
    { code: 'SOME_FUTURE_CODE', kind: 'IMPROVE', params: {}, turn_ids: [] },
  ],
};

describe('EvidenceAiProfileComponent', () => {
  let fixture: ComponentFixture<EvidenceAiProfileComponent>;
  let http: HttpTestingController;
  const profileUrl = '/api/practical-challenge/assessment/attempts/a1/evidence/ai-usage/profile';

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      TestBed.tick();
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
      ],
    });
    fixture = TestBed.createComponent(EvidenceAiProfileComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('attemptId', 'a1');
  });
  afterEach(() => {
    try {
      http.verify({ ignoreCancelled: true });
    } finally {
      fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const answer = async (
    body: object,
    init?: { status: number; statusText: string },
  ): Promise<HTMLElement> => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(profileUrl).flush(body, init);
    await settle();
    return root();
  };

  it('lists the patterns in one line, the strongest first, with their meaning behind the info', async () => {
    await answer(PROFILE);

    const line = root().querySelector('[data-testid="ai-verdict"]');
    const badges = Array.from(line?.querySelectorAll('[data-pattern]') ?? []);
    expect(badges.map(badge => badge.getAttribute('data-pattern'))).toEqual([
      'FULL_DELEGATION',
      'TRIAL_AND_ERROR',
    ]);
    expect(badges[0].textContent).toContain('Delegación total · 82 %');
    expect(badges[0].getAttribute('data-main')).toBe('true');
    expect(badges[1].textContent).toContain('Prueba y error · 40 %');
    expect(fixture.componentInstance.explanations()).toContain('resolviera la consigna');
    expect(line?.querySelector('[role="progressbar"]')).toBeNull();
    expect(root().querySelector('generic-disclosure')).toBeNull();
  });

  it('paints the four key metrics with their state', async () => {
    await answer(PROFILE);

    const state = (key: string): string | null =>
      root().querySelector(`[data-metric="${key}"]`)?.getAttribute('data-state') ?? null;
    expect(state('ownCode')).toBe('warning');
    expect(state('verified')).toBe('critical');
    expect(state('solution')).toBe('critical');
    expect(state('tried')).toBe('critical');
    const text = root().querySelector('[data-testid="ai-metrics"]')?.textContent ?? '';
    expect(text).toContain('40 %');
    expect(text).toContain('17 %');
    expect(text).toContain('4 de 6');
    expect(text).toContain('1.5 min');
  });

  it('never paints a low share of own code as critical nor the accepted agent changes as danger', async () => {
    const indicators = PROFILE.indicators;
    await answer({
      ...PROFILE,
      indicators: {
        ...indicators,
        ownership: {
          ...indicators.ownership,
          code_origin: {
            human_lines: 2,
            agent_applied_lines: 98,
            agent_applied_then_edited_lines: 0,
            ai_pasted_lines: 0,
            unknown_lines: 0,
          },
        },
      },
    });

    const tile = root().querySelector('[data-metric="ownCode"]');
    expect(tile?.textContent).toContain('2 %');
    expect(tile?.getAttribute('data-state')).toBe('warning');
    const accepted = root().querySelector('app-evidence-ai-breakdown [data-part="accepted"]');
    expect(accepted?.outerHTML ?? '').not.toContain('danger');
  });

  it('draws the intents and the agent changes as stacked bars, without the empty parts', async () => {
    await answer(PROFILE);

    const bars = root().querySelectorAll('[data-testid="ai-breakdowns"] app-evidence-ai-breakdown');
    expect(bars.length).toBe(2);
    const intents = Array.from(bars[0].querySelectorAll('[data-part]'), el =>
      el.getAttribute('data-part'),
    );
    expect(intents).toEqual(['asksSolution', 'asksHowTo', 'asksExplanation']);
    const changes = Array.from(bars[1].querySelectorAll('[data-part]'), el =>
      el.getAttribute('data-part'),
    );
    expect(changes).toEqual(['accepted', 'modified']);
    expect(bars[0].querySelector('[role="img"]')).not.toBeNull();
  });

  it('gives every segment of both bars a focusable tooltip text and a legend swatch', async () => {
    await answer(PROFILE);

    const bars = root().querySelectorAll('[data-testid="ai-breakdowns"] app-evidence-ai-breakdown');
    const tips = (bar: Element): (string | null)[] =>
      Array.from(bar.querySelectorAll('.segment'), el => el.getAttribute('aria-label'));
    expect(tips(bars[0])).toEqual([
      'Solución: 4 (67 %)',
      'Cómo hacerlo: 1 (17 %)',
      'Explicación: 1 (17 %)',
    ]);
    expect(tips(bars[1])).toEqual(['Aceptados: 6 (86 %)', 'Modificados: 1 (14 %)']);
    expect(bars[0].querySelector('.segment')?.getAttribute('tabindex')).toBe('0');
    const swatch = bars[0].querySelector('[data-part="asksSolution"] app-evidence-swatch');
    expect(swatch?.classList.contains('tone-danger')).toBe(true);
    expect(bars[1].querySelectorAll('app-evidence-swatch').length).toBe(2);
  });

  it('hides the agent changes bar when the agent proposed nothing', async () => {
    const indicators = PROFILE.indicators;
    await answer({
      ...PROFILE,
      indicators: {
        ...indicators,
        ownership: {
          ...indicators.ownership,
          agent_changes: { proposed: 0, accepted: 0, modified: 0, rejected: 0, reverted: 0 },
        },
      },
    });

    expect(root().querySelectorAll('app-evidence-ai-breakdown [data-part="accepted"]').length).toBe(
      0,
    );
    expect(root().querySelectorAll('[data-testid="ai-breakdowns"] section').length).toBe(1);
  });

  it('renders the feedback in the teacher wording, and an unknown code verbatim', async () => {
    await answer(PROFILE);

    const improvements = root().querySelector('[data-testid="ai-improvements"]')?.textContent ?? '';
    expect(improvements).toContain('4 de 6 pedidos buscaban la solución completa.');
    expect(improvements).toContain('SOME_FUTURE_CODE');
    expect(root().querySelector('[data-testid="ai-strengths"]')?.textContent).toContain(
      'Incluyó contexto en sus pedidos',
    );
  });

  it('is hidden when the backend answers 404', async () => {
    await answer({}, { status: 404, statusText: 'Not Found' });

    expect(root().querySelector('[data-testid="ai-profile"]')).toBeNull();
    expect(root().querySelector('[data-testid="ai-profile-error"]')).toBeNull();
  });

  it('is hidden when the profile is not available', async () => {
    await answer({ ...PROFILE, available: false });

    expect(root().querySelector('[data-testid="ai-profile"]')).toBeNull();
  });

  it('offers a retry on a failure other than 404', async () => {
    await answer({}, { status: 500, statusText: 'Server Error' });

    expect(root().querySelector('[data-testid="ai-profile-error"]')).not.toBeNull();
    expect(root().querySelector('[data-testid="ai-profile"]')).toBeNull();
  });
});
