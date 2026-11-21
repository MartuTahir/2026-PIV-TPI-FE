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

const TURN = {
  turn_id: 'turn-1',
  started_at: '2026-11-09T12:00:00Z',
  finished_at: '2026-11-09T12:01:01Z',
  reason: 'end',
  prompt_tokens: 9000,
  completion_tokens: 1200,
  steps: [
    {
      step_id: 'step_7c9e',
      at: '2026-11-09T12:00:04Z',
      intent_label: 'asks_how_to',
      tool_calls: [
        {
          tool_call_id: 'call_1',
          tool_name: 'apply_patch',
          path: 'src/Main.java',
          allowed: true,
          lines_added: 4,
          lines_removed: 1,
          classification: 'AGENT_APPLIED_THEN_EDITED',
        },
      ],
    },
  ],
};

/** A turn with the conversation of the new wire: question, texts, a command, the answer. */
const CONVERSATION = {
  turn_id: 'turn-1',
  started_at: '2026-11-09T12:00:00Z',
  reason: 'end',
  prompt_tokens: 900,
  completion_tokens: 120,
  question: 'why does it not compile?',
  initiator: 'STUDENT',
  intent: 'asks_debug',
  editor_context: {
    active_path: 'components/api/src/StudentService.cs',
    line: 22,
    neighbour_files: ['a.cs', 'b.cs'],
  },
  answer: 'The method is missing a return.',
  model: 'deepseek-v4.1-flash',
  duration_ms: 24166,
  steps: [
    {
      step_id: 'step_1',
      text: 'I will check the project first.',
      tool_calls: [
        { tool_call_id: 'c1', tool_name: 'read_file', kind: 'READ', path: 'src/A.cs' },
        { tool_call_id: 'c2', tool_name: 'list_dir', kind: 'LIST', path: 'src' },
      ],
    },
    {
      step_id: 'step_2',
      tool_calls: [
        {
          tool_call_id: 'c3',
          tool_name: 'apply_patch',
          kind: 'EDIT',
          path: 'src/A.cs',
          lines_added: 12,
          lines_removed: 3,
          resolution: 'ACCEPTED',
        },
        {
          tool_call_id: 'c4',
          tool_name: 'run_in_terminal',
          kind: 'COMMAND',
          command: 'tpi-run dotnet run',
          output_event_id: 'e-out-1',
        },
      ],
    },
    { step_id: 'step_3', text: 'The method is missing a return.' },
  ],
};

describe('EvidenceAiUsageComponent', () => {
  let fixture: ComponentFixture<EvidenceAiUsageComponent>;
  let http: HttpTestingController;
  const usageUrl = '/api/practical-challenge/assessment/attempts/a1/evidence/ai-usage';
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

  it('renders the contract 09 example: policy, mode, counts and indicators', async () => {
    const root = await answer(USAGE);

    expect(root.querySelector('[data-testid="ai-policy"]')?.textContent).toContain('Asistido');
    expect(root.querySelector('[data-testid="attempt-mode"]')?.textContent).toContain('Práctica');
    const text = root.textContent ?? '';
    expect(text).toContain('Consulta 14');
    expect(text).toContain('Entrada 11200');
    expect(text).toContain('21 %');
    expect(text).toContain('18 %');
    expect(text).toContain('rechazó 1 pedidos');
  });

  it('shows turns used against the allowed ones and steps as plain data', async () => {
    const root = await answer({
      ...USAGE,
      ai_budget: { turns_used: 3, turns_max: 5, steps_used: 120 },
    });

    expect(root.querySelector('[data-testid="ai-budget-turns"]')?.textContent).toMatch(/3\s*\/ 5/);
    const steps = root.querySelector('[data-testid="ai-budget-steps"]')?.textContent ?? '';
    expect(steps).toContain('120');
    expect(root.querySelector('[data-testid="ai-budget-steps"] .tpi-of')).toBeNull();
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
    expect(root.querySelector('[data-testid="ai-budget-steps"]')).toBeNull();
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

  it('shows the start of a turn formatted, not as the raw ISO instant', async () => {
    const root = await answer(USAGE);

    const label = root.querySelector('.usage__turns generic-button')?.textContent ?? '';
    expect(label).toContain('3 pasos');
    expect(label).not.toContain('2026-11-09T12:00:00Z');
    expect(label).not.toContain('T12:00');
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

  it('opens the reconstruction of a turn from the list', async () => {
    const root = await answer(USAGE);

    root.querySelector<HTMLElement>('.usage__turns generic-button')?.click();
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(turnUrl).flush(TURN);
    await settle();

    const turn = root.querySelector('app-evidence-ai-turn');
    expect(turn?.textContent).toContain('Editó');
    expect(turn?.textContent).toContain('src/Main.java');
    expect(turn?.textContent).toContain('Aplicado y luego editado');
    expect(turn?.textContent).toContain('asks_how_to');
  });

  it('lists a turn by the question the student asked when the read says it', async () => {
    const root = await answer({
      ...USAGE,
      turns: [
        { ...USAGE.turns[0], question_preview: 'why does it not compile?', initiator: 'STUDENT' },
      ],
    });

    const label = root.querySelector('.usage__turns generic-button')?.textContent ?? '';
    expect(label).toContain('why does it not compile?');
    expect(label).toContain('3 pasos');
  });

  it('shows a turn as the ordered conversation the student had', async () => {
    const root = await answer(USAGE);

    root.querySelector<HTMLElement>('.usage__turns generic-button')?.click();
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(turnUrl).flush(CONVERSATION);
    await settle();

    const turn = root.querySelector('app-evidence-ai-turn')!;
    const text = turn.textContent ?? '';
    expect(turn.querySelector('[data-testid="turn-context"]')?.textContent).toContain(
      'Contexto: StudentService.cs, línea 22',
    );
    const order = [
      'why does it not compile?',
      'I will check the project first.',
      'Leyó',
      'Listó',
      'Editó',
      'Ejecutó',
      'The method is missing a return.',
    ].map(part => text.indexOf(part));
    expect(order.every(index => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain('+12 / −3');
    expect(text).toContain('El alumno lo aceptó');
    expect(text).toContain('tpi-run dotnet run');
    expect(text).toContain('Ver la salida');
    expect(text.split('The method is missing a return.').length - 1).toBe(1);
    expect(text).toContain('3 pasos');
    expect(text).toContain('24.2 s');
    expect(text).toContain('deepseek-v4.1-flash');
  });

  it('emits the event of the output of a command row', async () => {
    const root = await answer(USAGE);
    const selected: string[] = [];
    fixture.componentInstance.eventSelected.subscribe(id => selected.push(id));

    root.querySelector<HTMLElement>('.usage__turns generic-button')?.click();
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(turnUrl).flush(CONVERSATION);
    await settle();
    const link = Array.from(
      root.querySelectorAll<HTMLElement>('app-evidence-ai-turn generic-button'),
    ).find(button => button.textContent?.includes('Ver la salida'));
    link?.click();

    expect(selected).toEqual(['e-out-1']);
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
