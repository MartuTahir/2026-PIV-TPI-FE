import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, of, Subject } from 'rxjs';
import { vi } from 'vitest';

import { GenericCallout } from '@2026-p4-fe/ui';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { I18nPort } from '../../../../../../core/i18n';
import { provideSwitchableI18n } from '../../../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { CalibrationRun } from '../../data-access/calibration-run.models';
import { CalibrationRunsService } from '../../data-access/calibration-runs.service';
import {
  GoldenSetRunsPageComponent,
  RUNS_REFRESH_MS,
  STARTED_RUN_MAX_WAITS,
} from './golden-set-runs-page.component';

interface ResourceState<T> {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource<T> {
  value: () => T | undefined;
  hasValue: () => boolean;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: ResourceState<T>): FakeResource<T> {
  const fake: FakeResource<T> = {
    // Like the real `httpResource`: reading `value()` while the query is in error throws.
    value: () => {
      if (state.error) {
        throw new Error('Resource is currently in an error state');
      }
      return state.value;
    },
    hasValue: () => !state.error && state.value !== undefined,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const RUNS: CalibrationRun[] = [
  { id: 'run-1', state: 'PASSED', mae: 2.1, createdAt: '2026-10-04T12:00:00Z' },
  { id: 'run-2', state: 'FAILED', mae: 5.8, createdAt: '2026-10-04T13:30:00Z' },
];

/** Candidates with a card, as `/admin/evaluator-models` lists them. */
const CANDIDATES = {
  items: [
    {
      id: 'd-1',
      credential_name: 'Groq A',
      model_id: 'llama-3',
      candidate_slot: 1,
      chat_verified_at: null,
    },
    {
      id: 'd-2',
      credential_name: 'Groq B',
      model_id: 'qwen-27b',
      candidate_slot: 2,
      chat_verified_at: '2026-10-20T10:00:00Z',
    },
  ],
};

interface SetupResult {
  fixture: ComponentFixture<GoldenSetRunsPageComponent>;
  component: GoldenSetRunsPageComponent;
  startMock: ReturnType<typeof vi.fn>;
  startSubject: Subject<unknown>;
  runDetail: LiveResource;
  runsResource: FakeResource<unknown>;
  selectMock: ReturnType<typeof vi.fn>;
  chatMock: ReturnType<typeof vi.fn>;
  targetResource: FakeResource<unknown>;
  candidatesResource: FakeResource<unknown>;
  activeResource: FakeResource<unknown>;
}

interface LiveResource extends FakeResource<unknown> {
  /** The last answer of the query. */
  answer: WritableSignal<unknown>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
}

/**
 * A runs query whose answer can change during the test, like the real `httpResource`: reading
 * `value()` while the query is in error throws.
 */
function liveResource(initial: unknown): LiveResource {
  const answer = signal<unknown>(initial);
  const error = signal<unknown>(undefined);
  const fake: LiveResource = {
    answer,
    value: () => {
      if (error()) {
        throw new Error('Resource is currently in an error state');
      }
      return answer();
    },
    hasValue: () => !error() && answer() !== undefined,
    error,
    isLoading: signal(false),
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

function setup(overrides?: {
  runs?: ResourceState<unknown>;
  resource?: FakeResource<unknown>;
  active?: ResourceState<unknown>;
  chat?: () => Observable<unknown>;
  canStart?: boolean;
}): SetupResult {
  const startSubject = new Subject<unknown>();
  const startMock = vi.fn(() => startSubject.asObservable());
  const runDetail = liveResource(undefined);
  const runsResource =
    overrides?.resource ?? stubResource<unknown>(overrides?.runs ?? { value: RUNS });
  const candidatesResource = stubResource<unknown>({ value: CANDIDATES });
  const activeResource = stubResource<unknown>(overrides?.active ?? { value: CANDIDATES.items[1] });
  const targetResource = stubResource<unknown>({ value: null });
  const selectMock = vi.fn(() => of({}));
  const chatMock = vi.fn(
    overrides?.chat ??
      ((): Observable<unknown> =>
        of({ text: 'Hola, soy el modelo.', input_tokens: 8, output_tokens: 6 })),
  );

  TestBed.configureTestingModule({
    imports: [GoldenSetRunsPageComponent],
    providers: [
      provideSwitchableI18n(),
      provideSystemSettingsTesting(),
      {
        provide: CalibrationRunsService,
        useValue: {
          runsResource: (): HttpResourceRef<unknown> =>
            runsResource as unknown as HttpResourceRef<unknown>,
          startRun: startMock,
          runResource: (): HttpResourceRef<unknown> =>
            runDetail as unknown as HttpResourceRef<unknown>,
          candidatesResource: (): HttpResourceRef<unknown> =>
            candidatesResource as unknown as HttpResourceRef<unknown>,
          activeEvaluatorResource: (): HttpResourceRef<unknown> =>
            activeResource as unknown as HttpResourceRef<unknown>,
          calibrationTargetResource: (): HttpResourceRef<unknown> =>
            targetResource as unknown as HttpResourceRef<unknown>,
          selectForCalibration: selectMock,
          chat: chatMock,
        },
      },
      { provide: PermissionsService, useValue: { can: () => overrides?.canStart ?? true } },
    ],
  });

  const fixture = TestBed.createComponent(GoldenSetRunsPageComponent);
  const component = fixture.componentInstance;
  fixture.detectChanges();

  return {
    fixture,
    component,
    startMock,
    startSubject,
    runDetail,
    runsResource,
    selectMock,
    chatMock,
    targetResource,
    candidatesResource,
    activeResource,
  };
}

function host(fixture: ComponentFixture<GoldenSetRunsPageComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function startButton(fixture: ComponentFixture<GoldenSetRunsPageComponent>): HTMLButtonElement {
  return Array.from(host(fixture).querySelectorAll('button')).find(button =>
    button.textContent?.includes('Iniciar calibración'),
  )!;
}

describe('GoldenSetRunsPageComponent', () => {
  it('offers no start to a reader who may not start a run', () => {
    // GIVEN
    const { fixture } = setup({ canStart: false });

    // THEN
    expect(startButton(fixture)).toBeUndefined();
  });

  it('names the page with its only level 1 heading', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const levelOne = host(fixture).querySelectorAll('[aria-level="1"], h1');

    // THEN
    expect(levelOne.length).toBe(1);
    expect(levelOne[0].textContent?.trim()).toBe('Corridas de calibración');
  });

  it('puts the help beside the page heading, out of the heading itself', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const buttons = Array.from(
      host(fixture).querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'),
    );

    // THEN
    expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual([
      'Ayuda: Corridas de calibración',
    ]);
    expect(host(fixture).querySelector('.head .title-row app-help-hint')).not.toBeNull();
    expect(buttons[0].closest('h1, h2, legend, label, [role="heading"]')).toBeNull();
  });

  it('lets the help replace the lines under the heading and the reading guide', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const text = host(fixture).textContent ?? '';

    // THEN
    expect(host(fixture).querySelector('generic-disclosure, .lede')).toBeNull();
    expect(text).not.toContain('¿Cómo leer una corrida?');
    expect(text).not.toContain('Comprobá si el modelo candidato');
  });

  it('opens the help and reads its first step', async () => {
    // GIVEN
    const { fixture } = setup();
    const trigger = host(fixture).querySelector<HTMLButtonElement>(
      'app-help-hint button[aria-haspopup]',
    )!;

    // WHEN
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // THEN
    const panel = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(panel?.getAttribute('aria-label')).toBe('Corridas de calibración');
    expect(panel?.querySelector('.step')?.textContent).toContain(
      'Cada corrida hace calificar al modelo marcado como candidato a evaluador',
    );
  });

  it('labels the runs section with a visually hidden level 2 heading', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const runsHeading = host(fixture).querySelector('h2#h-runs');

    // THEN
    expect(runsHeading?.classList.contains('tpi-sr-only')).toBe(true);
    expect(runsHeading?.textContent?.trim()).toBe('Corridas');
  });

  it('opens the detail of the run of the row whose action was clicked', () => {
    // GIVEN
    const { fixture, component } = setup();
    const detailButtons = Array.from(
      host(fixture).querySelectorAll<HTMLButtonElement>('.runs-table tbody tr button'),
    ).filter(button => button.textContent?.trim() === 'Ver detalle');
    expect(detailButtons.length).toBe(2);

    // WHEN
    detailButtons[1].click();

    // THEN
    expect(component.selectedRunId()).toBe('run-2');
  });

  it('names each row action after its run, starting with the visible text', () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    const names = Array.from(
      host(fixture).querySelectorAll<HTMLButtonElement>('.runs-table tbody tr button'),
    ).map(button => button.getAttribute('aria-label') ?? '');

    // THEN: each name is unique and begins with "Ver detalle" (WCAG 2.5.3)
    expect(names.length).toBe(2);
    expect(new Set(names).size).toBe(2);
    expect(names.every(name => name.startsWith('Ver detalle de la corrida del '))).toBe(true);
  });

  it('renders one row per run', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelectorAll('.runs-table tbody tr').length).toBe(RUNS.length);
    expect(host(fixture).textContent).toContain('Aprobado');
    expect(host(fixture).textContent).toContain('Desaprobado');
  });

