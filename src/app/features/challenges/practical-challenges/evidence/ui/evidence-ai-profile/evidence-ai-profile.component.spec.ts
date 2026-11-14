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

const TURN = {
  turn_id: 'turn-1',
  started_at: '2026-11-09T12:00:00Z',
  reason: 'end',
  steps: [
    {
      step_id: 's1',
      at: '2026-11-09T12:00:04Z',
      intent_label: 'asks_solution',
      tool_calls: [{ tool_call_id: 'c1', tool_name: 'apply_patch', path: 'src/Main.java' }],
    },
  ],
};

describe('EvidenceAiProfileComponent', () => {
  let fixture: ComponentFixture<EvidenceAiProfileComponent>;
  let http: HttpTestingController;
  const profileUrl = '/api/practical-challenge/assessment/attempts/a1/evidence/ai-usage/profile';
  const turnUrl = '/api/practical-challenge/assessment/attempts/a1/evidence/ai-turns/turn-1';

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
    fixture.componentRef.setInput('turns', [
      { turnId: 'turn-1', startedAt: '2026-11-09T12:00:00Z', steps: 3, reason: 'end' },
    ]);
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

  it('shows the strongest pattern as the verdict and the others as chips', async () => {
    await answer(PROFILE);

    const verdict = root().querySelector('[data-testid="ai-verdict"]');
    expect(verdict?.querySelector('[data-testid="ai-verdict-title"]')?.textContent).toContain(
      'Delegación total',
    );
    expect(verdict?.querySelector('[data-testid="ai-verdict-why"]')?.textContent).toContain(
      'resolviera la consigna',
    );
    expect(verdict?.querySelector('[data-testid="ai-verdict-strength"]')?.textContent).toContain(
      '82 %',
    );
    expect(verdict?.querySelector('[role="progressbar"]')?.getAttribute('aria-label')).toContain(
      '82',
    );
    const chips = Array.from(root().querySelectorAll('[data-testid="ai-patterns"] li'));
    expect(chips.length).toBe(1);
    expect(chips[0].textContent).toContain('Prueba y error');
    expect(chips[0].textContent).toContain('40 %');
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

  it('keeps the detail collapsed and leaves out the zeros', async () => {
    await answer(PROFILE);

    const text = root().querySelector('[data-testid="ai-detail"]')?.textContent ?? '';
    expect(text).toContain('Ver detalle');
    expect(text).toContain('Respuestas recortadas por el filtro');
    expect(text).toContain('Repreguntas');
    expect(text).not.toContain('Veces que mejoraron los tests');
    expect(text).not.toContain('Cambios revertidos');
    const keys = Array.from(root().querySelectorAll('[data-group]'), el =>
      el.getAttribute('data-group'),
    );
    expect(keys).toEqual(['beforeAsking', 'quality', 'iteration', 'ownership', 'limits']);
  });

  it('says there is no data when every detail indicator is zero', async () => {
    await answer({
      ...PROFILE,
      indicators: { prompts_total: 2, intents: { asks_solution: 1 } },
    });

    expect(root().querySelector('[data-testid="ai-detail-empty"]')?.textContent).toContain(
      'Sin datos',
    );
    expect(root().querySelector('[data-group]')).toBeNull();
  });

  it('lists the turns of a pattern on click and opens the reconstruction of one', async () => {
    await answer(PROFILE);
    expect(root().querySelector('[data-testid="ai-pattern-turns"]')).toBeNull();

    root().querySelector<HTMLElement>('[data-pattern="FULL_DELEGATION"]')?.click();
    await settle();

    const turns = root().querySelectorAll('[data-testid="ai-pattern-turns"] [data-turn]');
    expect(Array.from(turns, el => el.getAttribute('data-turn'))).toEqual(['turn-1', 'turn-3']);
    // turn-1 se nombra por su hora; turn-3 no está en la lista de uso y usa un id corto.
    expect(turns[0].textContent).toContain('2026-11-09T12:00:00Z');
    expect(turns[1].textContent).toContain('turn-3');

    root().querySelector<HTMLElement>('[data-turn="turn-1"]')?.click();
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(turnUrl).flush(TURN);
    await settle();

    expect(root().querySelector('app-evidence-ai-turn')?.textContent).toContain('Editó');
  });

  it('clicking the selected pattern again closes its turns', async () => {
    await answer(PROFILE);

    root().querySelector<HTMLElement>('[data-pattern="TRIAL_AND_ERROR"]')?.click();
    await settle();
    expect(root().querySelector('[data-testid="ai-pattern-turns"]')).not.toBeNull();

    root().querySelector<HTMLElement>('[data-pattern="TRIAL_AND_ERROR"]')?.click();
    await settle();
    expect(root().querySelector('[data-testid="ai-pattern-turns"]')).toBeNull();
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
