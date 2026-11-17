import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { AuthService } from '../../../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { LoggerService } from '../../../../../../core/logger/logger.service';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  ANTHROPIC_CARD,
  GROQ_CARD,
} from '../../../09-llm-providers/data-access/llm-provider.fixture';
import {
  GLOBAL_SCOPE,
  ConnectionTest,
  LlmScope,
  ProviderCard,
} from '../../../09-llm-providers/data-access/llm-provider.models';
import {
  FakeHttpResource,
  fakeHttpResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import {
  CourseAssignment,
  CourseDeployment,
  EvaluatorDeployment,
} from '../../data-access/function-models.models';
import {
  ChatStreamEvent,
  EmptyChatMessageError,
  LongChatMessageError,
  MAX_CHAT_MESSAGE_LENGTH,
} from '../../data-access/chat-stream';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { ByokModelsService } from '../../data-access/byok-models.service';
import { FunctionModesService } from '../../data-access/function-modes.service';
import { PracticalGraderModelsService } from '../../data-access/practical-grader-models.service';
import { LlmFunctionsPanelComponent } from './llm-functions-panel.component';

const COURSE: LlmScope = { kind: 'course', courseId: 'c1' };

/** What the interceptor throws for a ProblemDetail with that status. */
const problem = (status: number, code?: string): ApiError =>
  new ApiError(
    {
      type: 'about:blank',
      title: 'x',
      status,
      detail: 'x',
      instance: '/x',
      requestId: 'r1',
      ...(code ? { code } : {}),
    },
    null,
  );

describe('LlmFunctionsPanelComponent', () => {
  let fixture: ComponentFixture<LlmFunctionsPanelComponent>;
  let panel: LlmFunctionsPanelComponent;
  let providers: Record<string, ReturnType<typeof vi.fn>>;
  let models: Record<string, ReturnType<typeof vi.fn>>;
  let modesApi: Record<string, ReturnType<typeof vi.fn>>;
  let byokApi: Record<string, ReturnType<typeof vi.fn>>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let logger: { warn: ReturnType<typeof vi.fn> };
  let resources: Record<string, FakeHttpResource<unknown>>;
  let canWriteCatalog = true;
  let canReadCalibration = true;

  function render(
    scope: LlmScope = GLOBAL_SCOPE,
    cards: readonly ProviderCard[] = [GROQ_CARD, ANTHROPIC_CARD],
    course: { assignments?: CourseAssignment[]; deployments?: CourseDeployment[] } = {},
  ): HTMLElement {
    resources = {
      cards: fakeHttpResource<readonly ProviderCard[]>(cards),
      tutor: fakeHttpResource({
        principalModelDeploymentId: 'd1',
        backups: [{ modelDeploymentId: 'd3', priority: 1 }],
      }),
      code_agent: fakeHttpResource({
        principalModelDeploymentId: 'd2',
        backups: [{ modelDeploymentId: 'd1', priority: 1 }],
      }),
      moderator: fakeHttpResource({ modelDeploymentId: 'd2' }),
      practical_grader: fakeHttpResource({ modelDeploymentId: 'd1' }),
      generator: fakeHttpResource({ modelDeploymentId: 'd1' }),
      authoring: fakeHttpResource({ modelDeploymentId: 'd3' }),
      open_answer_grader: fakeHttpResource({ modelDeploymentId: 'd2' }),
      agent: fakeHttpResource({ modelDeploymentId: 'd1', inheritedFrom: 'TUTOR' }),
      embedding: fakeHttpResource(undefined),
      chatModerationChain: fakeHttpResource(undefined),
      active: fakeHttpResource({
        id: 'd3',
        modelId: 'claude-haiku-5-5',
        credentialName: 'Anthropic',
      }),
      candidate: fakeHttpResource(null),
      places: fakeHttpResource([]),
      overrides: fakeHttpResource([
        { function: 'TUTOR', courseCohortId: 'c1', activationState: 'ACTIVE' },
      ]),
      assignments: fakeHttpResource(course.assignments ?? []),
      deployments: fakeHttpResource(course.deployments ?? []),
      modes: fakeHttpResource([
        { function: 'tutor', mode: 'ORGANIZATION', updatedAt: null, updatedBy: null },
        { function: 'moderator', mode: 'ORGANIZATION', updatedAt: null, updatedBy: null },
      ]),
      byok: fakeHttpResource([
        {
          deploymentId: 'b1',
          provider: 'openai',
          modelId: 'gpt-x',
          displayName: 'GPT X',
          tutorEnabled: false,
          codeAgentEnabled: false,
        },
      ]),
    };
    modesApi = {
      resource: vi.fn(() => resources['modes']),
      setMode: vi.fn((fn: string, mode: string) =>
        of({ function: fn, mode, updatedAt: null, updatedBy: 'me' }),
      ),
    };
    byokApi = {
      resource: vi.fn(() => resources['byok']),
      save: vi.fn((request: { models: unknown[] }) =>
        of(
          (request.models as { deploymentId: string }[]).map(m => ({
            ...m,
            provider: 'openai',
            modelId: 'gpt-x',
            displayName: 'GPT X',
          })),
        ),
      ),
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
    };
    models = {
      tutorResource: vi.fn(() => resources['tutor']),
      chainResource: vi.fn((fn: string) => resources[fn.toLowerCase()]),
      singleResource: vi.fn((fn: string) => resources[fn.toLowerCase()]),
      chatModerationChainResource: vi.fn(() => resources['chatModerationChain']),
      saveChatModeration: vi.fn(() => of({})),
      activeEvaluatorResource: vi.fn(() => resources['active']),
      evaluatorCandidateResource: vi.fn(() => resources['candidate']),
      evaluatorPlacesResource: vi.fn(() => resources['places']),
      overridesResource: vi.fn(() => resources['overrides']),
      courseAssignmentsResource: vi.fn(() => resources['assignments']),
      courseDeploymentsResource: vi.fn(() => resources['deployments']),
      saveTutor: vi.fn(() => of({})),
      saveChain: vi.fn(() => of({})),
      saveSingle: vi.fn(() => of({})),
      proposeEvaluator: vi.fn(() => of({})),
      // The evaluator in use holds slot 3; slots 1 and 2 are free, as in production on 2026-10-26.
      listEvaluatorCandidates: vi.fn(() =>
        of([
          {
            id: 'd3',
            credentialId: 'p2',
            credentialName: 'Anthropic',
            modelId: 'claude-haiku-5-5',
            state: 'ACTIVE',
            createdAt: '2026-10-01T00:00:00Z',
            candidateSlot: 3,
          },
        ]),
      ),
      createEvaluatorCandidate: vi.fn(() => of({ id: 'd10', candidateSlot: 1 })),
      dropEvaluatorCandidate: vi.fn(() => of(undefined)),
      saveForCourse: vi.fn(() => of({})),
      resetForCourse: vi.fn(() => of({})),
      inheritAgentFromTutor: vi.fn(() => of(undefined)),
      chatStream: vi.fn(() =>
        of(
          { type: 'delta' as const, text: 'Hola ' },
          { type: 'delta' as const, text: 'mundo' },
          { type: 'done' as const, tokens: { inputTokens: 3, outputTokens: 2 } },
        ),
      ),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    logger = { warn: vi.fn() };
    TestBed.configureTestingModule({
      imports: [LlmFunctionsPanelComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideSystemSettingsTesting(),
        { provide: LlmProvidersService, useValue: providers },
        { provide: FunctionModelsService, useValue: models },
        { provide: FunctionModesService, useValue: modesApi },
        { provide: ByokModelsService, useValue: byokApi },
        {
          provide: PracticalGraderModelsService,
          useValue: { resource: () => fakeHttpResource<unknown>([]), save: vi.fn(() => of([])) },
        },
        { provide: ToastService, useValue: toast },
        { provide: LoggerService, useValue: logger },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'me' }) } },
        {
          provide: PermissionsService,
          useValue: {
            can: (flag: string) =>
              flag === 'viewAiCalibration' ? canReadCalibration : canWriteCatalog,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(LlmFunctionsPanelComponent);
    panel = fixture.componentInstance;
    fixture.componentRef.setInput('scope', scope);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  describe('anOrganizationWithoutProviders', () => {
    it('saysItHasNoAiConfiguredAndLinksToTheProviders', () => {
      const host = render(GLOBAL_SCOPE, []);
      fixture.detectChanges();

      expect(panel.organizationWithoutAi()).toBe(true);
      const notice = host.querySelector('.no-ai');
      expect(notice?.textContent).toContain('Tu organización no tiene IA configurada');
      expect(notice?.querySelector('a')?.getAttribute('href')).toBe('/admin/llm/providers');
    });

    it('saysNothingWhileTheProvidersLoad', () => {
      render(GLOBAL_SCOPE, []);
      resources['cards'].value.set(undefined);
      resources['cards'].isLoading.set(true);

      expect(panel.organizationWithoutAi()).toBe(false);
    });

    it('saysNothingWhenTheProvidersCannotBeRead', () => {
      render(GLOBAL_SCOPE, []);
      resources['cards'].error.set(problem(503));

      expect(panel.organizationWithoutAi()).toBe(false);
    });

    it('saysNothingWhenItHasAProvider', () => {
      const host = render();
      fixture.detectChanges();

      expect(panel.organizationWithoutAi()).toBe(false);
      expect(host.querySelector('.no-ai')).toBeNull();
    });

    it('aCourseWithoutKeysOfItsOwnIsNotAnOrganizationWithoutAi', () => {
      render(COURSE, []);

      expect(panel.organizationWithoutAi()).toBe(false);
    });
  });

  it('thePlatformEvaluatorIsReadOnlyWithoutTheCatalogWriteCode', () => {
    canWriteCatalog = false;
    render();

    expect(panel.editable('EVALUATOR')).toBe(false);
    expect(panel.editable('TUTOR')).toBe(true);
    canWriteCatalog = true;
  });

  it('readsTheCalibrationTargetOnlyWithTheCalibrationReadCode', () => {
    render();
    const when = (models['evaluatorCandidateResource'].mock.calls[0] as [() => boolean])[0];
    expect(when()).toBe(true);

    canReadCalibration = false;
    expect(when()).toBe(false);
    canReadCalibration = true;
  });

  it('aCourseEvaluatorStaysEditableWithoutTheCatalogWriteCode', () => {
    canWriteCatalog = false;
    render(COURSE);

    expect(panel.editable('EVALUATOR')).toBe(true);
    canWriteCatalog = true;
  });

  function renderCourseWithModel(): void {
    const courseCard: ProviderCard = {
      ...ANTHROPIC_CARD,
      id: 'c-key',
      displayName: 'Anthropic del curso',
      models: [{ id: 'cd1', modelId: 'claude-haiku-5-5', kind: 'chat' }],
    };
    render(COURSE, [courseCard], {
      deployments: [
        {
          id: 'cd1',
          provider: 'anthropic',
          modelId: 'claude-haiku-5-5',
          state: 'ENABLED',
        },
      ],
    });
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
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(10);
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
    expect(toast.success).toHaveBeenCalledWith(
      'Generador teóricos actualizado',
      expect.any(String),
    );
  });

  it('thePracticalGraderHasItsOwnModel_savedAsASingleModel', () => {
    const host = render();

    expect(panel.savedDrafts().PRACTICAL_GRADER.principal).toBe('p1|llama-3.3-70b-versatile');
    expect(host.textContent).toContain('Evaluador Práctico');

    panel.save('PRACTICAL_GRADER', { principal: 'p1|meta-llama/llama-guard-4-12b', backups: [] });

    expect(models['saveSingle']).toHaveBeenCalledWith('PRACTICAL_GRADER', 'd2', expect.any(String));
    expect(resources['practical_grader'].reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      'Evaluador Práctico actualizado',
      expect.any(String),
    );
  });

  it('theChatModeratorSitsRightBeforeThePracticalGrader_soTheyShareARow', () => {
    const host = render();

    const moderator = host.querySelector('app-chat-moderation-card');
    const next = moderator?.nextElementSibling;

    expect(next?.tagName.toLowerCase()).toBe('app-llm-function-card');
    expect(next?.textContent).toContain('Evaluador Práctico');
    expect(panel.functions().map(fn => fn.key)).toEqual([
      'TUTOR',
      'AGENT',
      'CODE_AGENT',
      'MODERATOR',
      'EVALUATOR',
      'OPEN_ANSWER_GRADER',
      'GENERATOR',
      'AUTHORING',
      'PRACTICAL_GRADER',
      'EMBEDDING',
    ]);
  });

  describe('reordering and viewing the cards', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    const ids = (): string[] => panel.items().map(item => item.id);

    it('theChatModeratorIsOneMoreCardInTheDefaultOrder', () => {
      render();

      expect(ids()).toEqual([
        'TUTOR',
        'AGENT',
        'CODE_AGENT',
        'MODERATOR',
        'EVALUATOR',
        'OPEN_ANSWER_GRADER',
        'GENERATOR',
        'AUTHORING',
        'CHAT_MODERATION',
        'PRACTICAL_GRADER',
        'EMBEDDING',
      ]);
    });

    it('draggingACard_changesTheOrder_andTheNextVisitFindsItThere', () => {
      const host = render();

      panel.drop({ previousIndex: 8, currentIndex: 0 } as never);
      fixture.detectChanges();

      expect(ids().slice(0, 3)).toEqual(['CHAT_MODERATION', 'TUTOR', 'AGENT']);
      expect(host.querySelector('.grid')?.firstElementChild?.tagName.toLowerCase()).toBe(
        'app-chat-moderation-card',
      );

      // A new visit reads the saved order.
      fixture.destroy();
      TestBed.resetTestingModule();
      render();
      expect(ids().slice(0, 3)).toEqual(['CHAT_MODERATION', 'TUTOR', 'AGENT']);
    });

    it('theHandleOfACardMovesItOnePlaceWithTheKeyboard_andTheEndsDoNotMove', () => {
      render();

      panel.moveCard(1, -1);
      expect(ids().slice(0, 2)).toEqual(['AGENT', 'TUTOR']);
      panel.moveCard(0, -1);
      expect(ids().slice(0, 2)).toEqual(['AGENT', 'TUTOR']);
      panel.moveCard(10, 1);
      expect(ids().at(-1)).toBe('EMBEDDING');
    });

    it('theListIsTheSameCardsInOneColumn_andTheChoiceIsKept', () => {
      const host = render();
      expect(host.querySelector('.grid')?.classList.contains('is-list')).toBe(false);

      panel.setView('list');
      fixture.detectChanges();

      expect(host.querySelector('.grid')?.classList.contains('is-list')).toBe(true);
      expect(host.querySelectorAll('.function.is-row').length).toBe(11);
      expect(localStorage.getItem('tpi.view.admin.llmModels')).toBe('list');
    });
  });

  it('theOpenAnswerGraderHasItsOwnModel_savedAsASingleModel', () => {
    const host = render();

    expect(panel.savedDrafts().OPEN_ANSWER_GRADER.principal).toBe(
      'p1|meta-llama/llama-guard-4-12b',
    );
    expect(host.textContent).toContain('Evaluador Teórico');

    panel.save('OPEN_ANSWER_GRADER', { principal: 'p2|claude-haiku-5-5', backups: [] });

    expect(models['saveSingle']).toHaveBeenCalledWith(
      'OPEN_ANSWER_GRADER',
      expect.any(String),
      expect.any(String),
    );
    expect(resources['open_answer_grader'].reload).toHaveBeenCalled();
  });

  it('anLlmServiceWithoutTheOpenAnswerGrader_hidesItsCardWithoutBreakingTheScreen', () => {
    const host = render();
    resources['open_answer_grader'].error.set(problem(400));
    resources['open_answer_grader'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.functions().map(fn => fn.key)).not.toContain('OPEN_ANSWER_GRADER');
    expect(host.textContent).not.toContain('Evaluador Teórico');
    expect(host.textContent).not.toContain('No se pudieron cargar los modelos');
  });

  describe('theAgent', () => {
    it('withoutAModelOfItsOwn_usesTheTutorsAndSavesNothing', () => {
      const host = render();

      expect(panel.agentInheritedFrom()).toBe('TUTOR');
      expect(panel.agentHasOwnModel()).toBe(false);
      expect(panel.agentInheritedLabel()).toContain('llama-3.3-70b-versatile');
      expect(panel.savedDrafts().AGENT).toEqual({ principal: null, backups: [] });
      expect(host.textContent).toContain('Agente');
      expect(host.textContent).toContain('Usa el modelo del Tutor');
    });

    it('withAModelOfItsOwn_canGoBackToTheTutorsOne', () => {
      render();
      resources['agent'].value.set({ modelDeploymentId: 'd2', inheritedFrom: null });
      fixture.detectChanges();
      TestBed.tick();

      expect(panel.agentHasOwnModel()).toBe(true);
      expect(panel.savedDrafts().AGENT.principal).toBe('p1|meta-llama/llama-guard-4-12b');

      panel.reset('AGENT');

      expect(models['inheritAgentFromTutor']).toHaveBeenCalled();
      expect(resources['agent'].reload).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('El agente vuelve a usar el modelo del tutor.');
    });

    it('savesItsOwnModelAsASingleModel', () => {
      render();

      panel.save('AGENT', { principal: 'p1|meta-llama/llama-guard-4-12b', backups: [] });

      expect(models['saveSingle']).toHaveBeenCalledWith('AGENT', 'd2', expect.any(String));
      expect(resources['agent'].reload).toHaveBeenCalled();
    });

    it('anInheritanceThatCannotBeUndone_showsTheProblemAndKeepsTheModel', () => {
      render();
      resources['agent'].value.set({ modelDeploymentId: 'd2', inheritedFrom: null });
      models['inheritAgentFromTutor'].mockReturnValue(throwError(() => problem(500)));

      panel.reset('AGENT');

      expect(toast.error).toHaveBeenCalled();
      expect(panel.busy().AGENT).toBe(false);
    });
  });

  describe('theCodeAgent', () => {
    it('withoutAModel_showsItDisabled_andNeverBreaksTheScreen', () => {
      const host = render();
      resources['code_agent'].error.set(problem(404, 'LLM_MODEL_NOT_ASSIGNED'));
      // Like the real httpResource, value() throws while the resource is in error.
      (resources['code_agent'] as unknown as { value: () => never }).value = (): never => {
        throw new Error('ResourceValueError: code_agent');
      };

      expect(() => fixture.detectChanges()).not.toThrow();
      expect(panel.failed()).toBe(false);
      expect(panel.savedDrafts().CODE_AGENT).toEqual({ principal: null, backups: [] });
      expect(host.textContent).toContain('Agente de código');
      expect(host.textContent).toContain('el agente de código está deshabilitado');
      expect(host.textContent).not.toContain('No se pudieron cargar los modelos');
    });

    it('whileTheChainLoads_doesNotFlashTheDisabledText', () => {
      const host = render();
      resources['code_agent'].error.set(problem(404, 'LLM_MODEL_NOT_ASSIGNED'));
      resources['code_agent'].isLoading.set(true);
      fixture.detectChanges();
      expect(host.textContent).not.toContain('el agente de código está deshabilitado');

      resources['code_agent'].isLoading.set(false);
      fixture.detectChanges();
      expect(host.textContent).toContain('el agente de código está deshabilitado');
    });

    it('theFirstAssignmentFromTheEmptyState_savesAndAfterTheReloadShowsTheChain', () => {
      const host = render();
      resources['code_agent'].error.set(problem(404, 'LLM_MODEL_NOT_ASSIGNED'));
      fixture.detectChanges();
      expect(panel.savedDrafts().CODE_AGENT).toEqual({ principal: null, backups: [] });

      panel.save('CODE_AGENT', {
        principal: 'p1|llama-3.3-70b-versatile',
        backups: ['p2|claude-haiku-5-5'],
      });
      expect(models['saveChain']).toHaveBeenCalledWith(
        'CODE_AGENT',
        'd1',
        ['d3'],
        expect.any(String),
      );
      expect(resources['code_agent'].reload).toHaveBeenCalled();

      // The reload now finds the chain.
      resources['code_agent'].error.set(undefined);
      resources['code_agent'].value.set({
        principalModelDeploymentId: 'd1',
        backups: [{ modelDeploymentId: 'd3', priority: 1 }],
      });
      fixture.detectChanges();
      expect(panel.savedDrafts().CODE_AGENT).toEqual({
        principal: 'p1|llama-3.3-70b-versatile',
        backups: ['p2|claude-haiku-5-5'],
      });
      expect(host.textContent).not.toContain('el agente de código está deshabilitado');
    });

    it('aFailedFirstSave_showsTheError_andLeavesTheAgentDisabledWithoutAFakeChain', () => {
      const host = render();
      resources['code_agent'].error.set(problem(404, 'LLM_MODEL_NOT_ASSIGNED'));
      fixture.detectChanges();
      models['saveChain'].mockReturnValue(throwError(() => problem(500)));

      panel.save('CODE_AGENT', { principal: 'p1|llama-3.3-70b-versatile', backups: [] });
      fixture.detectChanges();

      expect(toast.error).toHaveBeenCalled();
      expect(panel.failed()).toBe(false);
      expect(panel.savedDrafts().CODE_AGENT).toEqual({ principal: null, backups: [] });
      expect(host.textContent).toContain('el agente de código está deshabilitado');
    });

    it('aFailureOtherThanNoModel_failsTheScreenInsteadOfShowingItDisabled', () => {
      const host = render();
      resources['code_agent'].error.set(problem(500));
      resources['code_agent'].value.set(undefined);
      fixture.detectChanges();

      expect(panel.failed()).toBe(true);
      expect(host.textContent).toContain('No se pudieron cargar los modelos');
      expect(host.querySelectorAll('app-llm-function-card').length).toBe(0);

      panel.retry();

      expect(resources['code_agent'].reload).toHaveBeenCalled();
    });

    it('shows a disabled chain and its models without changing enabled on save', () => {
      const host = render();
      resources['code_agent'].value.set({
        enabled: false,
        principalModelDeploymentId: 'd1',
        backups: [{ modelDeploymentId: 'd3', priority: 1 }],
      });
      fixture.detectChanges();
      const card = host.querySelector('#function-CODE_AGENT')?.closest('app-llm-function-card');
      expect(card?.textContent).toContain('llama-3.3-70b-versatile');
      expect(card?.textContent).toContain('1 respaldo');
      expect(card?.textContent).toContain(
        'Guardar cambia los modelos, pero lo mantiene deshabilitado',
      );
      panel.save('CODE_AGENT', {
        principal: 'p1|llama-3.3-70b-versatile',
        backups: ['p2|claude-haiku-5-5'],
      });
      expect(models['saveChain']).toHaveBeenCalledWith(
        'CODE_AGENT',
        'd1',
        ['d3'],
        expect.any(String),
      );
      resources['code_agent'].value.set({
        enabled: true,
        principalModelDeploymentId: 'd1',
        backups: [],
      });
      fixture.detectChanges();
      expect(card?.textContent).not.toContain(
        'Guardar cambia los modelos, pero lo mantiene deshabilitado',
      );
    });

    it('withAChain_showsThePrincipalAndTheBackups', () => {
      render();

      expect(panel.savedDrafts().CODE_AGENT).toEqual({
        principal: 'p1|meta-llama/llama-guard-4-12b',
        backups: ['p1|llama-3.3-70b-versatile'],
      });
    });

    it('savesTheChainWithItsBackups_andNeverAsTheTutor', () => {
      render();

      panel.save('CODE_AGENT', {
        principal: 'p1|llama-3.3-70b-versatile',
        backups: ['p2|claude-haiku-5-5'],
      });

      expect(models['saveChain']).toHaveBeenCalledWith(
        'CODE_AGENT',
        'd1',
        ['d3'],
        expect.any(String),
      );
      expect(models['saveTutor']).not.toHaveBeenCalled();
      expect(resources['code_agent'].reload).toHaveBeenCalled();
    });
  });

  it('thePracticalGeneratorHasItsOwnModel_savedAsASingleModel', () => {
    const host = render();

    expect(panel.savedDrafts().AUTHORING.principal).toBe('p2|claude-haiku-5-5');
    expect(host.textContent).toContain('Generador prácticos');
    expect(host.textContent).toContain('Generador teóricos');

    panel.save('AUTHORING', { principal: 'p1|meta-llama/llama-guard-4-12b', backups: [] });

    expect(models['saveSingle']).toHaveBeenCalledWith('AUTHORING', 'd2', expect.any(String));
    expect(resources['authoring'].reload).toHaveBeenCalled();
  });

  it('anLlmServiceWithoutThePracticalGenerator_hidesItsCardWithoutBreakingTheScreen', () => {
    const host = render();
    resources['authoring'].error.set(problem(400));
    resources['authoring'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.functions().map(fn => fn.key)).not.toContain('AUTHORING');
    expect(host.textContent).not.toContain('Generador prácticos');
    expect(host.textContent).not.toContain('No se pudieron cargar los modelos');
  });

  it('aPracticalGraderAnswering503_showsItsCardEmpty_soItsModelCanBeAssigned', () => {
    const host = render();
    resources['practical_grader'].error.set(problem(503));
    resources['practical_grader'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.failed()).toBe(false);
    expect(host.textContent).toContain('Evaluador Práctico');
    expect(panel.savedDrafts().PRACTICAL_GRADER).toEqual({ principal: null, backups: [] });
  });

  it('aPracticalGraderThatCannotBeRead_hidesItsCardAndKeepsTheChatModerator', () => {
    const host = render();
    resources['practical_grader'].error.set(problem(500));
    resources['practical_grader'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.failed()).toBe(false);
    expect(host.textContent).not.toContain('No se pudieron cargar los modelos');
    expect(host.textContent).not.toContain('Evaluador Práctico');
    const moderator = host.querySelector('app-chat-moderation-card');
    expect(moderator?.nextElementSibling?.textContent).toContain('RAG');
  });

  it('thePracticalGeneratorWithoutModel_showsItsCardEmpty', () => {
    render();
    resources['authoring'].error.set(problem(409));
    resources['authoring'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.functions().map(fn => fn.key)).toContain('AUTHORING');
    expect(panel.savedDrafts().AUTHORING).toEqual({ principal: null, backups: [] });
  });

  describe('inACourse', () => {
    const assignment = (fn: CourseAssignment['function']): CourseAssignment => ({
      function: fn,
      source: 'GLOBAL',
      principalModelDeploymentId: 'd1',
      backups: [],
      activationState: 'ACTIVE',
    });

    it('authoringAndThePracticalGraderComeFromTheCourseAssignments_notFromTheGlobalRead', () => {
      const host = render(COURSE, [GROQ_CARD], {
        assignments: [assignment('AUTHORING'), assignment('PRACTICAL_GRADER')],
      });

      // The global read must stay off in a course: a teacher gets 403 on it.
      for (const fn of ['AUTHORING', 'PRACTICAL_GRADER']) {
        const call = models['singleResource'].mock.calls.find(args => args[0] === fn);
        expect((call?.[1] as () => boolean)()).toBe(false);
      }
      expect(panel.functions().map(fn => fn.key)).toEqual(
        expect.arrayContaining(['AUTHORING', 'PRACTICAL_GRADER']),
      );
      expect(host.textContent).toContain('Generador prácticos');
      expect(host.textContent).toContain('Evaluador Práctico');
    });

    it('aFunctionTheCourseAssignmentsLackIsHidden_evenIfTheGlobalReadSucceeds', () => {
      render(COURSE, [GROQ_CARD], { assignments: [assignment('TUTOR')] });

      const keys = panel.functions().map(fn => fn.key);
      expect(keys).not.toContain('AUTHORING');
      expect(keys).not.toContain('PRACTICAL_GRADER');
    });

    it('anAssignmentWithoutBackups_doesNotBreakThePanel', () => {
      const { backups: _omitted, ...bare } = assignment('AUTHORING');
      render(COURSE, [GROQ_CARD], {
        assignments: [{ ...bare, source: 'COURSE' } as CourseAssignment],
      });

      expect(panel.savedDrafts().AUTHORING.backups).toEqual([]);
    });

    // The backend lists the Code agent for every course; the card shows whenever the list brings it.
    it('theCodeAgentShowsWhenTheCourseListBringsIt_andSavesItsBackups', () => {
      render(COURSE, [GROQ_CARD, ANTHROPIC_CARD], { assignments: [assignment('TUTOR')] });
      expect(panel.functions().map(fn => fn.key)).not.toContain('CODE_AGENT');

      resources['assignments'].value.set([assignment('TUTOR'), assignment('CODE_AGENT')]);
      fixture.detectChanges();
      expect(panel.functions().map(fn => fn.key)).toContain('CODE_AGENT');

      panel.save('CODE_AGENT', {
        principal: 'p1|llama-3.3-70b-versatile',
        backups: ['p2|claude-haiku-5-5'],
      });

      expect(models['saveForCourse']).toHaveBeenCalledWith('c1', 'CODE_AGENT', 'd1', ['d3']);
      expect(models['saveChain']).not.toHaveBeenCalled();
    });

    it('theCodeAgentWithoutAnyModelInACourse_saysItIsDisabled', () => {
      const host = render(COURSE, [GROQ_CARD], {
        assignments: [{ ...assignment('CODE_AGENT'), principalModelDeploymentId: null }],
      });

      const card = host.querySelector('#function-CODE_AGENT')?.closest('app-llm-function-card');
      expect(card?.textContent).toContain('el agente de código está deshabilitado');
      expect(card?.textContent).not.toContain('Ninguno');
      expect(card?.textContent).not.toContain('Usa la configuración global');
    });

    it('resettingTheCodeAgentInACourse_deletesItsOwnAssignment', () => {
      render(COURSE, [GROQ_CARD], { assignments: [assignment('CODE_AGENT')] });

      panel.reset('CODE_AGENT');

      expect(models['resetForCourse']).toHaveBeenCalledWith('c1', 'CODE_AGENT');
    });

    it('inTheMineScope_theGlobalOnlyCardsStayHidden', () => {
      render({ kind: 'mine' });

      const keys = panel.functions().map(fn => fn.key);
      expect(keys).not.toContain('AUTHORING');
      expect(keys).not.toContain('PRACTICAL_GRADER');
    });

    it('savingAuthoring_goesThroughTheCourseEndpointWithoutBackups', () => {
      render(COURSE, [GROQ_CARD], { assignments: [assignment('AUTHORING')] });

      panel.save('AUTHORING', { principal: 'p1|llama-3.3-70b-versatile', backups: [] });

      expect(models['saveForCourse']).toHaveBeenCalledWith('c1', 'AUTHORING', 'd1', []);
      expect(models['saveSingle']).not.toHaveBeenCalled();
    });
  });

  it('aFunctionWithoutModelShowsItEmpty_withoutBreakingTheScreen', () => {
    const host = render();
    resources['generator'].error.set(problem(409));
    resources['generator'].value.set(undefined);
    fixture.detectChanges();

    expect(panel.savedDrafts().GENERATOR).toEqual({ principal: null, backups: [] });
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(10);
    expect(host.textContent).not.toContain('No se pudieron cargar los modelos');
  });

  it('aTutorWithoutModel_isEmpty_andNeverBreaksTheScreenOrDuplicatesTheChatModerator', () => {
    const host = render();
    // Like the real httpResource of Angular 22, value() throws while the resource is in error.
    const failedRead = (name: string): void => {
      resources[name].error.set(problem(409));
      (resources[name] as unknown as { value: () => never }).value = (): never => {
        throw new Error(`ResourceValueError: ${name}`);
      };
    };
    failedRead('tutor');
    failedRead('active');
    failedRead('candidate');
    failedRead('overrides');
    resources['practical_grader'].isLoading.set(true);
    resources['practical_grader'].value.set(undefined);
    fixture.detectChanges();
    // The practical grader answers later: the chat moderator moves before it.
    resources['practical_grader'].isLoading.set(false);
    failedRead('practical_grader');

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(panel.savedDrafts().TUTOR).toEqual({ principal: null, backups: [] });
    expect(panel.evaluatorState().activeLabel).toBeNull();
    expect(panel.overridesOf('TUTOR')).toBe(0);
    expect(host.querySelectorAll('app-chat-moderation-card').length).toBe(1);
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

  it('aTutorWithoutModelShowsItEmpty_andAnotherTutorFailureFailsTheScreen', () => {
    const host = render();
    resources['tutor'].error.set(problem(409));
    fixture.detectChanges();

    expect(panel.failed()).toBe(false);
    expect(panel.savedDrafts().TUTOR).toEqual({ principal: null, backups: [] });
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(10);

    resources['tutor'].error.set(problem(500));
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudieron cargar los modelos');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(0);
    panel.retry();
    expect(resources['tutor'].reload).toHaveBeenCalled();
  });

  it('aFailedEvaluatorReadFailsTheScreenInsteadOfShowingNoEvaluator', () => {
    const host = render();
    resources['active'].error.set(problem(500));
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudieron cargar los modelos');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(0);

    resources['active'].error.set(undefined);
    resources['candidate'].error.set(problem(502));
    fixture.detectChanges();

    expect(panel.failed()).toBe(true);
    panel.retry();
    expect(resources['candidate'].reload).toHaveBeenCalled();
    expect(resources['active'].reload).not.toHaveBeenCalled();
  });

  it('aFailedOverridesCountIsLeftOut_withoutBreakingTheScreen', () => {
    const host = render();
    expect(panel.overridesOf('TUTOR')).toBe(1);

    resources['overrides'].error.set(problem(500));
    fixture.detectChanges();

    expect(panel.failed()).toBe(false);
    expect(panel.overridesOf('TUTOR')).toBe(0);
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(10);
  });

  it('aCourseWhoseModelsCannotBeReadFailsTheScreenAndRetriesThem', () => {
    const host = render(COURSE);
    resources['deployments'].error.set(problem(500));
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudieron cargar los modelos');
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(0);
    panel.retry();
    expect(resources['deployments'].reload).toHaveBeenCalled();
  });

  it('theChatModeratorHasItsOwnCard_besideTheFunctions', () => {
    const host = render();

    expect(host.textContent).toContain('Moderador del chat');
    expect(host.querySelectorAll('app-chat-moderation-card').length).toBe(1);
    expect(host.querySelectorAll('app-llm-function-card').length).toBe(10);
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

  describe('theChatProbeOfAFunction', () => {
    it('registersADiscoveredModelFirst_andStreamsTheReplyWithItsTokens', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.1-8b-instant');
      expect(panel.chatStates().GENERATOR?.modelLabel).toBe('Groq · llama-3.1-8b-instant');

      panel.sendChat('Hola');

      expect(providers['registerModel']).toHaveBeenCalledWith(
        GLOBAL_SCOPE,
        'p1',
        'llama-3.1-8b-instant',
        'chat',
      );
      expect(models['chatStream']).toHaveBeenCalledWith('d9', 'Hola');
      const state = panel.chatStates().GENERATOR;
      expect(state?.messages().map(message => [message.from, message.text])).toEqual([
        ['me', 'Hola'],
        ['them', 'Hola mundo'],
      ]);
      expect(state?.sending()).toBe(false);
      expect(state?.tokens()).toEqual({ inputTokens: 3, outputTokens: 2 });
      expect(state?.error()).toBeNull();
    });

    it('usesARegisteredModelWithoutRegisteringItAgain', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      expect(providers['registerModel']).not.toHaveBeenCalled();
      expect(models['chatStream']).toHaveBeenCalledWith('d1', 'Hola');
    });

    it('registersADiscoveredModelOnlyOnce_acrossTurns', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.1-8b-instant');
      panel.sendChat('Hola');
      panel.sendChat('Otra pregunta');

      expect(providers['registerModel']).toHaveBeenCalledTimes(1);
      expect(models['chatStream']).toHaveBeenNthCalledWith(1, 'd9', 'Hola');
      expect(models['chatStream']).toHaveBeenNthCalledWith(2, 'd9', 'Otra pregunta');
      const ids =
        panel
          .chatStates()
          .GENERATOR?.messages()
          .map(message => message.id) ?? [];
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('ignoresAnEmptyMessage', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('   ');

      expect(models['chatStream']).not.toHaveBeenCalled();
      expect(panel.chatStates().GENERATOR?.messages()).toEqual([]);
    });

    it('showsAProviderErrorEventAsABanner_withoutFreezingTheChat', () => {
      render();
      models['chatStream'].mockReturnValue(
        of({ type: 'error' as const, message: 'No se pudo completar la respuesta del proveedor.' }),
      );

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      const state = panel.chatStates().GENERATOR;
      expect(state?.error()).toBe(
        'No se pudo completar la respuesta del modelo. Reintentá la operación.',
      );
      expect(state?.sending()).toBe(false);
      // The empty reply bubble is removed; the question stays.
      expect(state?.messages().map(message => message.text)).toEqual(['Hola']);
      // The provider message is generic, so it is logged and never shown to the administrator.
      expect(logger.warn).toHaveBeenCalledWith('The provider ended the test chat with an error', {
        message: 'No se pudo completar la respuesta del proveedor.',
      });
    });

    it('stopsAtDone_andIgnoresWhatArrivesAfterwards', () => {
      render();
      const stream = new Subject<ChatStreamEvent>();
      models['chatStream'].mockReturnValue(stream);

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');
      stream.next({ type: 'delta', text: 'Hola ' });
      stream.next({ type: 'done' });
      stream.next({ type: 'delta', text: 'tarde' });

      const state = panel.chatStates().GENERATOR;
      expect(state?.messages().map(message => message.text)).toEqual(['Hola', 'Hola ']);
      expect(state?.sending()).toBe(false);
    });

    it('stopsAtTheProviderError_andIgnoresWhatArrivesAfterwards', () => {
      render();
      const stream = new Subject<ChatStreamEvent>();
      models['chatStream'].mockReturnValue(stream);

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');
      stream.next({ type: 'delta', text: 'parcial' });
      stream.next({ type: 'error', message: 'No se pudo completar la respuesta del proveedor.' });
      stream.next({ type: 'delta', text: 'tarde' });

      const state = panel.chatStates().GENERATOR;
      expect(state?.messages().map(message => message.text)).toEqual(['Hola', 'parcial']);
      expect(state?.sending()).toBe(false);
    });

    it('showsAnHttpFailureAsABanner_andLetsTheAdminTryAgain', () => {
      render();
      models['chatStream'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      const state = panel.chatStates().GENERATOR;
      expect(state?.error()).toBe(
        'El servicio de IA no está disponible en este momento. Probá de nuevo en unos minutos.',
      );
      expect(state?.sending()).toBe(false);
    });

    it('explainsTheProviderLimitLikeSavingDoes', () => {
      render();
      providers['registerModel'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'model_limit' } })),
      );

      panel.openChat('GENERATOR', 'p1|llama-3.1-8b-instant');
      panel.sendChat('Hola');

      expect(panel.chatStates().GENERATOR?.error()).toBe(
        'Ese proveedor ya tiene 3 modelos registrados. Quitá uno que no se use o elegí otro proveedor.',
      );
    });

    it('explainsTheRateLimitLikeSavingDoes', () => {
      render();
      models['chatStream'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 429 })),
      );

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      expect(panel.chatStates().GENERATOR?.error()).toBe(
        'Hiciste muchas solicitudes seguidas. Esperá un momento y probá de nuevo.',
      );
    });

    it('saysSoWhenTheModelEndsWithoutText', () => {
      render();
      models['chatStream'].mockReturnValue(of({ type: 'done' as const }));

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      const texts = panel
        .chatStates()
        .GENERATOR?.messages()
        .map(message => message.text);
      expect(texts).toEqual(['Hola', 'El modelo no devolvió texto.']);
    });

    it('saysSoWhenTheStreamClosesWithoutDoneOrError', () => {
      render();
      models['chatStream'].mockReturnValue(of());

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      const state = panel.chatStates().GENERATOR;
      expect(state?.sending()).toBe(false);
      expect(state?.messages().map(message => message.text)).toEqual([
        'Hola',
        'El modelo no devolvió texto.',
      ]);
    });

    it('endsTheChatWhenTheScopeChanges', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      expect(panel.chatStates().GENERATOR).toBeTruthy();

      // Platform ↔ course: the next message must not go to the previous deployment.
      fixture.componentRef.setInput('scope', COURSE);
      fixture.detectChanges();
      TestBed.tick();

      expect(panel.chatStates()).toEqual({});
    });

    it('doesNotBlameTheProviderForAnEmptyMessage', () => {
      render();
      models['chatStream'].mockReturnValue(throwError(() => new EmptyChatMessageError()));

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      expect(panel.chatStates().GENERATOR?.error()).toBe('Escribí un mensaje antes de enviarlo.');
    });

    it('doesNotBlameTheProviderForATooLongMessage', () => {
      render();
      models['chatStream'].mockReturnValue(
        throwError(() => new LongChatMessageError(MAX_CHAT_MESSAGE_LENGTH)),
      );

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');

      expect(panel.chatStates().GENERATOR?.error()).toBe(
        'El mensaje es demasiado largo (máximo 2000 caracteres).',
      );
    });

    it('neverOpensTheChatInACourse', () => {
      render(COURSE, [GROQ_CARD], {
        deployments: [
          { id: 'pd1', provider: 'groq', modelId: 'llama-3.3-70b-versatile', state: 'ENABLED' },
        ],
      });

      // The test chat talks to the platform administration route: a course deployment has no
      // place there, so the button is hidden and a stray request opens nothing.
      panel.openChat('TUTOR', 'platform|pd1');
      expect(panel.chatStates()).toEqual({});

      panel.sendChat('Hola');
      expect(models['chatStream']).not.toHaveBeenCalled();
    });

    it('closingTheChatDropsItsConversation', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');
      panel.closeChat('GENERATOR');

      expect(panel.chatStates()).toEqual({});
    });

    it('closingTheChatCancelsTheRunningStream', () => {
      render();
      const stream = new Subject<unknown>();
      models['chatStream'].mockReturnValue(stream);

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.sendChat('Hola');
      expect(stream.observed).toBe(true);

      panel.closeChat('GENERATOR');

      expect(stream.observed).toBe(false);
    });

    it('aStaleCloseDoesNotDropAnotherFunctionsChat', () => {
      render();

      panel.openChat('GENERATOR', 'p1|llama-3.3-70b-versatile');
      panel.openChat('TUTOR', 'p1|llama-3.1-8b-instant');
      panel.closeChat('GENERATOR');

      expect(panel.chatStates().TUTOR?.ref).toBe('p1|llama-3.1-8b-instant');
    });
  });

  it('aGlobalAssignmentFailureUsesOperationSpecificCopyWithoutTheBackendDetail', () => {
    render();
    models['saveSingle'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { detail: 'SQL failure: credentials table password=secret' },
          }),
      ),
    );

    panel.save('GENERATOR', { principal: 'p1|meta-llama/llama-guard-4-12b', backups: [] });

    expect(models['saveSingle']).toHaveBeenCalledWith('GENERATOR', 'd2', expect.any(String));
    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'No se pudo actualizar la asignación de modelos para la función seleccionada. Reintentá la operación.',
    );
    expect(toast.error.mock.calls[0]?.[1]).not.toContain('password=secret');
  });

  it('aGlobalAssignmentRateLimitKeepsItsRecognizedGuidance', () => {
    render();
    models['saveSingle'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 429, error: { detail: 'worker secret' } })),
    );

    panel.save('GENERATOR', { principal: 'p1|meta-llama/llama-guard-4-12b', backups: [] });

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'Hiciste muchas solicitudes seguidas. Esperá un momento y probá de nuevo.',
    );
    expect(toast.error.mock.calls[0]?.[1]).not.toContain('worker secret');
  });

  it('theChatModeratorSavesItsClassifiers_registeringTheDiscoveredOneAsModeration', () => {
    render();
    panel.discovered.set({
      p1: [{ modelId: 'openai/gpt-oss-safeguard-20b', displayName: 'x', kind: 'moderation' }],
    });

    panel.saveChatModeration({ principal: 'p1|openai/gpt-oss-safeguard-20b', backups: [] });

    expect(providers['registerModel']).toHaveBeenCalledWith(
      GLOBAL_SCOPE,
      'p1',
      'openai/gpt-oss-safeguard-20b',
      'moderation',
    );
    const [principal, backup, key] = models['saveChatModeration'].mock.calls[0] as [
      string,
      string | null,
      string,
    ];
    expect([principal, backup]).toEqual(['d9', null]);
    expect(key.length).toBeGreaterThan(0);
    expect(resources['chatModerationChain'].reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      'Moderador del chat guardado',
      'Rige desde la próxima revisión; cada instancia lo toma en menos de 30 segundos.',
    );
    expect(panel.chatModerationBusy()).toBe(false);
  });

  it('theChatModeratorShowsItsAssignment_asSelectorValues', () => {
    render();
    resources['chatModerationChain'].value.set({
      principalModelDeploymentId: 'd1',
      backups: [{ modelDeploymentId: 'd3', priority: 1 }],
    });

    expect(panel.chatModerationSaved()).toEqual({
      principal: 'p1|llama-3.3-70b-versatile',
      backups: ['p2|claude-haiku-5-5'],
    });

    resources['chatModerationChain'].error.set(new Error('no assignment'));
    expect(panel.chatModerationSaved()).toEqual({ principal: null, backups: [] });
  });

  it('theChatModerator_withoutAnAssignmentIsEmpty_andAnyOtherReadFailureIsALoadError', () => {
    render();
    expect(panel.chatModerationFailed()).toBe(false);

    resources['chatModerationChain'].error.set(new HttpErrorResponse({ status: 404 }));
    expect(panel.chatModerationFailed()).toBe(false);

    resources['chatModerationChain'].error.set(problem(409));
    expect(panel.chatModerationFailed()).toBe(false);

    resources['chatModerationChain'].error.set(new HttpErrorResponse({ status: 500 }));
    expect(panel.chatModerationFailed()).toBe(true);

    resources['chatModerationChain'].error.set(new HttpErrorResponse({ status: 0 }));
    expect(panel.chatModerationFailed()).toBe(true);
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

  describe('proposingThePlatformEvaluator', () => {
    const slotted = (id: string, candidateSlot: number, modelId = id): EvaluatorDeployment => ({
      id,
      credentialId: 'p1',
      credentialName: 'Groq',
      modelId,
      state: 'ENABLED',
      createdAt: '2026-10-20T00:00:00Z',
      candidateSlot,
    });

    it('thePlaces_listThePrincipalFirst_andKnowWhenTheThreeAreTaken_beforeSaving', () => {
      render();
      const inUse = { ...slotted('d3', 3), state: 'ACTIVE' };
      resources['active'].value.set(inUse);
      resources['places'].value.set([slotted('d7', 1), inUse]);

      expect(panel.evaluatorSlots()?.map(slot => slot.id)).toEqual(['d3', 'd7']);
      expect(panel.evaluatorPlacesFull()).toBe(false);

      resources['places'].value.set([slotted('d7', 1), slotted('d8', 2), inUse]);

      expect(panel.evaluatorSlots()?.map(slot => slot.id)).toEqual(['d3', 'd7', 'd8']);
      expect(panel.evaluatorPlacesFull()).toBe(true);
      expect(panel.slotRace()).toBe(false);
    });

    it('whileThePlacesAreFirstRead_showsNoBlock_insteadOfAnEmptyZeroOfThree', () => {
      render();
      resources['places'].value.set(undefined);

      expect(panel.evaluatorSlots()).toBeNull();
      expect(panel.evaluatorPlacesFull()).toBe(false);

      resources['places'].value.set([]);
      resources['active'].value.set(undefined);

      expect(panel.evaluatorSlots()).toBeNull();

      resources['active'].value.set(null);

      expect(panel.evaluatorSlots()).toEqual([]);
    });

    it('aFailedReadOfThePlaces_showsNoBlock_andNeverBlocksSaving', () => {
      render();
      resources['places'].error.set(new HttpErrorResponse({ status: 503 }));

      expect(panel.evaluatorSlots()).toBeNull();
      expect(panel.evaluatorPlacesFull()).toBe(false);
    });

    it('aNewModel_isRegisteredInTheFirstFreeSlot_thenProposedWithTheReturnedId', () => {
      render();

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(providers['registerModel']).not.toHaveBeenCalled();
      expect(models['createEvaluatorCandidate']).toHaveBeenCalledWith(
        'p1',
        'llama-3.1-8b-instant',
        1,
      );
      expect(models['proposeEvaluator']).toHaveBeenCalledWith('d10');
      expect(toast.success).toHaveBeenCalledWith(
        'Candidato guardado',
        'Calibralo para que empiece a evaluar.',
      );
      expect(resources['candidate'].reload).toHaveBeenCalled();
      expect(panel.busy().EVALUATOR).toBe(false);
    });

    it('aModelRegisteredWithoutSlot_getsANewDeploymentInAFreeSlot', () => {
      render();
      models['listEvaluatorCandidates'].mockReturnValue(
        of([slotted('d7', 1, 'other'), slotted('d3', 3, 'claude')]),
      );

      // d1 was registered through /models: it holds no slot, so it cannot be proposed as it is.
      panel.save('EVALUATOR', { principal: 'p1|llama-3.3-70b-versatile', backups: [] });

      expect(models['createEvaluatorCandidate']).toHaveBeenCalledWith(
        'p1',
        'llama-3.3-70b-versatile',
        2,
      );
      expect(models['proposeEvaluator']).toHaveBeenCalledWith('d10');
      expect(models['proposeEvaluator']).not.toHaveBeenCalledWith('d1');
    });

    it('aModelThatAlreadyHoldsASlot_isProposedDirectly', () => {
      render();
      models['listEvaluatorCandidates'].mockReturnValue(
        of([slotted('d7', 2, 'llama-3.1-8b-instant')]),
      );

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(models['createEvaluatorCandidate']).not.toHaveBeenCalled();
      expect(providers['registerModel']).not.toHaveBeenCalled();
      expect(models['proposeEvaluator']).toHaveBeenCalledWith('d7');
    });

    it('withoutAFreeSlot_registersNothing_andAsksToDropACandidate', () => {
      const host = render();
      models['listEvaluatorCandidates'].mockReturnValue(
        of([slotted('d7', 1), slotted('d8', 2), slotted('d3', 3)]),
      );

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });
      fixture.detectChanges();

      expect(models['createEvaluatorCandidate']).not.toHaveBeenCalled();
      expect(models['proposeEvaluator']).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
      expect(panel.busy().EVALUATOR).toBe(false);
      // There is no page banner any more: the card says it inside its drawer (slotRace), and the
      // places are read again so the block shows who took the last one. d3 is the evaluator in
      // use, so it is not a holder to drop.
      expect(host.querySelector('generic-callout[role="alert"]')).toBeNull();
      expect(panel.slotRace()).toBe(true);
      expect(panel.slotHolders().map(holder => holder.id)).toEqual(['d7', 'd8']);
      expect(resources['places'].reload).toHaveBeenCalled();

      panel.dropCandidate('d8');
      fixture.detectChanges();

      expect(models['dropEvaluatorCandidate']).toHaveBeenCalledWith('d8');
      expect(panel.slotRace()).toBe(false);
      expect(resources['places'].reload).toHaveBeenCalledTimes(2);
    });

    it('withoutAFreeSlot_neverOffersToDropTheEvaluatorInUse', () => {
      const host = render();
      resources['active'].value.set({ ...slotted('d3', 3), state: 'ACTIVE' });
      models['listEvaluatorCandidates'].mockReturnValue(
        of([slotted('d7', 1), slotted('d8', 2), { ...slotted('d3', 3), state: 'ACTIVE' }]),
      );

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });
      fixture.detectChanges();

      expect(panel.slotHolders().map(holder => holder.id)).toEqual(['d7', 'd8']);
      expect(host.querySelector('generic-callout[role="alert"]')).toBeNull();
      expect(panel.slotRace()).toBe(true);
    });

    it('aDisabledCandidateOfTheSameModel_isNotReused_aFreeSlotIsTakenInstead', () => {
      render();
      models['listEvaluatorCandidates'].mockReturnValue(
        of([{ ...slotted('d7', 1, 'llama-3.1-8b-instant'), state: 'DISABLED' }]),
      );

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(models['createEvaluatorCandidate']).toHaveBeenCalledWith(
        'p1',
        'llama-3.1-8b-instant',
        2,
      );
      expect(models['proposeEvaluator']).not.toHaveBeenCalledWith('d7');
    });

    it('neverPicksTheSlotOfTheEvaluatorInUse_evenWhenTheListMissesIt', () => {
      render();
      resources['active'].value.set({ ...slotted('d3', 1, 'claude-haiku-5-5'), state: 'ACTIVE' });
      models['listEvaluatorCandidates'].mockReturnValue(of([]));

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(models['createEvaluatorCandidate']).toHaveBeenCalledTimes(1);
      expect(models['createEvaluatorCandidate']).toHaveBeenCalledWith(
        'p1',
        'llama-3.1-8b-instant',
        2,
      );
    });

    it('aFailedCandidateRead_registersNothing_andExplainsTheFailure', () => {
      render();
      models['listEvaluatorCandidates'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 503 })),
      );

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(models['createEvaluatorCandidate']).not.toHaveBeenCalled();
      expect(models['proposeEvaluator']).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo completar la operación',
        'No se pudo actualizar la asignación de modelos para la función seleccionada. Reintentá la operación.',
      );
      expect(panel.slotRace()).toBe(false);
      expect(panel.busy().EVALUATOR).toBe(false);
    });

    it('aCandidateTheServerNoLongerFinds_saysItIsGoneAndReadsTheEvaluatorAgain', () => {
      render();
      models['proposeEvaluator'].mockReturnValue(throwError(() => problem(404)));

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo completar la operación',
        'Ese modelo ya no está disponible en tu organización. Actualizamos la pantalla: elegí otro.',
      );
      expect(resources['active'].reload).toHaveBeenCalled();
      expect(resources['candidate'].reload).toHaveBeenCalled();
      expect(panel.busy().EVALUATOR).toBe(false);
    });

    it('aConflictWhileProposing_saysTheEvaluatorChangedAndReadsItAgain', () => {
      render();
      // Before llm-service 4.66.0 another organization holding the evaluator answered this 409.
      models['proposeEvaluator'].mockReturnValue(throwError(() => problem(409, 'CONFLICT')));

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo completar la operación',
        'El evaluador cambió mientras elegías. Actualizamos la pantalla: revisá cuál está en uso y volvé a intentar.',
      );
      expect(resources['active'].reload).toHaveBeenCalled();
      expect(resources['candidate'].reload).toHaveBeenCalled();
    });

    it('anInactiveKeyWhileProposing_isNotToldAsTheEvaluatorChanging', () => {
      render();
      models['createEvaluatorCandidate'].mockReturnValue(
        throwError(() => problem(409, 'LLM_CREDENTIAL_NOT_ACTIVE')),
      );

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo completar la operación',
        'No se pudo actualizar la asignación de modelos para la función seleccionada. Reintentá la operación.',
      );
      expect(resources['active'].reload).not.toHaveBeenCalled();
    });

    it('theOtherFunctions_stillRegisterThroughModels', () => {
      render();

      panel.save('TUTOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });
      panel.save('MODERATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(providers['registerModel']).toHaveBeenCalledTimes(2);
      expect(models['saveTutor']).toHaveBeenCalledWith('d9', [], expect.any(String));
      expect(models['saveSingle']).toHaveBeenCalledWith('MODERATOR', 'd9', expect.any(String));
      expect(models['listEvaluatorCandidates']).not.toHaveBeenCalled();
      expect(models['createEvaluatorCandidate']).not.toHaveBeenCalled();
    });

    it('aCourseEvaluator_staysOnTheCourseAssignment', () => {
      render(COURSE);

      panel.save('EVALUATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

      expect(providers['registerModel']).toHaveBeenCalled();
      expect(models['saveForCourse']).toHaveBeenCalledWith('c1', 'EVALUATOR', 'd9', []);
      expect(models['listEvaluatorCandidates']).not.toHaveBeenCalled();
      expect(models['createEvaluatorCandidate']).not.toHaveBeenCalled();
      expect(models['proposeEvaluator']).not.toHaveBeenCalled();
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

  it('aProviderDetailIsSuppressedAndTheAssignmentFailureIsLocalized', () => {
    render();
    providers['registerModel'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { detail: 'Model 3fa85f64-5717-4562-b3fc-2c963f66afa6 is not served' },
          }),
      ),
    );

    panel.save('MODERATOR', { principal: 'p1|llama-3.1-8b-instant', backups: [] });

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'No se pudo actualizar la asignación de modelos para la función seleccionada. Reintentá la operación.',
    );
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
    expect(providers['testExisting']).toHaveBeenCalledWith(GLOBAL_SCOPE, 'p1', { quiet: true });
  });

  it('aProviderTestFailureUsesSafeLocalizedCopy', () => {
    render();
    providers['testExisting'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { detail: 'worker failure: credentials=password=secret' },
          }),
      ),
    );

    panel.test('p1|llama-3.1-8b-instant');

    expect(panel.tests()['p1|llama-3.1-8b-instant']).toEqual({
      status: 'error',
      message: 'No responde',
    });
  });

  it('dropsTheEvaluatorCandidate', () => {
    render();
    panel.dropCandidate('d9');
    expect(models['dropEvaluatorCandidate']).toHaveBeenCalledWith('d9');
    expect(resources['candidate'].reload).toHaveBeenCalled();
  });

  it('droppingACandidateTheServerNoLongerFinds_saysItIsGoneAndReadsTheEvaluatorAgain', () => {
    render();
    models['dropEvaluatorCandidate'].mockReturnValue(throwError(() => problem(404)));

    panel.dropCandidate('d9');

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'Ese modelo ya no está disponible en tu organización. Actualizamos la pantalla: elegí otro.',
    );
    expect(resources['active'].reload).toHaveBeenCalled();
    expect(resources['candidate'].reload).toHaveBeenCalled();
    expect(panel.slotHolders()).toEqual([]);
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
      currentModel: 'claude-haiku-5-5',
      currentProvider: 'Anthropic del curso',
      currentRef: 'c-key|claude-haiku-5-5',
      currentLabel: 'Anthropic del curso · claude-haiku-5-5',
      assignedLabel: '',
    });
    expect(panel.overridesOf('TUTOR')).toBe(0);

    panel.save('TUTOR', { principal: 'c-key|claude-haiku-5-5', backups: ['platform|d1'] });
    expect(models['saveForCourse']).toHaveBeenCalledWith('c1', 'TUTOR', 'cd1', ['d1']);

    panel.reset('TUTOR');
    expect(models['resetForCourse']).toHaveBeenCalledWith('c1', 'TUTOR');
    expect(toast.success).toHaveBeenCalledWith(
      'Tutor vuelve a la configuración de la organización',
    );

    panel.test('platform|d1');
    expect(panel.tests()['platform|d1']).toEqual({
      status: 'error',
      message: 'Lo prueba la administración',
    });
  });

  it('inACourse_hidesServerDetailsWhenSavingAModelAssignmentFails', () => {
    renderCourseWithModel();
    models['saveForCourse'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { detail: 'SQL connection failed: database_password=secret' },
          }),
      ),
    );

    panel.save('TUTOR', { principal: 'c-key|claude-haiku-5-5', backups: [] });

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'No pudimos configurar el modelo en este curso. Comprobá que las credenciales sigan vigentes.',
    );
    expect(toast.error.mock.calls[0]?.[1]).not.toContain('database_password=secret');
  });

  it('inACourse_keepsTheRecognizedRateLimitGuidanceWhenSavingFails', () => {
    renderCourseWithModel();
    models['saveForCourse'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 429, error: { detail: 'worker detail=secret' } }),
      ),
    );

    panel.save('TUTOR', { principal: 'c-key|claude-haiku-5-5', backups: [] });

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo completar la operación',
      'Hiciste muchas solicitudes seguidas. Esperá un momento y probá de nuevo.',
    );
    expect(toast.error.mock.calls[0]?.[1]).not.toContain('worker detail=secret');
  });

  // Decision of 2026-10-21: the course functions never offer a personal key.
  it('inACourse_neverOffersAModelOfAPersonalKey', () => {
    render(COURSE, [], {
      deployments: [
        {
          id: 'd1',
          provider: 'openai-compatible',
          modelId: 'llama-3.3-70b-versatile',
          state: 'ENABLED',
          credentialScope: 'GLOBAL',
        },
        {
          id: 'u1',
          provider: 'openai-compatible',
          modelId: 'gpt-oss-20b',
          state: 'ENABLED',
          credentialScope: 'USER',
          mine: true,
        },
      ],
    });

    expect(panel.choices().map(choice => choice.deploymentId)).toEqual(['d1']);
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
      'Evaluador Tutor actualizado',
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

  it('refreshAndRetryReuseRecentProviderDiscovery', () => {
    render();
    expect(providers['testExisting']).toHaveBeenCalledTimes(2);

    resources['cards'].value.set([GROQ_CARD, ANTHROPIC_CARD]);
    TestBed.tick();
    expect(providers['testExisting']).toHaveBeenCalledTimes(2);

    panel.retry();
    resources['cards'].value.set([GROQ_CARD, ANTHROPIC_CARD]);
    TestBed.tick();
    expect(resources['cards'].reload).toHaveBeenCalled();
    expect(providers['testExisting']).toHaveBeenCalledTimes(2);
  });

  it('aFailedLoadOffersRetry', () => {
    const host = render();
    resources['cards'].error.set(new Error('down'));
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudieron cargar los modelos');
    panel.retry();
    expect(resources['cards'].reload).toHaveBeenCalled();
  });
  it('reopeningTheModelsPanelReusesRecentDiscovery', () => {
    render();
    fixture.destroy();
    fixture = TestBed.createComponent(LlmFunctionsPanelComponent);
    fixture.componentRef.setInput('scope', GLOBAL_SCOPE);
    fixture.detectChanges();
    TestBed.tick();
    expect(providers['testExisting']).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.discovered()['p1']).toHaveLength(1);
  });

  it('aCredentialRotationRefreshesOnlyThatProvidersDiscovery', () => {
    render();
    resources['cards'].value.set([
      { ...GROQ_CARD, rotatedAt: '2026-10-24T12:00:01Z' },
      ANTHROPIC_CARD,
    ]);
    TestBed.tick();
    expect(providers['testExisting']).toHaveBeenCalledTimes(3);
    expect(providers['testExisting']).toHaveBeenLastCalledWith(GLOBAL_SCOPE, 'p1', { quiet: true });
  });

  it('anEarlierScopesLateResponseDoesNotPopulateCurrentSelectors', () => {
    render();
    const pending = new Subject<ConnectionTest>();
    providers['testExisting'].mockReturnValue(pending);
    resources['cards'].value.set([{ ...GROQ_CARD, id: 'late' }]);
    TestBed.tick();
    fixture.componentRef.setInput('scope', COURSE);
    resources['cards'].value.set([]);
    fixture.detectChanges();
    TestBed.tick();
    pending.next({ latencyMs: 1, models: [{ modelId: 'old', displayName: 'Old', kind: 'chat' }] });
    pending.complete();
    expect(panel.discovered()).toEqual({});
  });

  describe('byokModelsAndFunctionModes', () => {
    it('theAdminMarksTheSocraticTutorAndAskAgentOfAModelAndSaves', () => {
      const host = render();
      expect(panel.byokDirty()).toBe(false);
      panel.toggleByok('b1', 'tutorEnabled', true);
      panel.toggleByok('b1', 'codeAgentEnabled', true);
      fixture.detectChanges();
      expect(panel.byokDirty()).toBe(true);
      expect(host.textContent).toContain('Tutor socrático');
      expect(host.textContent).toContain('Ask/Agent');

      panel.saveByok();

      expect(byokApi['save']).toHaveBeenCalledWith({
        models: [{ deploymentId: 'b1', tutorEnabled: true, codeAgentEnabled: true }],
      });
      expect(toast.success).toHaveBeenCalled();
      expect(panel.byokDraft()[0].tutorEnabled).toBe(true);
    });

    it('keepsTheMarksAndToastsWhenSavingFails', () => {
      render();
      byokApi['save'].mockReturnValue(throwError(() => new Error('x')));
      panel.toggleByok('b1', 'tutorEnabled', true);
      panel.saveByok();
      expect(toast.error).toHaveBeenCalled();
      expect(panel.byokDraft()[0].tutorEnabled).toBe(true);
      expect(panel.byokBusy()).toBe(false);
    });

    it('showsTheRetentionHostAndAcceptanceOfAModelOfAnyProvider', () => {
      const host = render();
      resources['byok'].value.set([
        {
          deploymentId: 'g1',
          provider: 'api-groq-com',
          providerLabel: 'Groq',
          host: 'api.groq.com',
          modelId: 'llama',
          displayName: 'llama',
          tutorEnabled: true,
          codeAgentEnabled: false,
          retentionClass: 'UNKNOWN',
          acceptedForAssistedLevels: false,
          acceptedBy: null,
          acceptedAt: null,
          probeMode: 'MODELS',
        },
      ]);
      fixture.detectChanges();

      const row = host.querySelector('app-byok-model-row')?.textContent ?? '';
      expect(row).toContain('Groq');
      expect(row).toContain('api.groq.com');
      expect(row).toContain('El proveedor Groq no documenta');
      expect(host.querySelector('.byok')?.textContent).toContain(
        'La retención dice si el proveedor',
      );
    });

    it('sendsOnlyTheChangedRetentionAcceptanceAndProbeMode', () => {
      render();
      resources['byok'].value.set([
        {
          deploymentId: 'g1',
          provider: 'api-groq-com',
          modelId: 'llama',
          displayName: 'llama',
          tutorEnabled: true,
          codeAgentEnabled: false,
          retentionClass: 'UNKNOWN',
          acceptedForAssistedLevels: false,
          probeMode: 'MODELS',
        },
      ]);
      fixture.detectChanges();
      expect(panel.byokDirty()).toBe(false);

      panel.updateByok('g1', { acceptedForAssistedLevels: true });
      panel.updateByok('g1', { probeMode: 'CHAT_1_TOKEN' });
      expect(panel.byokDirty()).toBe(true);
      panel.saveByok();

      expect(byokApi['save']).toHaveBeenCalledWith({
        models: [
          {
            deploymentId: 'g1',
            tutorEnabled: true,
            codeAgentEnabled: false,
            acceptedForAssistedLevels: true,
            probeMode: 'CHAT_1_TOKEN',
          },
        ],
      });
    });

    it('tellsAnInvalidValueWhenTheBackendAnswers422', () => {
      render();
      byokApi['save'].mockReturnValue(throwError(() => problem(422)));
      panel.toggleByok('b1', 'tutorEnabled', true);
      panel.saveByok();

      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Algún valor no es válido'));
    });

    it('explainsWhatToDoWhenNoModelCanBeOffered_insteadOfHidingTheSection', () => {
      const host = render();
      resources['byok'].value.set([]);
      fixture.detectChanges();

      expect(host.textContent).toContain('Modelos habilitados para keys de alumnos');
      expect(host.querySelector('.byok-empty')?.textContent).toContain(
        'Todavía no hay modelos para ofrecer a los alumnos',
      );
      expect(host.querySelector('.byok-empty a')?.getAttribute('href')).toBe(
        '/admin/llm/providers',
      );
    });

    it('showsAReadingStateWhileTheFirstReadIsInFlight', () => {
      const host = render();
      resources['byok'].value.set(undefined);
      resources['byok'].isLoading.set(true);
      fixture.detectChanges();

      expect(host.querySelector('#byok-title')).not.toBeNull();
      expect(host.querySelector('.byok-empty')).toBeNull();
      expect(host.querySelector('.byok')?.getAttribute('aria-busy')).toBe('true');
    });

    it('aFailedByokReadSaysSo_andOffersToReadItAgain', () => {
      const host = render();
      resources['byok'].error.set(problem(503));
      resources['byok'].value.set(undefined);
      fixture.detectChanges();

      const callout = host.querySelector('.byok-error');
      expect(callout?.textContent).toContain('No pudimos cargar los modelos habilitados');
      expect(host.querySelector('.byok-empty')).toBeNull();
      const retry = Array.from(callout?.querySelectorAll('button') ?? []).find(button =>
        button.textContent?.includes('Reintentar'),
      );
      retry?.click();
      expect(resources['byok'].reload).toHaveBeenCalled();
    });

    it('withoutTheCatalogWriteCode_theMarksAndTheSaveAreDisabledAndTheScreenSaysWhy', () => {
      canWriteCatalog = false;
      const host = render();
      canWriteCatalog = true;

      expect(panel.canWriteCatalog()).toBe(false);
      expect(host.querySelector('.read-only')?.textContent).toContain('llm.catalog.write');

      panel.toggleByok('b1', 'tutorEnabled', true);
      panel.saveByok();
      expect(byokApi['save']).not.toHaveBeenCalled();
      panel.setMode('TUTOR', 'OFF');
      expect(modesApi['setMode']).not.toHaveBeenCalled();
    });

    it('theByokSectionIsNotShownInACourse', () => {
      const host = render(COURSE);
      expect(host.textContent).not.toContain('Modelos habilitados para keys de alumnos');
      expect(panel.modeOf('TUTOR')).toBeNull();
    });

    it('savesTheModeOfAFunction', () => {
      render();
      expect(panel.modeOf('TUTOR')?.mode).toBe('ORGANIZATION');
      expect(panel.modeOf('EMBEDDING')).toBeNull();

      panel.setMode('TUTOR', 'OFF');

      expect(modesApi['setMode']).toHaveBeenCalledWith('tutor', 'OFF');
      expect(panel.modeOf('TUTOR')?.mode).toBe('OFF');
      expect(panel.modeOf('MODERATOR')?.function).toBe('moderator');
    });

    it('keepsTheModeAndToastsWhenSavingItFails', () => {
      render();
      modesApi['setMode'].mockReturnValue(throwError(() => new Error('x')));
      panel.setMode('TUTOR', 'OFF');
      expect(panel.modeOf('TUTOR')?.mode).toBe('ORGANIZATION');
      expect(toast.error).toHaveBeenCalled();
    });

    it('whileTheModesLoad_saysSoInsteadOfShowingNoSelector', () => {
      const host = render();
      resources['modes'].value.set(undefined);
      resources['modes'].isLoading.set(true);
      fixture.detectChanges();

      expect(host.textContent).toContain('Cargando los modos…');
      expect(host.textContent).not.toContain('No pudimos cargar los modos de las funciones');
      expect(panel.modeOf('TUTOR')).toBeNull();
    });

    it('aFailedModeReadSaysSo_offersRetry_andShowsTheModesOnceItRecovers', () => {
      const host = render();
      resources['modes'].error.set(problem(503));
      resources['modes'].value.set(undefined);
      resources['modes'].isLoading.set(false);
      fixture.detectChanges();

      expect(host.textContent).toContain('No pudimos cargar los modos de las funciones');
      const retry = Array.from(host.querySelectorAll('button')).find(button =>
        button.textContent?.includes('Reintentar'),
      );
      retry?.click();
      expect(resources['modes'].reload).toHaveBeenCalled();

      resources['modes'].error.set(undefined);
      resources['modes'].value.set([
        { function: 'tutor', mode: 'OFF', updatedAt: null, updatedBy: null },
      ]);
      resources['modes'].isLoading.set(false);
      fixture.detectChanges();

      expect(host.textContent).not.toContain('No pudimos cargar los modos de las funciones');
      expect(panel.modeOf('TUTOR')?.mode).toBe('OFF');
    });
  });
});
