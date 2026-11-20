import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { EvidenceAiUsageComponent } from './evidence-ai-usage.component';

/** The example of contract 09, as the backend sends it (snake_case). */
const USAGE = {
  attempt_id: '3f2c1d7e-0000-4000-8000-000000000001',
  ai_policy: 'ASSISTED',
  attempt_mode: 'PRACTICE',
  messages_by_profile: { tutor: 0, ask: 14, agent: 0 },
  steps: 14,
  prompt_tokens: 11200,
  completion_tokens: 2300,
  asks_solution_ratio: 0.21,
  interleaving: {
    requests_followed_by_edit: 9,
    requests_followed_by_run: 6,
    requests_without_activity: 3,
  },
  re_asks: 2,
  policy_denials: 1,
  code_origin_breakdown: {
    human_lines: 140,
    agent_applied_lines: 0,
    agent_applied_then_edited_lines: 0,
    ai_pasted_lines: 12,
    unknown_lines: 3,
  },
  final_code_ai_similarity: 0.18,
  turns: [{ turn_id: 'turn-1', started_at: '2026-11-09T12:00:00Z', steps: 3, reason: 'end' }],
};

describe('EvidenceAiUsageComponent', () => {
  let fixture: ComponentFixture<EvidenceAiUsageComponent>;
  let http: HttpTestingController;
  const usageUrl = '/api/practical-challenge/assessment/attempts/a1/evidence/ai-usage';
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
    fixture = TestBed.createComponent(EvidenceAiUsageComponent);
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

  const answer = async (body: object): Promise<HTMLElement> => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(usageUrl).flush(body);
    await settle();
    // The profile is asked for once there is activity; here it does not exist (404) and stays hidden.
    http.match(profileUrl).forEach(req => req.flush({}, { status: 404, statusText: 'Not Found' }));
    await settle();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders the contract 09 example: policy, mode and what the AI spent, first', async () => {
    const root = await answer(USAGE);

    expect(root.querySelector('[data-testid="ai-policy"]')?.textContent).toContain('Asistido');
    expect(root.querySelector('[data-testid="attempt-mode"]')?.textContent).toContain('Práctica');
    expect(root.querySelector('[data-testid="ai-messages"]')?.textContent).toContain('Consulta 14');
    expect(root.querySelector('[data-testid="ai-steps"]')?.textContent).toContain('14');
    const tokens = root.querySelector('[data-testid="ai-tokens"]')?.textContent ?? '';
    expect(tokens).toMatch(/13[.,]?500/);
    expect(tokens).toMatch(/Entrada 11[.,]?200/);
    expect(root.textContent).toContain('rechazó 1 pedidos');
  });

  it('leaves out the conversation indicators', async () => {
    const root = await answer(USAGE);

    expect(root.querySelector('generic-data-list')).toBeNull();
    expect(root.textContent).not.toContain('Repreguntas');
  });

  it('shows turns used against the allowed ones, and the steps of the budget once', async () => {
    const root = await answer({
      ...USAGE,
      ai_budget: { turns_used: 3, turns_max: 5, steps_used: 120 },
    });

    expect(root.querySelector('[data-testid="ai-budget-turns"]')?.textContent).toMatch(/3\s*\/ 5/);
    expect(root.querySelector('[data-testid="ai-steps"]')?.textContent).toContain('120');
    expect(root.querySelectorAll('[data-testid="ai-steps"]').length).toBe(1);
  });

  it('shows only the turns used when they are unlimited', async () => {
    const root = await answer({
      ...USAGE,
      ai_budget: { turns_used: 3, turns_max: null, steps_used: 120 },
    });

    const turns = root.querySelector('[data-testid="ai-budget-turns"]');
    expect(turns?.textContent).toContain('3');
    expect(turns?.querySelector('.tpi-of')).toBeNull();
  });

  it('shows no budget stats without ai_budget', async () => {
    const root = await answer(USAGE);

    expect(root.querySelector('[data-testid="ai-budget-turns"]')).toBeNull();
    expect(root.querySelector('[data-testid="ai-steps"]')?.textContent).toContain('14');
  });

  it('draws the code origin as a stacked bar with the lines of each origin', async () => {
    const root = await answer(USAGE);

    expect(root.querySelector('app-evidence-stacked-bar')).not.toBeNull();
    const legend = Array.from(root.querySelectorAll('.usage__legend li'), li => li.textContent);
    expect(legend.length).toBe(3);
    expect(legend[0]).toContain('140 líneas (90 %)');
    expect(legend[1]).toContain('12 líneas (8 %)');
  });

  it('gives each origin segment a focusable tooltip text and its legend a colour swatch', async () => {
    const root = await answer(USAGE);

    const tips = Array.from(root.querySelectorAll('.usage__origin .segment'), el => ({
      tip: el.getAttribute('aria-label'),
      tabindex: el.getAttribute('tabindex'),
    }));
    expect(tips).toEqual([
      { tip: 'Escritas a mano: 140 líneas (90 %)', tabindex: '0' },
      { tip: 'Pegadas desde la IA: 12 líneas (8 %)', tabindex: '0' },
      { tip: 'Sin determinar: 3 líneas (2 %)', tabindex: '0' },
    ]);
    const swatchTones = Array.from(
      root.querySelectorAll('.usage__legend app-evidence-swatch'),
      el => Array.from(el.classList).find(name => name.startsWith('tone-')),
    );
    expect(swatchTones).toEqual(['tone-success', 'tone-secondary', 'tone-neutral']);
    const segmentTones = Array.from(root.querySelectorAll('.usage__origin .segment'), el =>
      Array.from(el.classList).find(name => name.startsWith('tone-')),
    );
    expect(segmentTones).toEqual(swatchTones);
  });

  it('puts the legend before the bar and leaves out the origins without lines', async () => {
    const root = await answer(USAGE);

    const section = root.querySelector('.usage__origin')!;
    const legend = section.querySelector('.usage__legend')!;
    const bar = section.querySelector('app-evidence-stacked-bar')!;
    expect(legend.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section.querySelector('[data-origin="agentApplied"]')).toBeNull();
    expect(section.querySelector('[data-origin="agentAppliedThenEdited"]')).toBeNull();
    expect(section.querySelector('[data-origin="human"]')).not.toBeNull();
  });

  it('shows a policy it does not know as the backend sent it', async () => {
    const root = await answer({ ...USAGE, ai_policy: 'FUTURE_POLICY' });

    expect(root.querySelector('[data-testid="ai-policy"]')?.textContent).toContain('FUTURE_POLICY');
  });

  it('says there was no AI activity when everything is empty or null', async () => {
    const root = await answer({
      attempt_id: 'a1',
      ai_policy: 'NONE',
      messages_by_profile: null,
      turns: [],
    });

    expect(root.textContent).toContain('Sin actividad de IA');
    expect(root.querySelector('app-evidence-stacked-bar')).toBeNull();
  });

  it('does not list the turns: each one is a row of the timeline with its conversation', async () => {
    const root = await answer(USAGE);

    expect(root.querySelector('.usage__turns')).toBeNull();
    expect(root.querySelector('app-evidence-ai-turn')).toBeNull();
  });

  it('offers a retry when the read fails', async () => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(usageUrl).flush({}, { status: 500, statusText: 'Server Error' });
    await settle();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No se pudo cargar el uso de IA',
    );
  });
});
