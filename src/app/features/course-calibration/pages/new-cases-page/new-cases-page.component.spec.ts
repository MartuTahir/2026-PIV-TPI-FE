import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CaseDraft } from '../../data-access/bundle-draft';
import {
  AUTHORING_SCOPE,
  AuthoringScope,
  courseAuthoringScope,
} from '../../data-access/authoring-scope';
import {
  CalibrationModelsService,
  CourseCalibrationModels,
} from '../../data-access/calibration-models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { RubricAuthoringService } from '../../data-access/rubric-authoring-api';
import { GoldenSetConfirmationInput } from '../../data-access/rubric-authoring.models';
import { NewCasesPageComponent } from './new-cases-page.component';

const packs = {
  items: [
    {
      id: 'p1',
      name: 'Entrega TP1',
      version: 2,
      state: 'PUBLISHED',
      revision: 1,
      dimensions: [
        { key: 'claridad', label: 'Claridad', criterion: 'x', weight: 100, anchors: null },
      ],
    },
  ],
};

/** The models of the course: two candidates, the first one by default. */
const twoModels: CourseCalibrationModels = {
  default_deployment_id: 'd1',
  items: [
    { id: 'd1', provider_key: 'anthropic', credential_name: 'main', model_id: 'claude-a' },
    { id: 'd2', provider_key: 'openai', credential_name: 'main', model_id: 'gpt-b' },
  ],
};

const modelsOf = (models: CourseCalibrationModels): Record<string, unknown> => ({
  provide: CalibrationModelsService,
  useValue: {
    modelsResource: (): Record<string, unknown> => ({
      value: signal(models),
      error: signal(undefined),
      isLoading: signal(false),
      reload: vi.fn(),
    }),
  },
});

const written = (item: CaseDraft): CaseDraft => ({
  ...item,
  hint: 'MEDIUM',
  messages: item.messages.map(message => ({ ...message, text: 'Hola' })),
  scores: item.scores.map(() => 50),
});