  it('shows a skeleton, announced as loading, while the runs load', () => {
    const { fixture } = setup({ runs: { isLoading: true } });

    expect(host(fixture).querySelector('generic-skeleton')).not.toBeNull();
    expect(host(fixture).querySelector('p.tpi-sr-only[role="status"]')?.textContent?.trim()).toBe(
      'Cargando corridas…',
    );
    expect(host(fixture).querySelector('.runs-table')).toBeNull();
  });

  it('shows a retry that reloads the runs when the query fails', () => {
    const { fixture, runsResource } = setup({
      runs: {
        error: new HttpErrorResponse({ status: 500, error: { detail: 'worker secret' } }),
      },
    });

    expect(host(fixture).textContent).toContain('No se pudieron cargar las corridas');
    expect(host(fixture).textContent).toContain(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
    expect(host(fixture).textContent).not.toContain('worker secret');
    const retry = Array.from(host(fixture).querySelectorAll('generic-callout button')).find(
      button => button.textContent?.includes('Reintentar'),
    ) as HTMLButtonElement | undefined;
    retry!.click();

    expect(runsResource.reloadCalls).toBe(1);
  });

  it('shows the empty state when there are no runs', () => {
    const { fixture } = setup({ runs: { value: [] } });

    expect(host(fixture).textContent).toContain('Sin corridas');
    expect(host(fixture).querySelectorAll('.runs-table').length).toBe(0);
  });

  it('starts a calibration from the button and reloads on success', () => {
    const { fixture, component, startMock, startSubject, runsResource } = setup();

    startButton(fixture).click();
    expect(startMock).toHaveBeenCalledTimes(1);

    startSubject.next({});
    fixture.detectChanges();

    expect(runsResource.reloadCalls).toBe(1);
    expect(component.successMessage()).toContain('Calibración iniciada');
    expect(component.isStarting()).toBe(false);
  });

  it('says the calibration is unavailable, as a warning, when the start answers 503', () => {
    const { fixture, component, startSubject } = setup();
    const problem: ProblemDetails = {
      type: 'https://api.example/errors/provider-unavailable',
      title: 'Service unavailable',
      status: 503,
      detail: 'worker secret: evaluator failed to load configuration',
      instance: '/llm/admin/institutional-calibration/runs',
      requestId: 'req-1',
    };

    component.startCalibration();
    startSubject.error(new ApiError(problem, null));
    fixture.detectChanges();

    expect(component.errorMessage()).toBe(
      'La calibración no está disponible ahora: falta la política de presupuesto del evaluador o el proveedor no responde.',
    );
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('warning');
    expect(host(fixture).textContent).not.toContain('worker secret');
  });

  it('says there is no connection, as a failure, when the start got no answer', () => {
    const { fixture, component, startSubject } = setup();

    component.startCalibration();
    startSubject.error(new HttpErrorResponse({ status: 0 }));
    fixture.detectChanges();

    expect(component.errorMessage()).toBe(
      'No hay conexión con el servidor. Revisá tu red e intentá de nuevo.',
    );
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('danger');
  });

  it('uses the dedicated start message for any other failure of the start', () => {
    const { fixture, component, startSubject } = setup();

    component.startCalibration();
    startSubject.error(
      new HttpErrorResponse({
        status: 409,
        error: { detail: 'Seleccione un modelo candidato para calibrar' },
      }),
    );

    expect(component.errorMessage()).toBe(
      'No fue posible iniciar la corrida de calibración. Verificá que el modelo evaluador esté activo y probá de nuevo.',
    );
    fixture.detectChanges();
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('danger');
  });

  it('uses the safe load fallback for detail failures, not evaluation or start copy', () => {
    const { fixture, component, startSubject, runDetail } = setup();

    component.startCalibration();
    startSubject.error(new HttpErrorResponse({ status: 503 }));
    component.showDetail(RUNS[0]);
    runDetail.error.set(new HttpErrorResponse({ status: 500, error: { detail: 'worker secret' } }));
    fixture.detectChanges();

    expect(component.calloutMessage()).toBe(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
    const callout = fixture.debugElement.query(By.directive(GenericCallout))
      .componentInstance as GenericCallout;
    expect(callout.tone()).toBe('danger');
  });

  it('loads and renders the per-dimension errors of a run', () => {
    const { fixture, component, runDetail } = setup();

    component.showDetail(RUNS[0]);
    expect(component.selectedRunId()).toBe('run-1');

    runDetail.answer.set({
      id: 'run-1',
      state: 'PASSED',
      errors_by_dimension: { claridad: 0.5, profundidad: 0.2 },
    });
    fixture.detectChanges();

    expect(host(fixture).querySelector('generic-drawer')).not.toBeNull();
    expect(host(fixture).querySelector('.dimensions')?.textContent).toContain('claridad');
    expect(host(fixture).querySelectorAll('.dimensions dt').length).toBe(2);
  });

  it('reads a FAILED run with an explicit failure as an error, and one without it as a disapproval', () => {
    const { component } = setup();

    expect(component.verdictOf({ state: 'FAILED', failureDetail: 'Sin cuota' })).toBe('ERROR');
    expect(component.verdictOf({ state: 'FAILED', mae: 9.1 })).toBe('FAILED');
    expect(component.verdictOf({ state: 'FAILED' })).toBe('FAILED');
    expect(component.failureOf({ state: 'FAILED', failure_detail: 'Sin cuota' })).toBe('Sin cuota');
  });

  it('reads a FAILED run that missed the limits (PAR14_NOT_MET) as a disapproval, even with its detail', () => {
    // GIVEN a run that finished: llm-service explains why it did not pass
    const { component } = setup();
    const missed = {
      state: 'FAILED',
      failure_code: 'PAR14_NOT_MET',
      failure_detail: 'El modelo no alcanzó la precisión requerida',
    };

    // WHEN / THEN it judged the model, so it is not "Con error"
    expect(component.verdictOf(missed)).toBe('FAILED');
    expect(
      component.verdictOf({ ...missed, failure_code: undefined, failureCode: 'PAR14_NOT_MET' }),
    ).toBe('FAILED');
    expect(component.failureTitleKey(missed)).toBe('admin.calibration.runs.notPassedTitle');
    // A technical failure code keeps the run as an error
    expect(component.verdictOf({ ...missed, failure_code: 'PROVIDER_UNAVAILABLE' })).toBe('ERROR');
    expect(component.failureTitleKey({ ...missed, failure_code: 'PROVIDER_UNAVAILABLE' })).toBe(
      'admin.calibration.runs.failureTitle',
    );
  });

  it('shows a run that missed the limits as disapproved, with why it did not pass', () => {
    // GIVEN
    const { fixture, component, runDetail } = setup();

    // WHEN its detail opens
    component.showDetail(RUNS[1]);
    runDetail.answer.set({
      id: 'run-2',
      state: 'FAILED',
      failure_code: 'PAR14_NOT_MET',
      failure_detail: 'En promedio se desvió 7,2 puntos del criterio docente',
    });
    fixture.detectChanges();

    // THEN the badge, the reason and its title say it did not pass, not that it did not finish
    const text = host(fixture).textContent ?? '';
    expect(text).toContain('Desaprobado');
    expect(text).toContain('Por qué no aprobó');
    expect(text).toContain('En promedio se desvió 7,2 puntos');
    expect(text).not.toContain('Con error');
    expect(text).not.toContain('Por qué no terminó');
  });

  it('shows why a run did not finish and closes the drawer', () => {
    const { fixture, component, runDetail } = setup();

    component.showDetail(RUNS[1]);
    runDetail.answer.set({ id: 'run-2', state: 'FAILED', failureDetail: 'Sin cuota' });
    fixture.detectChanges();

    expect(host(fixture).textContent).toContain('Con error');
    expect(host(fixture).textContent).toContain('Sin cuota');

    component.closeDetail();
    fixture.detectChanges();
    expect(host(fixture).querySelector('generic-drawer')).toBeNull();
  });

  it('names the runs table with a caption for screen readers', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelector('.runs-table caption')?.textContent?.trim()).toBe(
      'Corridas de calibración',
    );
  });

