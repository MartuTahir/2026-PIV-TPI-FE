import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { AuthService } from '../../../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  ANTHROPIC_CARD,
  GROQ_CARD,
} from '../../../09-llm-providers/data-access/llm-provider.fixture';
import {
  GLOBAL_SCOPE,
  LlmScope,
  MINE_SCOPE,
  ProviderCard,
} from '../../../09-llm-providers/data-access/llm-provider.models';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import { CourseAssignment, CourseDeployment } from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { LlmFunctionsPanelComponent } from './llm-functions-panel.component';

const COURSE: LlmScope = { kind: 'course', courseId: 'c1' };

/** What the interceptor throws for a ProblemDetail with that status. */
const problem = (status: number): ApiError =>
  new ApiError(
    { type: 'about:blank', title: 'x', status, detail: 'x', instance: '/x', requestId: 'r1' },
    null,
  );

describe('LlmFunctionsPanelComponent', () => {
  let fixture: ComponentFixture<LlmFunctionsPanelComponent>;
  let panel: LlmFunctionsPanelComponent;
  let providers: Record<string, ReturnType<typeof vi.fn>>;
  let models: Record<string, ReturnType<typeof vi.fn>>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let resources: Record<string, FakeResource<unknown>>;

  function render(
    scope: LlmScope = GLOBAL_SCOPE,
    cards: readonly ProviderCard[] = [GROQ_CARD, ANTHROPIC_CARD],
    course: { assignments?: CourseAssignment[]; deployments?: CourseDeployment[] } = {},
    keysScope: LlmScope | null = null,
  ): HTMLElement {
    resources = {
      cards: fakeResource<readonly ProviderCard[]>(cards),
      tutor: fakeResource({
        principalModelDeploymentId: 'd1',
        backups: [{ modelDeploymentId: 'd3', priority: 1 }],
      }),
      moderator: fakeResource({ modelDeploymentId: 'd2' }),
      generator: fakeResource({ modelDeploymentId: 'd1' }),
      embedding: fakeResource(undefined),
      chatModeration: fakeResource({
        routingMode: 'PRIORITY',
        providers: [
          {
            provider: 'llama-guard',
            model: 'openai/gpt-oss-safeguard-20b',
            position: 1,
            deciding: true,
            registered: true,
            breaker: 'CLOSED',
            timeoutMs: 1800,
          },
          {
            provider: 'omni-moderation',
            model: 'omni-moderation-latest',
            position: 2,
            deciding: false,
            registered: true,
            breaker: 'CLOSED',
            timeoutMs: null,
          },
        ],
      }),
      active: fakeResource({ id: 'd3', modelId: 'claude-haiku-5-5', credentialName: 'Anthropic' }),
      candidate: fakeResource(null),
      overrides: fakeResource([
        { function: 'TUTOR', courseCohortId: 'c1', activationState: 'ACTIVE' },
      ]),
      assignments: fakeResource(course.assignments ?? []),
      deployments: fakeResource(course.deployments ?? []),
    };
    providers = {
      cardsResource: vi.fn(() => resources['cards']),
      testExisting: vi.fn(() =>
        of({
          latencyMs: 50,
          models: [{ modelId: 'llama-3.1-8b-instant', displayName: 'x', kind: 'chat' }],
        }),
      ),
      registerModel: vi.fn(() => of({ id: 'd9', modelId: 'llama-3.1-8b-instant', kind: 'chat' })),
      protocolsResource: vi.fn(() => fakeResource([])),
      testNew: vi.fn(() =>
        of({
          latencyMs: 40,
          models: [{ modelId: 'gpt-oss-120b', displayName: 'GPT OSS', kind: 'chat' }],
        }),
      ),
    };
    models = {
      tutorResource: vi.fn(() => resources['tutor']),
      singleResource: vi.fn((fn: string) => resources[fn.toLowerCase()]),
      chatModerationResource: vi.fn(() => resources['chatModeration']),
      activeEvaluatorResource: vi.fn(() => resources['active']),
      evaluatorCandidateResource: vi.fn(() => resources['candidate']),
      overridesResource: vi.fn(() => resources['overrides']),
      courseAssignmentsResource: vi.fn(() => resources['assignments']),
      courseDeploymentsResource: vi.fn(() => resources['deployments']),
      saveTutor: vi.fn(() => of({})),
      saveSingle: vi.fn(() => of({})),
      proposeEvaluator: vi.fn(() => of({})),
      dropEvaluatorCandidate: vi.fn(() => of(undefined)),
      saveForCourse: vi.fn(() => of({})),
      resetForCourse: vi.fn(() => of({})),
      applyCourseSetup: vi.fn(() => of({ credentialId: 'k1', model: {}, functions: [] })),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [LlmFunctionsPanelComponent],
      providers: [
        provideSpanishI18n(),
        { provide: LlmProvidersService, useValue: providers },
        { provide: FunctionModelsService, useValue: models },
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'me' }) } },
      ],
    });
    fixture = TestBed.createComponent(LlmFunctionsPanelComponent);
    panel = fixture.componentInstance;
    fixture.componentRef.setInput('scope', scope);
    fixture.componentRef.setInput('keysScope', keysScope);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  it('discoversTheModelsOfEachProviderOnce_andReadsWhatEachFunctionUses', () => {
    const host = render();

    expect(providers['testExisting']).toHaveBeenCalledTimes(2);
    expect(
      panel
        .choices()
        .some(choice => choice.modelId === 'llama-3.1-8b-instant' && !choice.deploymentId),
    ).toBe(true);
    expect(panel.savedDrafts().TUTOR).toEqual({
      principal: 'p1|llama-3.3-70b-versatile',
      backups: ['p2|claude-haiku-5-5'],
    });
    expect(panel.savedDrafts().MODERATOR.principal).toBe('p1|meta-llama/llama-guard-4-12b');
    expect(panel.savedDrafts().EMBEDDING.principal).toBeNull();
    expect(panel.overridesOf('TUTOR')).toBe(1);
    expect(panel.evaluatorState().activeLabel).toBe('claude-haiku-5-5 · Anthropic');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(5);
    expect(host.querySelectorAll('app-chat-moderation-card').length).toBe(1);
  });

  it('theGeneratorIsAPlatformFunction_savedAsASingleModel', () => {
    const host = render();

    expect(panel.savedDrafts().GENERATOR.principal).toBe('p1|llama-3.3-70b-versatile');
    expect(host.textContent).toContain('Generador');
    expect(host.textContent).toContain('Clasificador del tutor');

    panel.save('GENERATOR', { principal: 'p1|meta-llama/llama-guard-4-12b', backups: [] });

    expect(models['saveSingle']).toHaveBeenCalledWith('GENERATOR', 'd2', expect.any(String));
    expect(resources['generator'].reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Generador actualizado', expect.any(String));
  });

  it('aFunctionWithoutModelShowsItEmpty_withoutBreakingTheScreen', () => {
    const host = render();
    resources['generator'].error.set(problem(409));
    resources['generator'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.savedDrafts().GENERATOR).toEqual({ principal: null, backups: [] });
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(5);
    expect(host.textContent).not.toContain('No se pudieron cargar los modelos');
  });

  it('aSingleModelReadThatFailsForAnotherReason_failsTheScreenAndRetriesIt', () => {
    const host = render();
    resources['moderator'].error.set(problem(503));
    resources['moderator'].value.set(undefined);
    resources['generator'].error.set(problem(409));
    resources['generator'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.failed()).toBe(true);
    expect(host.textContent).toContain('No se pudieron cargar los modelos');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(0);

    panel.retry();

    expect(resources['moderator'].reload).toHaveBeenCalled();
    expect(resources['generator'].reload).toHaveBeenCalled();
    expect(resources['embedding'].reload).not.toHaveBeenCalled();
  });

  it('aNetworkFailureOfASingleModelRead_isNotTakenForAMissingModel', () => {
    render();
    resources['embedding'].error.set(new HttpErrorResponse({ status: 0 }));
    fixture.detectChanges();

    expect(panel.failed()).toBe(true);

    resources['embedding'].error.set(new HttpErrorResponse({ status: 409 }));
    fixture.detectChanges();

    expect(panel.failed()).toBe(false);
  });

  it('theChatModeratorIsReadOnly_andItsFailureIsLocalToItsCard', () => {
    const host = render();

    expect(host.textContent).toContain('Moderador del chat');
    expect(host.textContent).toContain('openai/gpt-oss-safeguard-20b');
    expect(panel.chatModerationStatus()?.providers.length).toBe(2);

    resources['chatModeration'].error.set(new Error('down'));
    fixture.detectChanges();

    expect(panel.chatModerationStatus()).toBeNull();
    expect(host.textContent).toContain('No se pudieron cargar los proveedores de moderación');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(5);
  });

  it('aCourseHidesThePlatformOnlyCards', () => {
    const host = render(COURSE);

    expect(panel.functions().map(fn => fn.key)).not.toContain('GENERATOR');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(4);
    expect(host.querySelectorAll('app-chat-moderation-card').length).toBe(0);
  });

  it('savingADiscoveredModelRegistersItFirst', () => {
    render();

    panel.save('TUTOR', { principal: 'p1|llama-3.1-8b-instant', backups: ['p2|claude-haiku-5-5'] });

    expect(providers['registerModel']).toHaveBeenCalledWith(
      GLOBAL_SCOPE,
      'p1',
      'llama-3.1-8b-instant',
      'chat',
    );
    const [principal, backups, key] = models['saveTutor'].mock.calls[0] as [
      string,
      string[],
      string,
    ];
    expect([principal, backups]).toEqual(['d9', ['d3']]);
    expect(key.length).toBeGreaterThan(0);
    expect(resources['tutor'].reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      'Tutor actualizado',
      'Se usa desde la próxima respuesta.',
    );
  });

  it('theEvaluatorIsSavedAsCandidate', () => {
    render();

    panel.save('EVALUATOR', { principal: 'p2|claude-haiku-5-5', backups: [] });

    expect(models['proposeEvaluator']).toHaveBeenCalledWith('d3');
    expect(toast.success).toHaveBeenCalledWith(
      'Candidato guardado',
      'Calibralo para que empiece a evaluar.',
    );
  });

  it('theProposedEvaluatorCandidateIsWhatIsSaved_soItsCardIsNotLeftUnsaved', () => {
    render();
    expect(panel.savedDrafts().EVALUATOR).toEqual({ principal: null, backups: [] });

    resources['candidate'].value.set({
      id: 'd1',
      modelId: 'llama-3.3-70b-versatile',
      credentialName: 'Groq',
    });

    expect(panel.savedDrafts().EVALUATOR).toEqual({
      principal: 'p1|llama-3.3-70b-versatile',
      backups: [],
    });
  });

  it('theProviderLimitIsExplained', () => {
    render();
    providers['registerModel'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'model_limit' } })),
    );

    panel.save('MODERATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

    expect(models['saveSingle']).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'Ese proveedor ya tiene 3 modelos registrados. Quitá uno que no se use o elegí otro proveedor.',
    );
    expect(panel.busy().MODERATOR).toBe(false);
  });

  it('testingAModelRunsItsProviderTest', () => {
    render();

    panel.test('p1|llama-3.3-70b-versatile');
    expect(panel.tests()['p1|llama-3.3-70b-versatile']).toEqual({
      status: 'error',
      message: 'El proveedor ya no ofrece este modelo',
    });

    panel.test('p1|llama-3.1-8b-instant');
    expect(panel.tests()['p1|llama-3.1-8b-instant']).toEqual({ status: 'ok', latencyMs: 50 });
  });

  it('dropsTheEvaluatorCandidate', () => {
    render();
    panel.dropCandidate('d9');
    expect(models['dropEvaluatorCandidate']).toHaveBeenCalledWith('d9');
    expect(resources['candidate'].reload).toHaveBeenCalled();
  });

  it('inACourse_mixesItsKeysWithThePlatformModelsAndSavesForTheCourse', () => {
    const courseCard = {
      ...ANTHROPIC_CARD,
      id: 'c-key',
      displayName: 'Anthropic del curso',
      models: [{ id: 'cd1', modelId: 'claude-haiku-5-5', kind: 'chat' as const }],
    };
    render(COURSE, [courseCard], {
      assignments: [
        {
          function: 'TUTOR',
          source: 'COURSE',
          principalModelDeploymentId: 'cd1',
          backups: [{ modelDeploymentId: 'd1', priority: 1 }],
          activationState: 'ACTIVE',
        },
        {
          function: 'EVALUATOR',
          source: 'GLOBAL',
          principalModelDeploymentId: 'd1',
          backups: [],
          activationState: 'ACTIVE',
        },
      ],
      deployments: [
        { id: 'cd1', provider: 'anthropic', modelId: 'claude-haiku-5-5', state: 'ENABLED' },
        {
          id: 'd1',
          provider: 'openai-compatible',
          modelId: 'llama-3.3-70b-versatile',
          state: 'ENABLED',
        },
      ],
    });

    expect(panel.savedDrafts().TUTOR).toEqual({
      principal: 'c-key|claude-haiku-5-5',
      backups: ['platform|d1'],
    });
    expect(panel.savedDrafts().EVALUATOR).toEqual({ principal: null, backups: [] });
    expect(panel.courseState('TUTOR')).toEqual({
      source: 'COURSE',
      pending: false,
      currentLabel: 'Anthropic del curso · claude-haiku-5-5',
      assignedLabel: '',
    });
    expect(panel.overridesOf('TUTOR')).toBe(0);

    panel.save('TUTOR', { principal: 'c-key|claude-haiku-5-5', backups: ['platform|d1'] });
    expect(models['saveForCourse']).toHaveBeenCalledWith('c1', 'TUTOR', 'cd1', ['d1']);

    panel.reset('TUTOR');
    expect(models['resetForCourse']).toHaveBeenCalledWith('c1', 'TUTOR');
    expect(toast.success).toHaveBeenCalledWith('Tutor vuelve a la configuración global');

    panel.test('platform|d1');
    expect(panel.tests()['platform|d1']).toEqual({
      status: 'error',
      message: 'Lo prueba la administración',
    });
  });

  it('withMyKeys_usarEnEsteCursoAppliesKeyModelAndFunctionsInOneStep', () => {
    const myKey = { ...GROQ_CARD, id: 'k1', displayName: 'Groq personal' };
    render(COURSE, [myKey], {}, MINE_SCOPE);

    expect(providers['cardsResource']).toHaveBeenCalled();
    expect(panel.canSetup()).toBe(true);
    expect(panel.setupKeys()).toEqual([{ id: 'k1', displayName: 'Groq personal' }]);
    expect(panel.setupModels().every(model => model.credentialId === 'k1')).toBe(true);

    panel.openSetup();
    panel.applySetup({
      credentialId: 'k1',
      modelId: 'llama-3.3-70b-versatile',
      kind: 'chat',
      functions: ['TUTOR', 'EVALUATOR'],
    });

    expect(models['applyCourseSetup']).toHaveBeenCalledWith(
      'c1',
      {
        credentialId: 'k1',
        modelId: 'llama-3.3-70b-versatile',
        kind: 'chat',
        functions: ['TUTOR', 'EVALUATOR'],
      },
      expect.any(String),
    );
    expect(panel.setupOpen()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith(
      'Listo: el curso usa llama-3.3-70b-versatile',
      'Para Tutor, Evaluador. El evaluador queda pendiente de calibración.',
    );
  });

  it('aRejectedSetupKeepsTheDrawerOpenWithTheReason', () => {
    render(COURSE, [GROQ_CARD], {}, MINE_SCOPE);
    models['applyCourseSetup'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { detail: 'El modelo usa la key de otro docente' },
          }),
      ),
    );

    panel.openSetup();
    panel.applySetup({ credentialId: 'p1', modelId: 'm', kind: 'chat', functions: ['TUTOR'] });

    expect(panel.setupOpen()).toBe(true);
    expect(panel.setupBusy()).toBe(false);
    expect(panel.setupError()).toBe('El modelo usa la key de otro docente');
  });

  it('aNewKeyTypedInTheSetupIsSavedOnlyTogetherWithTheModelAndTheFunctions', () => {
    render(COURSE, [], {}, MINE_SCOPE);
    let applied = 0;
    panel.applied.subscribe(() => applied++);
    const typed = {
      providerKey: 'openai-compatible',
      displayName: 'Groq personal',
      configuration: { baseUrl: 'https://api.groq.com/openai/v1' },
      secrets: { apiKey: 'gsk_test' },
    };

    panel.openSetup();
    panel.openNewKey();
    expect(panel.setupOpen()).toBe(false);
    expect(panel.newKeyOpen()).toBe(true);

    panel.useNewKey(typed);

    // Tried to learn its models, but not saved: it waits in the setup, already picked.
    expect(providers['testNew']).toHaveBeenCalledWith(MINE_SCOPE, typed);
    expect(panel.newKeyOpen()).toBe(false);
    expect(panel.setupOpen()).toBe(true);
    expect(panel.setupPreselect()).toBe('new');
    expect(panel.setupKeys()).toEqual([
      { id: 'new', displayName: 'Groq personal (nueva, se guarda al aplicar)' },
    ]);
    expect(panel.setupModels().map(model => [model.credentialId, model.modelId])).toEqual([
      ['new', 'gpt-oss-120b'],
    ]);

    panel.applySetup({
      credentialId: 'new',
      modelId: 'gpt-oss-120b',
      kind: 'chat',
      functions: ['TUTOR'],
    });

    expect(models['applyCourseSetup']).toHaveBeenCalledWith(
      'c1',
      {
        credentialId: null,
        newCredential: typed,
        modelId: 'gpt-oss-120b',
        kind: 'chat',
        functions: ['TUTOR'],
      },
      expect.any(String),
    );
    expect(panel.pendingKey()).toBeNull();
    expect(applied).toBe(1);
  });

  it('aRetryOfTheSameSetupKeepsItsIdempotencyKey_andAnotherSetupGetsANewOne', () => {
    render(COURSE, [GROQ_CARD], {}, MINE_SCOPE);
    models['applyCourseSetup'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 0 })),
    );
    const setup = {
      credentialId: 'p1',
      modelId: 'm',
      kind: 'chat' as const,
      functions: ['TUTOR' as const],
    };

    panel.openSetup();
    panel.applySetup(setup);
    panel.applySetup(setup);
    panel.applySetup({ ...setup, functions: ['MODERATOR'] });

    const keys = models['applyCourseSetup'].mock.calls.map((call: unknown[]) => call[2] as string);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('aRejectedNewKeyStaysInTheProviderFormWithTheReason', () => {
    render(COURSE, [], {}, MINE_SCOPE);
    providers['testNew'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { detail: 'El proveedor respondió HTTP 401' },
          }),
      ),
    );

    panel.openSetup();
    panel.openNewKey();
    panel.useNewKey({
      providerKey: 'openai-compatible',
      displayName: 'Mala',
      configuration: {},
      secrets: {},
    });

    expect(panel.newKeyOpen()).toBe(true);
    expect(panel.pendingKey()).toBeNull();
    expect(panel.newKeyTest()).toEqual({ status: 'error', message: 'Rechazada por el proveedor' });
    expect(panel.newKeyError()?.body).toContain('HTTP 401');
  });

  it('tooManyConnectionTestsSaysToWait_andClosingTheSetupDropsTheNewKey', () => {
    render(COURSE, [], {}, MINE_SCOPE);
    providers['testNew'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 429, error: { error: 'rate_limited' } })),
    );

    panel.openSetup();
    panel.openNewKey();
    panel.testNewKey({ providerKey: 'openai-compatible', configuration: {}, secrets: {} });
    expect(panel.newKeyTest()).toEqual({
      status: 'error',
      message: 'Demasiadas pruebas, esperá un momento',
    });

    panel.useNewKey({ providerKey: 'fake', displayName: 'Fake', configuration: {}, secrets: {} });
    expect(panel.pendingKey()).not.toBeNull();
    panel.closeSetup();
    expect(panel.pendingKey()).toBeNull();

    panel.openSetup();
    panel.openNewKey();
    panel.closeNewKey();
    expect(panel.setupOpen()).toBe(true);
  });

  it('withoutMyKeysThereIsNoSetup', () => {
    render(COURSE, []);

    expect(panel.canSetup()).toBe(false);
  });

  it('aCourseFunctionSaysWhoAssignedItAndWhen', () => {
    const assignment = (fn: CourseAssignment['function'], by: string): CourseAssignment => ({
      function: fn,
      source: 'COURSE',
      principalModelDeploymentId: 'd1',
      backups: [],
      activationState: 'ACTIVE',
      assignedByUserId: by,
      assignedAt: '2026-10-16T12:00:00Z',
    });
    render(COURSE, [], {
      assignments: [assignment('TUTOR', 'me'), assignment('MODERATOR', 'other-teacher')],
    });

    expect(panel.courseState('TUTOR')?.assignedLabel).toBe('Asignado por vos el 16/10/2026');
    expect(panel.courseState('MODERATOR')?.assignedLabel).toBe(
      'Asignado por otro docente el 16/10/2026',
    );
  });

  it('aCourseEvaluatorWaitsForItsCalibration', () => {
    render(COURSE, [], {
      assignments: [
        {
          function: 'EVALUATOR',
          source: 'COURSE',
          principalModelDeploymentId: 'd1',
          backups: [],
          activationState: 'PENDING_CALIBRATION',
        },
      ],
      deployments: [
        {
          id: 'd1',
          provider: 'openai-compatible',
          modelId: 'llama-3.3-70b-versatile',
          state: 'ENABLED',
        },
      ],
    });

    expect(panel.courseState('EVALUATOR')?.pending).toBe(true);
    panel.save('EVALUATOR', { principal: 'platform|d1', backups: [] });
    expect(toast.success).toHaveBeenCalledWith(
      'Evaluador actualizado',
      'Queda pendiente de la calibración del curso.',
    );
  });

  it('aCourseFunctionWithoutPrincipalShowsNoModelInUse_notADiscoveredOne', () => {
    render(COURSE, [GROQ_CARD], {
      assignments: [
        {
          function: 'MODERATOR',
          source: 'GLOBAL',
          principalModelDeploymentId: null,
          backups: [],
          activationState: 'ACTIVE',
        },
      ],
    });

    expect(panel.choices().some(choice => choice.deploymentId === null)).toBe(true);
    expect(panel.courseState('MODERATOR')?.currentLabel).toBe('');
  });

  it('theBackgroundDiscoverySkipsDisabledKeys_andDoesNotToastItsFailures', () => {
    render(GLOBAL_SCOPE, [GROQ_CARD, { ...ANTHROPIC_CARD, state: 'DISABLED' }]);

    expect(providers['testExisting']).toHaveBeenCalledTimes(1);
    expect(providers['testExisting']).toHaveBeenCalledWith(GLOBAL_SCOPE, 'p1', { quiet: true });
  });

  it('theModelsOfEachProviderAreAskedAgainOnlyWhenTheKeysChange', () => {
    render();
    expect(providers['testExisting']).toHaveBeenCalledTimes(2);

    resources['cards'].value.set([GROQ_CARD, ANTHROPIC_CARD]);
    TestBed.tick();
    expect(providers['testExisting']).toHaveBeenCalledTimes(2);

    panel.refreshKeys();
    resources['cards'].value.set([GROQ_CARD, ANTHROPIC_CARD]);
    TestBed.tick();
    expect(resources['cards'].reload).toHaveBeenCalled();
    expect(providers['testExisting']).toHaveBeenCalledTimes(4);
  });

  it('aFailedLoadOffersRetry', () => {
    const host = render();
    resources['cards'].error.set(new Error('down'));
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudieron cargar los modelos');
    panel.retry();
    expect(resources['cards'].reload).toHaveBeenCalled();
  });
});