describe('NewCasesPageComponent', () => {
  let fixture: ComponentFixture<NewCasesPageComponent>;
  let page: NewCasesPageComponent;
  let confirmCases: ReturnType<typeof vi.fn>;
  let packsValue: ReturnType<typeof signal<typeof packs>>;
  let models: CourseCalibrationModels;

  beforeEach(() => {
    models = twoModels;
    packsValue = signal(packs);
    confirmCases = vi.fn(() =>
      of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
    );
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        // The page reads its course through the scope, as the course routes provide it.
        courseAuthoringScope(),
        // The models are read when the test mounts the page, so a test may change them first.
        {
          provide: CalibrationModelsService,
          useValue: {
            modelsResource: (): Record<string, unknown> => ({
              value: signal(models),
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(convertToParamMap({ rubric: 'p1', count: '3' })),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: (): Record<string, unknown> => ({
              value: packsValue,
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: RubricAuthoringService, useValue: { confirmCases } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(NewCasesPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    page.cases.update(list => list.map(written));
  });

  afterEach(() => vi.restoreAllMocks());

  const key = (call: number): string => confirmCases.mock.calls[call][3] as string;

  it('keeps what was written when the rubrics reload with the same rubric', () => {
    page.name.set('Mi nombre');
    packsValue.set({ items: packs.items.map(item => ({ ...item })) });
    fixture.detectChanges();
    expect(page.name()).toBe('Mi nombre');
    expect(page.cases().every(item => item.messages[0].text === 'Hola')).toBe(true);
  });

  it('keeps the idempotency key while the content is the same', () => {
    confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.save();
    page.save();
    expect(confirmCases).toHaveBeenCalledTimes(2);
    expect(key(0)).toBe(key(1));
  });

  it('takes a new key when the name or a case changes', () => {
    confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.save();
    page.name.set('Otro nombre');
    page.save();
    page.updateCase({ index: 0, value: { ...page.cases()[0], justifications: ['Porque sí'] } });
    page.save();
    expect(new Set([key(0), key(1), key(2)]).size).toBe(3);
  });

  it('takes a new key after the server refused the previous one with other content', () => {
    confirmCases.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'LLM_IDEMPOTENCY_KEY_REUSED' } }),
      ),
    );
    page.save();
    page.save();
    expect(key(0)).not.toBe(key(1));
  });

  it('retries a save without answer with its key and its model, even if the model changed', () => {
    confirmCases.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    page.save();
    const first = (confirmCases.mock.calls[0][2] as { deployment_id?: string }).deployment_id;
    page.modelId.set(first === 'd1' ? 'd2' : 'd1');
    page.save();
    expect(confirmCases.mock.calls[1][2]).toMatchObject({ deployment_id: first });
    expect(key(1)).toBe(key(0));
  });

  it('explains a taken name and lets the teacher fix it', () => {
    confirmCases.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'LLM_GOLDEN_SET_NAME_TAKEN' } }),
      ),
    );
    page.save();
    expect(page.error()).toContain('Ya hay casos de prueba con ese nombre');
    page.name.set('Casos nuevos');
    page.save();
    expect(page.error()).toBe('');
    expect(confirmCases.mock.calls[1][2]).toMatchObject({ origin: 'MANUAL', name: 'Casos nuevos' });
  });

  describe('model for the calibration', () => {
    const body = (): GoldenSetConfirmationInput =>
      confirmCases.mock.calls[0][2] as GoldenSetConfirmationInput;

    /** Mounts the page again after the test changed the models. */
    const remount = (): void => {
      fixture = TestBed.createComponent(NewCasesPageComponent);
      page = fixture.componentInstance;
      fixture.detectChanges();
      page.cases.update(list => list.map(written));
    };

    it('shows the picker on the default model', () => {
      const picker = (fixture.nativeElement as HTMLElement).querySelector(
        'app-calibration-model-select',
      );
      expect(picker?.textContent).toContain('Modelo para la calibración');
      expect(page.modelId()).toBe('d1');
    });

    it('sends the default model as deployment_id', () => {
      page.save();
      expect(body().deployment_id).toBe('d1');
    });

    it('sends the model the teacher picked', () => {
      page.modelId.set('d2');
      page.save();
      expect(body().deployment_id).toBe('d2');
    });

    it('takes a new key when only the model changes after a definite refusal', () => {
      confirmCases.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
      page.save();
      page.modelId.set('d2');
      page.save();
      expect(key(0)).not.toBe(key(1));
      expect(confirmCases.mock.calls[1][2]).toMatchObject({ deployment_id: 'd2' });
    });

    it('blocks the save, with its reason, when there is no model to use', () => {
      TestBed.resetTestingModule();
      models = { default_deployment_id: null, items: [] };
      TestBed.configureTestingModule({
        imports: [NewCasesPageComponent],
        providers: [
          courseAuthoringScope(),
          modelsOf(models),
          provideSpanishI18n(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              queryParamMap: new BehaviorSubject(convertToParamMap({ rubric: 'p1', count: '3' })),
            },
          },
          { provide: ToastService, useValue: { success: vi.fn() } },
          { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
          {
            provide: CourseRubricPacksService,
            useValue: {
              packsResource: (): Record<string, unknown> => ({
                value: signal(packs),
                error: signal(undefined),
                isLoading: signal(false),
                reload: vi.fn(),
              }),
            },
          },
          { provide: RubricAuthoringService, useValue: { confirmCases } },
        ],
      });
      remount();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'No hay un modelo para calibrar',
      );
      page.save();
      expect(confirmCases).not.toHaveBeenCalled();
    });

    it('asks to pick a model when the server has no default', () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [NewCasesPageComponent],
        providers: [
          courseAuthoringScope(),
          modelsOf({ ...twoModels, default_deployment_id: null }),
          provideSpanishI18n(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              queryParamMap: new BehaviorSubject(convertToParamMap({ rubric: 'p1', count: '3' })),
            },
          },
          { provide: ToastService, useValue: { success: vi.fn() } },
          { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
          {
            provide: CourseRubricPacksService,
            useValue: {
              packsResource: (): Record<string, unknown> => ({
                value: signal(packs),
                error: signal(undefined),
                isLoading: signal(false),
                reload: vi.fn(),
              }),
            },
          },
          { provide: RubricAuthoringService, useValue: { confirmCases } },
        ],
      });
      remount();
      page.save();
      expect(confirmCases).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Elegí un modelo para poder iniciar la calibración.',
      );
    });

    it.each([
      [
        'there is no model chosen',
        new HttpErrorResponse({ status: 409, error: { code: 'CALIBRATION_MODEL_NOT_SELECTED' } }),
        'No hay un modelo listo para calibrar',
      ],
      [
        'the provider is unavailable',
        new HttpErrorResponse({ status: 409, error: { code: 'CALIBRATED_PROVIDER_UNAVAILABLE' } }),
        'No hay un modelo listo para calibrar',
      ],
      [
        'the model is not a valid candidate',
        new HttpErrorResponse({
          status: 422,
          error: { errors: [{ path: 'deployment_id', code: 'INVALID_VALUE', message: 'x' }] },
        }),
        'El modelo elegido no sirve para calibrar',
      ],
    ])('explains it when %s', (_name, failure, text) => {
      confirmCases.mockReturnValueOnce(throwError(() => failure));
      page.save();
      expect(page.error()).toContain(text);
    });
  });
});