  it('keeps the help in the active language after switching it', async () => {
    // GIVEN
    const { fixture } = setup();

    // WHEN
    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    // THEN
    const trigger = host(fixture).querySelector<HTMLButtonElement>(
      'app-help-hint button[aria-haspopup]',
    );
    expect(trigger?.getAttribute('aria-label')).toBe('Help: Calibration runs');
  });

  it('refuses to open the detail of a run without an id', () => {
    const { component } = setup();

    component.showDetail({});

    expect(component.selectedRunId()).toBeNull();
    expect(component.errorMessage()).toContain('identificador');
  });

  describe('the model to calibrate', () => {
    it('lists the candidates with their card and whether their chat replied, and names the evaluator in use', () => {
      const { fixture, component } = setup();

      expect(
        component.candidateRows().map(row => [row['modelId'], row['slot'], row['chatVerified']]),
      ).toEqual([
        ['llama-3', 1, false],
        ['qwen-27b', 2, true],
      ]);
      const text = host(fixture).textContent ?? '';
      expect(text).toContain('Groq B · qwen-27b');
    });

    it('chooses a candidate for the next run and refreshes the target', () => {
      const { fixture, component, selectMock, targetResource, candidatesResource } = setup();

      component.onCandidateAction(component.candidateRows()[0], { id: 'select', label: '' });
      fixture.detectChanges();

      expect(selectMock).toHaveBeenCalledWith('d-1');
      expect(targetResource.reloadCalls).toBe(1);
      expect(candidatesResource.reloadCalls).toBe(1);
      expect(component.successMessage()).not.toBeNull();
    });

    it('tests the chat of a candidate and shows its reply', () => {
      const { fixture, component, chatMock, candidatesResource } = setup();

      component.onCandidateAction(component.candidateRows()[0], { id: 'chat', label: '' });
      component.chatMessage.set('¿Qué es un árbol binario?');
      component.sendChat();
      fixture.detectChanges();

      expect(chatMock).toHaveBeenCalledWith('d-1', '¿Qué es un árbol binario?');
      expect(component.chatAnswer()?.text).toBe('Hola, soy el modelo.');
      expect(candidatesResource.reloadCalls).toBe(1);
      expect(host(fixture).textContent).toContain('Hola, soy el modelo.');
    });

    it('a reply that arrives after its drawer closed never shows in another drawer', () => {
      const answers = new Subject<unknown>();
      const { component } = setup({ chat: () => answers.asObservable() });
      const [first, second] = component.candidateList();

      component.openChat(first);
      component.chatMessage.set('Hola');
      component.sendChat();
      expect(component.chatBusy()).toBe(true);
      component.closeChat();
      component.openChat(second);
      answers.next({ text: 'Respuesta de A', input_tokens: 1, output_tokens: 1 });

      expect(component.chatBusy()).toBe(false);
      expect(component.chatAnswer()).toBeNull();
      expect(answers.observed).toBe(false);
    });

    it('a failed load of the evaluator in use is a failure with a retry, not "none"', () => {
      const { fixture, component, activeResource } = setup({ active: { error: new Error('503') } });

      expect(component.modelsFailed()).toBe(true);
      expect(component.activeModel()).toBeNull();
      const retry = Array.from(host(fixture).querySelectorAll('button')).find(button =>
        button.textContent?.includes('Reintentar'),
      );
      retry?.click();
      expect(activeResource.reloadCalls).toBe(1);
    });

    it('tells what happened to the evaluator when a passed run carries its promotion', () => {
      const { component, runDetail } = setup();

      component.selectedRunId.set('run-1');
      runDetail.answer.set({
        id: 'run-1',
        state: 'PASSED',
        evaluator_promotion: {
          state: 'FAILED',
          reason_code: 'LLM_CANDIDATE_NOT_ACTIVATABLE',
          at: null,
        },
      });

      const promotion = component.facts()[0];
      expect(promotion.value).toContain('LLM_CANDIDATE_NOT_ACTIVATABLE');
    });

    it('tells an evaluator activated without being assigned (promotion turned off)', () => {
      const { component, runDetail } = setup();

      component.selectedRunId.set('run-1');
      runDetail.answer.set({
        id: 'run-1',
        state: 'PASSED',
        evaluator_promotion: { state: 'ACTIVATED', reason_code: null, at: null },
      });

      const promotion = component.facts()[0];
      expect(promotion.value).toContain('sin reasignar');
      expect(promotion.value).not.toContain('ACTIVATED');
    });

    it('does not ask llm-service to choose a disabled candidate and says why', () => {
      const { component, selectMock } = setup();
      const disabled = { ...component.candidateList()[0], state: 'DISABLED' };

      component.select(disabled);

      expect(selectMock).not.toHaveBeenCalled();
      expect(component.errorMessage()).toContain('deshabilitado');
    });

    it('names a promotion state it has no text for instead of showing a dictionary key', () => {
      const { component, runDetail } = setup();

      component.selectedRunId.set('run-1');
      runDetail.answer.set({
        id: 'run-1',
        state: 'PASSED',
        evaluator_promotion: { state: 'SKIPPED' },
      });

      const promotion = component.facts()[0];
      expect(promotion.value).toContain('SKIPPED');
      expect(promotion.value).not.toContain('admin.calibration');
    });

    it('a reload of the candidates keeps the table on screen', () => {
      const { fixture, component, candidatesResource } = setup();

      candidatesResource.isLoading = (): boolean => true;
      component.selectedRunId.set(null);
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();

      expect(host(fixture).querySelector('.candidates-table')).not.toBeNull();
    });

    it('while a candidate is being chosen, "choose" is hidden and the choice is announced', () => {
      const answers = new Subject<unknown>();
      const { fixture, component, selectMock } = setup();
      selectMock.mockReturnValue(answers.asObservable());
      const choose = (): boolean | undefined =>
        component.candidateActions().find(action => action.id === 'select')?.hidden;

      component.onCandidateAction(component.candidateRows()[0], { id: 'select', label: '' });
      fixture.detectChanges();

      expect(choose()).toBe(true);
      expect(host(fixture).textContent).toContain('Groq A · llama-3');
      answers.next({});
      answers.complete();
      expect(component.selecting()).toBeNull();
      expect(choose()).toBe(false);
    });
  });

  describe('refresh while a run has not finished', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('does not refresh the list when every run already finished', () => {
      // GIVEN
      const resource = liveResource(RUNS);
      setup({ resource });

      // WHEN
      vi.advanceTimersByTime(RUNS_REFRESH_MS * 3);

      // THEN
      expect(resource.reloadCalls).toBe(0);
    });

    it('keeps the table on screen while a refresh reloads the list', () => {
      // GIVEN
      const resource = liveResource([{ id: 'run-3', state: 'RUNNING' }, ...RUNS]);
      const { fixture } = setup({ resource });

      // WHEN the refresh is reading the list again
      resource.isLoading.set(true);
      fixture.detectChanges();

      // THEN
      expect(host(fixture).querySelector('generic-skeleton')).toBeNull();
      expect(host(fixture).querySelectorAll('.runs-table tbody tr').length).toBe(RUNS.length + 1);
      expect(host(fixture).querySelector('p.tpi-sr-only[role="status"]')?.textContent?.trim()).toBe(
        '',
      );
    });

    it('refreshes a queued run until it finishes, then stops', () => {
      // GIVEN
      const resource = liveResource([{ id: 'run-3', state: 'QUEUED' }, ...RUNS]);
      const { fixture } = setup({ resource });

      // WHEN the first interval passes
      vi.advanceTimersByTime(RUNS_REFRESH_MS);

      // THEN
      expect(resource.reloadCalls).toBe(1);

      // WHEN the run is now running, then passed
      resource.answer.set([{ id: 'run-3', state: 'RUNNING' }, ...RUNS]);
      TestBed.tick();
      vi.advanceTimersByTime(RUNS_REFRESH_MS);
      expect(resource.reloadCalls).toBe(2);

      resource.answer.set([{ id: 'run-3', state: 'PASSED', mae: 1.2 }, ...RUNS]);
      TestBed.tick();
      vi.advanceTimersByTime(RUNS_REFRESH_MS * 3);

      // THEN the table shows the finished run and the refresh stopped
      fixture.detectChanges();
      expect(resource.reloadCalls).toBe(2);
      expect(fixture.componentInstance.hasUnfinishedRuns()).toBe(false);
    });

    it('keeps refreshing after a start until the started run is listed', () => {
      // GIVEN
      const resource = liveResource(RUNS);
      const { fixture, startSubject } = setup({ resource });
      startButton(fixture).click();

      // WHEN the start answers 202 with the new run, which the list does not show yet
      startSubject.next({ id: 'run-9', state: 'QUEUED' });
      TestBed.tick();
      expect(resource.reloadCalls).toBe(1);
      vi.advanceTimersByTime(RUNS_REFRESH_MS);

      // THEN
      expect(resource.reloadCalls).toBe(2);

      // WHEN it shows up already finished
      resource.answer.set([{ id: 'run-9', state: 'FAILED' }, ...RUNS]);
      TestBed.tick();
      vi.advanceTimersByTime(RUNS_REFRESH_MS * 3);

      // THEN
      expect(resource.reloadCalls).toBe(2);
    });

    it('waits while a load is in flight and stops when the load fails', () => {
      // GIVEN
      const resource = liveResource([{ id: 'run-3', state: 'RUNNING' }]);
      resource.isLoading.set(true);
      setup({ resource });

      // WHEN
      vi.advanceTimersByTime(RUNS_REFRESH_MS * 2);

      // THEN
      expect(resource.reloadCalls).toBe(0);

      // WHEN the load fails
      resource.isLoading.set(false);
      resource.error.set(new HttpErrorResponse({ status: 503 }));
      TestBed.tick();
      vi.advanceTimersByTime(RUNS_REFRESH_MS * 2);

      // THEN the retry callout takes over
      expect(resource.reloadCalls).toBe(0);
    });

    it('gives up on a started run the list never shows', () => {
      // GIVEN
      const resource = liveResource(RUNS);
      const { fixture, startSubject } = setup({ resource });
      startButton(fixture).click();
      startSubject.next({ id: 'run-9', state: 'QUEUED' });
      TestBed.tick();

      // WHEN the list keeps answering without it
      vi.advanceTimersByTime(RUNS_REFRESH_MS * (STARTED_RUN_MAX_WAITS + 5));

      // THEN the start reload plus one per allowed wait, and then nothing more
      expect(resource.reloadCalls).toBe(1 + STARTED_RUN_MAX_WAITS);
      expect(fixture.componentInstance.hasUnfinishedRuns()).toBe(false);
    });

    it('skips the refresh while the tab is hidden', () => {
      // GIVEN
      const resource = liveResource([{ id: 'run-3', state: 'RUNNING' }]);
      setup({ resource });
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });

      try {
        // WHEN
        vi.advanceTimersByTime(RUNS_REFRESH_MS * 3);

        // THEN
        expect(resource.reloadCalls).toBe(0);
      } finally {
        delete (document as { visibilityState?: unknown }).visibilityState;
      }
    });

    it('stops refreshing when the page is left', () => {
      // GIVEN
      const resource = liveResource([{ id: 'run-3', state: 'QUEUED' }]);
      const { fixture } = setup({ resource });

      // WHEN
      fixture.destroy();
      vi.advanceTimersByTime(RUNS_REFRESH_MS * 2);

      // THEN
      expect(resource.reloadCalls).toBe(0);
    });
  });
});