describe('NewCasesPageComponent (platform)', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const bundle = {
    schema_version: 1 as const,
    golden_cases: [0, 1, 2].map(() => ({
      level_hint: 'HIGH' as const,
      transcript: [
        { role: 'STUDENT' as const, content: 'Hola' },
        { role: 'TUTOR' as const, content: 'Chau' },
      ],
      reference_scores: { claridad: 80 },
      score_justifications: { claridad: 'Bien' },
    })),
  };

  const scope = (listFailed = false): AuthoringScope => ({
    id: signal('platform').asReadonly(),
    platform: true,
    rubrics: {
      value: signal(packs),
      error: signal(undefined),
      isLoading: signal(false),
      reload: vi.fn(),
    } as never,
    templates: null,
    hubLink: signal(['/admin/institutional-calibration']).asReadonly(),
    models: {
      options: signal(
        listFailed
          ? []
          : [
              { id: 'd1', label: 'anthropic · claude-a' },
              { id: 'd2', label: 'openai · gpt-b' },
            ],
      ),
      defaultId: signal(listFailed ? '' : 'd1'),
      loading: signal(false),
      failed: signal(listFailed),
      reload: vi.fn(),
    },
  });

  function setup(who: string, listFailed = false): NewCasesPageComponent {
    api = {
      previewCasesPrompt: vi.fn(() =>
        of({ user_prompt: 'Prompt', template_version: 'v1', case_count: 3 }),
      ),
      casesExternalTemplate: vi.fn(() =>
        of({ schema_version: 1, instructions_text: 'Instrucciones', json_template: bundle }),
      ),
      validateCasesExternal: vi.fn(() => of({ valid: true, errors: [], bundle })),
      requestCasesProposal: vi.fn(() => of({ id: 'j1', status: 'QUEUED', attempts: 0 })),
      casesProposal: vi.fn(() =>
        of({ id: 'j1', status: 'COMPLETED', attempts: 1, result: bundle }),
      ),
      confirmCases: vi.fn(() =>
        of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
      ),
    };
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        { provide: AUTHORING_SCOPE, useValue: scope(listFailed) },
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(
              convertToParamMap({ rubric: 'p1', count: '3', who }),
            ),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: RubricAuthoringService, useValue: api },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NewCasesPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => vi.restoreAllMocks());

  it('offers the AI modes: the platform AI asks on the template of the platform', () => {
    const page = setup('platform');
    expect(page.who()).toBe('platform');
    expect(api['previewCasesPrompt']).toHaveBeenCalledWith('platform', 'p1', 3);
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][0]).toBe('platform');
    expect(page.loaded()).toBe(true);
  });

  it('offers the AI modes: another AI builds its template for the platform', () => {
    const page = setup('external');
    expect(page.who()).toBe('external');
    expect(api['casesExternalTemplate']).toHaveBeenCalledWith('platform', 'p1', 'Prompt', 3);
  });

  it('sends the chosen model as deployment_id when it saves the cases', () => {
    const page = setup('manual');
    page.cases.update(list =>
      list.map(item => ({
        ...item,
        hint: 'MEDIUM' as const,
        messages: item.messages.map(message => ({ ...message, text: 'Hola' })),
        scores: item.scores.map(() => 50),
      })),
    );
    page.modelId.set('d2');
    page.save();
    expect(api['confirmCases']).toHaveBeenCalledOnce();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ deployment_id: 'd2' });
  });

  it('saves the cases without deployment_id when the list of models could not be read', () => {
    const page = setup('manual', true);
    page.cases.update(list =>
      list.map(item => ({
        ...item,
        hint: 'MEDIUM' as const,
        messages: item.messages.map(message => ({ ...message, text: 'Hola' })),
        scores: item.scores.map(() => 50),
      })),
    );
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).not.toHaveProperty('deployment_id');
  });
});

describe('NewCasesPageComponent with AI', () => {
  const bundle = {
    schema_version: 1 as const,
    golden_cases: [0, 1, 2].map(() => ({
      level_hint: 'HIGH' as const,
      transcript: [
        { role: 'STUDENT' as const, content: 'Hola' },
        { role: 'TUTOR' as const, content: 'Chau' },
      ],
      reference_scores: { claridad: 80 },
      score_justifications: { claridad: 'Bien' },
    })),
  };
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function setup(who: string): NewCasesPageComponent {
    api = {
      previewCasesPrompt: vi.fn(() =>
        of({ user_prompt: 'Prompt', template_version: 'v1', case_count: 3 }),
      ),
      casesExternalTemplate: vi.fn(() =>
        of({ schema_version: 1, instructions_text: 'Instrucciones', json_template: bundle }),
      ),
      validateCasesExternal: vi.fn(() => of({ valid: true, errors: [], bundle })),
      requestCasesProposal: vi.fn(() => of({ id: 'j1', status: 'QUEUED', attempts: 0 })),
      casesProposal: vi.fn(() =>
        of({ id: 'j1', status: 'COMPLETED', attempts: 1, result: bundle }),
      ),
      confirmCases: vi.fn(() =>
        of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
      ),
    };
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        courseAuthoringScope(),
        modelsOf(twoModels),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(
              convertToParamMap({ rubric: 'p1', count: '3', who }),
            ),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: (): Record<string, unknown> => ({
              value: signal(packs),
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: RubricAuthoringService, useValue: api },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NewCasesPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => vi.restoreAllMocks());

  it('loads the prompt with the rubric and confirms the platform proposal as AI_ASSISTED', () => {
    const page = setup('platform');
    expect(page.prompt()).toBe('Prompt');
    page.statement.set('Enunciado');
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][2]).toEqual({
      user_prompt: 'Prompt',
      case_count: 3,
      challenge_context: { statement: 'Enunciado' },
    });
    expect(page.loaded()).toBe(true);
    expect(page.cases()[0].scores).toEqual([80]);
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ origin: 'AI_ASSISTED' });
  });

  it('leaves out the statement when it is empty', () => {
    const page = setup('platform');
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][2]).toEqual({
      user_prompt: 'Prompt',
      case_count: 3,
    });
  });

  it('says another request is running (409) and asks nothing more', () => {
    const page = setup('platform');
    api['requestCasesProposal'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'AUTHORING_JOB_ACTIVE' } }),
      ),
    );
    page.generate();
    expect(page.askError()).toContain('otro pedido en curso');
    expect(page.loaded()).toBe(false);
  });

  it('explains a failed job', () => {
    const page = setup('platform');
    api['casesProposal'].mockReturnValue(
      of({ id: 'j1', status: 'FAILED', attempts: 1, failure_code: 'BUDGET_EXHAUSTED' }),
    );
    page.generate();
    expect(page.askError()).toContain('presupuesto de IA');
  });

  it('shows a server error of the request', () => {
    const page = setup('platform');
    api['requestCasesProposal'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );
    page.generate();
    expect(page.askError()).toContain('No se pudo completar');
  });

  it('builds the template for another AI, validates the paste and confirms as EXTERNAL_AI', () => {
    const page = setup('external');
    expect(page.copyText()).toContain('Instrucciones');
    page.setPasted('{}');
    page.validatePasted();
    expect(page.pasteCheck()).toEqual({ valid: true });
    expect(page.loaded()).toBe(false);
    page.reviewPasted();
    expect(page.loaded()).toBe(true);
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ origin: 'EXTERNAL_AI' });
  });

  it('builds the text to copy again with the prompt the teacher edited', () => {
    const page = setup('external');
    page.prompt.set('  Mi prompt  ');
    page.refreshTemplate();
    expect(api['casesExternalTemplate'].mock.calls[1][2]).toBe('Mi prompt');
  });

  it('lists the problems of a pasted text in words', () => {
    const page = setup('external');
    api['validateCasesExternal'].mockReturnValue(
      of({ valid: false, errors: [{ path: '$.dimensions', code: 'UNKNOWN_FIELD', message: 'x' }] }),
    );
    page.setPasted('{}');
    page.validatePasted();
    const check = page.pasteCheck();
    expect(check && !check.valid && check.problems.length).toBe(1);
    page.reviewPasted();
    expect(page.loaded()).toBe(false);
  });

  it('shows a failure of the validation', () => {
    const page = setup('external');
    api['validateCasesExternal'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );
    page.setPasted('{}');
    page.validatePasted();
    expect(page.pasteCheck()).toMatchObject({ valid: false });
  });

  it('shows a failure to load the prompt', () => {
    const page = setup('external');
    api['previewCasesPrompt'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    page.loadPrompt();
    expect(page.loadError()).toContain('todavía no está habilitada');
  });
});

describe('NewCasesPageComponent with AI', () => {
  const bundle = {
    schema_version: 1 as const,
    golden_cases: [0, 1, 2].map(() => ({
      level_hint: 'HIGH' as const,
      transcript: [
        { role: 'STUDENT' as const, content: 'Hola' },
        { role: 'TUTOR' as const, content: 'Chau' },
      ],
      reference_scores: { claridad: 80 },
      score_justifications: { claridad: 'Bien' },
    })),
  };
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function setup(who: string): NewCasesPageComponent {
    api = {
      previewCasesPrompt: vi.fn(() =>
        of({ user_prompt: 'Prompt', template_version: 'v1', case_count: 3 }),
      ),
      casesExternalTemplate: vi.fn(() =>
        of({ schema_version: 1, instructions_text: 'Instrucciones', json_template: bundle }),
      ),
      validateCasesExternal: vi.fn(() => of({ valid: true, errors: [], bundle })),
      requestCasesProposal: vi.fn(() => of({ id: 'j1', status: 'QUEUED', attempts: 0 })),
      casesProposal: vi.fn(() =>
        of({ id: 'j1', status: 'COMPLETED', attempts: 1, result: bundle }),
      ),
      confirmCases: vi.fn(() =>
        of({ golden_set_version_id: 'g9', calibration_run_id: 'r9', state: 'QUEUED' }),
      ),
    };
    TestBed.configureTestingModule({
      imports: [NewCasesPageComponent],
      providers: [
        courseAuthoringScope(),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(
              convertToParamMap({ rubric: 'p1', count: '3', who }),
            ),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
        {
          provide: CourseRubricPacksService,
          useValue: {
            packsResource: (): Record<string, unknown> => ({
              value: signal(packs),
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: RubricAuthoringService, useValue: api },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NewCasesPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => vi.restoreAllMocks());

  it('loads the prompt with the rubric and confirms the platform proposal as AI_ASSISTED', () => {
    const page = setup('platform');
    expect(page.prompt()).toBe('Prompt');
    page.statement.set('Enunciado');
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][2]).toEqual({
      user_prompt: 'Prompt',
      case_count: 3,
      challenge_context: { statement: 'Enunciado' },
    });
    expect(page.loaded()).toBe(true);
    expect(page.cases()[0].scores).toEqual([80]);
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ origin: 'AI_ASSISTED' });
  });

  it('leaves out the statement when it is empty', () => {
    const page = setup('platform');
    page.generate();
    expect(api['requestCasesProposal'].mock.calls[0][2]).toEqual({
      user_prompt: 'Prompt',
      case_count: 3,
    });
  });

  it('says another request is running (409) and asks nothing more', () => {
    const page = setup('platform');
    api['requestCasesProposal'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { code: 'AUTHORING_JOB_ACTIVE' } }),
      ),
    );
    page.generate();
    expect(page.askError()).toContain('otro pedido en curso');
    expect(page.loaded()).toBe(false);
  });

  it('explains a failed job', () => {
    const page = setup('platform');
    api['casesProposal'].mockReturnValue(
      of({ id: 'j1', status: 'FAILED', attempts: 1, failure_code: 'BUDGET_EXHAUSTED' }),
    );
    page.generate();
    expect(page.askError()).toContain('presupuesto de IA');
  });

  it('shows a server error of the request', () => {
    const page = setup('platform');
    api['requestCasesProposal'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );
    page.generate();
    expect(page.askError()).toContain('No se pudo completar');
  });

  it('builds the template for another AI, validates the paste and confirms as EXTERNAL_AI', () => {
    const page = setup('external');
    expect(page.copyText()).toContain('Instrucciones');
    page.setPasted('{}');
    page.validatePasted();
    expect(page.pasteCheck()).toEqual({ valid: true });
    expect(page.loaded()).toBe(false);
    page.reviewPasted();
    expect(page.loaded()).toBe(true);
    page.save();
    expect(api['confirmCases'].mock.calls[0][2]).toMatchObject({ origin: 'EXTERNAL_AI' });
  });

  it('builds the text to copy again with the prompt the teacher edited', () => {
    const page = setup('external');
    page.prompt.set('  Mi prompt  ');
    page.refreshTemplate();
    expect(api['casesExternalTemplate'].mock.calls[1][2]).toBe('Mi prompt');
  });

  it('lists the problems of a pasted text in words', () => {
    const page = setup('external');
    api['validateCasesExternal'].mockReturnValue(
      of({ valid: false, errors: [{ path: '$.dimensions', code: 'UNKNOWN_FIELD', message: 'x' }] }),
    );
    page.setPasted('{}');
    page.validatePasted();
    const check = page.pasteCheck();
    expect(check && !check.valid && check.problems.length).toBe(1);
    page.reviewPasted();
    expect(page.loaded()).toBe(false);
  });

  it('shows a failure of the validation', () => {
    const page = setup('external');
    api['validateCasesExternal'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500 })),
    );
    page.setPasted('{}');
    page.validatePasted();
    expect(page.pasteCheck()).toMatchObject({ valid: false });
  });

  it('shows a failure to load the prompt', () => {
    const page = setup('external');
    api['previewCasesPrompt'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    page.loadPrompt();
    expect(page.loadError()).toContain('todavía no está habilitada');
  });
});
