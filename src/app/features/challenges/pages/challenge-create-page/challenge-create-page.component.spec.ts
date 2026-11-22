import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Provider, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestOptions } from '../../../../core/http';
import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  BreadcrumbService,
  type ParentCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { ApiError } from '../../../../core/models/problem-details.model';

import { JAVA_LANGUAGE } from '../../practical-challenges/data-access/language-registry';
import { TechnologyOption } from '../../practical-challenges/data-access/technology-selection.models';
import {
  fakeLanguageCatalog,
  provideFakeLanguageCatalog,
  publishingOption,
} from '../../practical-challenges/data-access/language-catalog-testing';
import {
  FakeTechnologySelectionStore,
  provideFakeTechnologySelection,
  resolvedSelection,
} from '../../practical-challenges/data-access/technology-selection-testing';
import { CourseCohortDetail } from '../../../courses/data-access/cohort-detail.models';
import { ChallengesService } from '../../data-access/challenges.service';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import {
  Challenge,
  ChallengeResponse,
  ChallengeVersion,
  CreateChallengeRequest,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { GRADING_PLAN_ENABLED } from '../../practical-challenges/data-access/grading-plan.flag';
import { ChallengeCreatePageComponent } from './challenge-create-page.component';

/** The types the catalog publishes per language in these specs, as its `challenge_types` would. */
const PUBLISHED_TYPES: Readonly<Record<string, readonly string[]>> = {
  JAVA: [
    'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    'BUG_FIXING',
    'REFACTORING',
    'ARCHITECTURE_AND_MICROSERVICES_MODELING',
    'BUG_HUNTING',
    'CODE_COMPLETION',
  ],
  SQL: ['SQL_QUERY'],
};

/** The catalog entry of a language, publishing its types (algorithms when the table has none). */
function catalogOption(code: string, name = code): TechnologyOption {
  return publishingOption(code, name, PUBLISHED_TYPES[code] ?? ['ALGORITHMS_WITH_AUTOMATIC_TESTS']);
}

/** A ready catalog with Java whose entry publishes the Java types. */
function provideJavaCatalog(): Provider {
  return provideFakeLanguageCatalog([JAVA_LANGUAGE], {
    options: [catalogOption(JAVA_LANGUAGE.code, JAVA_LANGUAGE.name)],
  });
}
import {
  FAKE_AUTHORING_PARAMETERS,
  FakeAuthoringParametersService,
  provideFakeAuthoringParameters,
} from '../../data-access/authoring-parameters.testing';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';
import { TeachingOptionsService } from '../../data-access/teaching-options.service';
import { TeachingOptions } from '../../data-access/teaching-options.models';
import { ChallengeAuthoringService } from '../../practical-challenges/data-access/challenge-authoring.service';
import { WriteHttpError } from '../../practical-challenges/data-access/write-http-error';
import {
  ChallengeType as PracticalChallengeType,
  FORM_PRACTICAL_TYPES,
} from '../../practical-challenges/data-access/practical-challenges.models';

const DESTINATION_COHORT_ID = '550e8400-e29b-41d4-a716-446655440000';

type EnsureFromMotorStub = (
  challengeId: string,
  courseId: string,
  type: PracticalChallengeType,
  courseCohortId?: string,
  language?: string,
  frontendKind?: string,
  composition?: unknown,
  ideTutorial?: boolean,
) => Observable<{ courseCohortId: string }>;

class TeachingOptionsStub {
  readonly enabled = signal(true);
  readonly loading = signal(false);
  readonly error = signal<unknown>(undefined);
  readonly options = signal<TeachingOptions>({
    courses: [{ value: 'course-base-1', label: 'Programming' }],
    cohorts: [
      { value: DESTINATION_COHORT_ID, courseId: 'course-base-1', label: 'Programming 2026' },
    ],
  });
  readonly load = vi.fn();
  readonly reload = vi.fn();
}

const mockCreatedChallenge: Challenge = {
  id: 'challenge-123',
  authorId: 'author-1',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: false,
  currentVersion: 1,
  title: 'Introducción a Algoritmos',
  description: 'Resolver ejercicios básicos',
  difficulty: 'MEDIUM',
  mandatory: true,
  retries: 2,
  approvalThreshold: 70,
  createdAt: '2026-09-27T00:00:00Z',
};

/** Due date the edited challenge was loaded with. */
const FUTURE_DATE = '2099-12-31';

class ChallengesServiceStub {
  lastPayload: CreateChallengeRequest | undefined;
  lastOptions: RequestOptions | undefined;
  callCount = 0;
  result: Challenge = mockCreatedChallenge;
  failure: unknown = null;

  readonly catalog = resourceStub<Challenge>(undefined);
  readonly versions = resourceStub<ChallengeVersion[]>([]);
  readonly opening = resourceStub<{ opensAt: string | null }>(undefined);
  readonly ownChallenges = resourceStub<ChallengeResponse>({
    content: [],
    page: 0,
    size: 100,
    totalElements: 0,
    totalPages: 1,
  });
  readonly updateChallenge = vi.fn<
    (id: string, payload: UpdateChallengeRequest, options?: RequestOptions) => Observable<Challenge>
  >(() => of(this.result));

  readonly freezePublication = vi.fn<(id: string) => Observable<void>>(() => of(undefined));

  getCatalogResource(): ResourceStub<ChallengeResponse> {
    return this.ownChallenges;
  }

  getChallengeResource(): ResourceStub<Challenge> {
    return this.catalog;
  }

  getChallengeVersionsResource(): ResourceStub<ChallengeVersion[]> {
    return this.versions;
  }

  getChallengeOpeningResource(): ResourceStub<{ opensAt: string | null }> {
    return this.opening;
  }

  createChallenge(
    payload: CreateChallengeRequest,
    options?: RequestOptions,
    idempotencyKey?: string,
  ): Observable<Challenge> {
    this.callCount += 1;
    this.lastPayload = payload;
    this.lastOptions = options;
    this.idempotencyKeys.push(idempotencyKey);
    return this.failure ? throwError(() => this.failure) : of(this.result);
  }

  /** Keys sent, in order, so a retry after an ambiguous failure can be told apart. */
  readonly idempotencyKeys: (string | undefined)[] = [];
}

interface ResourceStub<T> {
  value: WritableSignal<T | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  hasValue: () => boolean;
  reload: () => boolean;
}

function resourceStub<T>(value: T | undefined): ResourceStub<T> {
  const val = signal(value);
  return {
    value: val,
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    hasValue: () => val() !== undefined,
    reload: vi.fn(() => true),
  };
}

/** A stable backend refusal whose technical detail must never reach the screen. */
function backendProblem(status: number, code: string): ApiError {
  return new ApiError(
    {
      type: 'about:blank',
      title: 'Refused',
      status,
      detail: 'raw backend detail that must never be displayed',
      instance: '/api/engine-challenge/challenges',
      requestId: 'request-1',
      code,
    },
    null,
  );
}

/** A `validation-failed` problem naming these wire fields, as the interceptor hands it over. */
function refusal(...fields: string[]): ApiError {
  const problem = {
    type: 'https://tpi.utn.frc/errors/validation-failed',
    title: 'Validation failed',
    status: 400,
    detail: 'The request is invalid.',
    instance: '/api/engine-challenge/challenges',
    requestId: 'request-1',
    violations: fields.map(field => ({ field, message: field + ' is invalid', code: null })),
  };
  return new ApiError(problem, 'validation-failed');
}

/** The select lists every modality the form has a flow for, always, whatever the catalog publishes. */
const ALL_MODALITIES: readonly string[] = [...FORM_PRACTICAL_TYPES];

describe('ChallengeCreatePageComponent', () => {
  let component: ChallengeCreatePageComponent;
  let fixture: ComponentFixture<ChallengeCreatePageComponent>;
  const navigate = vi.fn<Router['navigate']>().mockResolvedValue(true);
  const navigateByUrl = vi.fn<Router['navigateByUrl']>().mockResolvedValue(true);
  let serviceStub: ChallengesServiceStub;
  let teaching: TeachingOptionsStub;
  let ensureFromMotor: ReturnType<typeof vi.fn<EnsureFromMotorStub>>;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    teaching = new TeachingOptionsStub();
    ensureFromMotor = vi.fn<EnsureFromMotorStub>(() =>
      of({ courseCohortId: DESTINATION_COHORT_ID }),
    );
    navigate.mockClear();
    navigateByUrl.mockClear();
    vi.spyOn(window, 'scrollTo').mockImplementation((): void => {
      // No-op for tests: jsdom does not implement window.scrollTo
    });

    await TestBed.configureTestingModule({
      imports: [ChallengeCreatePageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideJavaCatalog(),
        provideFakeAuthoringParameters(),
        { provide: ChallengesService, useValue: serviceStub },
        { provide: TeachingOptionsService, useValue: teaching },
        { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
        { provide: Router, useValue: { navigate, navigateByUrl, events: new Subject(), url: '/' } },
        provideSpanishI18n({
          'challengeCreate.ui.validation.descriptionHtmlTooLong':
            'La descripción HTML no puede superar los 20.000 caracteres.',
        }),
      ],
    })
      .overrideComponent(ChallengeCreatePageComponent, {
        set: { providers: [provideFakeTechnologySelection()] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ChallengeCreatePageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  afterEach(() => {
    let controller: HttpTestingController;
    try {
      controller = TestBed.inject(HttpTestingController);
    } catch (error) {
      // Only a TestBed without HttpTestingController is tolerated; anything else is a real failure.
      if (error instanceof Error && error.message.includes('HttpTestingController')) return;
      throw error;
    }
    // Editing reads the practical challenge to learn its course; tests that do not care leave it open.
    controller
      .match(request => request.url.includes('/practical-challenge/challenges/'))
      .forEach(request => request.flush({}));
    // The card reads the stack catalog whenever it offers a stack; the tests that use the real
    // selection store answer with no stack at all, so nothing about the selector changes.
    controller
      .match(request => request.url.includes('/composition-capabilities'))
      .forEach(request => request.flush({ max_components: 3, capabilities: [] }));
    controller.verify({ ignoreCancelled: true });
  });

  it('applies imported fields together and ignores the AI flags of the file', () => {
    parameters().value.set(FAKE_AUTHORING_PARAMETERS);
    const hiddenSettings = {
      ...component.settings(),
      latePolicy: 'REJECT' as const,
      allowedItemEffects: ['SHIELD'],
    };
    component.settings.set({ ...hiddenSettings, llmAllowed: true });
    component.aiEvaluator.set(true);
    component.applyImportedValues({
      title: 'Imported',
      description: 'Description',
      type: 'THEORETICAL',
      difficulty: 'ADVANCED',
      retries: 3,
      approvalThreshold: 70,
      practicalType: null,
      language: null,
      frontendKind: null,
      timeLimitMinutes: null,
      onTimeLimit: null,
      gradingMode: 'MIXED',
      itemsAllowed: false,
      scoreRounding: 'DOWN',
      coins: 200,
      xp: 1500,
      xpSemantics: 'MAX_PROPORTIONAL',
      tutorEnabled: false,
      evaluatorEnabled: false,
    });
    expect(component.title()).toBe('Imported');
    expect(component.type()).toBe('THEORETICAL');
    expect(component.retries()).toBe('3');
    expect(component.settings()).toMatchObject({
      latePolicy: 'REJECT',
      allowedItemEffects: [],
      maxItemsPerAttempt: null,
      gradingMode: 'MIXED',
      llmAllowed: true,
    });
    expect(component.aiEvaluator()).toBe(true);
    // Rewards are not authorable: the file's XP is ignored and the platform resolves it.
    expect(component.settings().xp).toBeNull();
    expect(component.settings().xpSemantics).toBe('FLAT');
  });

  it('offers the AI evaluator only for repository modalities, SQL query included in the excluded ones', () => {
    component.practicalType.set('SQL_QUERY');
    expect(component.evaluatorAvailable()).toBe(false);
    expect(component.evaluatorReason()).toBe(
      'challengeCreate.rules.aiEvaluatorReason.inlinePractical',
    );
    component.practicalType.set('BUG_FIXING');
    expect(component.evaluatorAvailable()).toBe(true);
    expect(component.evaluatorReason()).toBe('');
  });

  it('blocks creation and shows error when the title matches an existing challenge of the teacher', () => {
    serviceStub.ownChallenges.value.set({
      content: [{ ...mockCreatedChallenge, id: 'other-1', title: 'Desafío Existente' }],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    fixture.detectChanges();

    component.title.set('  desafío existente  ');
    fixture.detectChanges();

    expect(component.isTitleDuplicate()).toBe(true);
    expect(component.titleError()).toBe('Ya existe un desafío con este título. Elegí otro.');
    expect(component.basicFieldsValid()).toBe(false);

    const root = fixture.nativeElement as HTMLElement;
    const submitBtn = root.querySelector<HTMLButtonElement>('.btn-primary');
    expect(submitBtn?.disabled).toBe(true);

    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);

    component.title.set('Título Nuevo');
    fixture.detectChanges();

    expect(component.isTitleDuplicate()).toBe(false);
    expect(component.titleError()).toBe('');
    expect(component.basicFieldsValid()).toBe(true);
    expect(submitBtn?.disabled).toBe(false);
  });

  describe('title check against the catalog of the teacher', () => {
    const page = (title: string): ChallengeResponse => ({
      content: [{ ...mockCreatedChallenge, id: 'other-1', title }],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });

    it('does not create while the catalog is still loading', () => {
      serviceStub.ownChallenges.value.set(undefined);
      serviceStub.ownChallenges.isLoading.set(true);
      component.title.set('Título Nuevo');
      fixture.detectChanges();

      expect(component.titleCheckPending()).toBe(true);
      expect(component.basicFieldsValid()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.btn-primary')
          ?.disabled,
      ).toBe(true);
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);
    });

    it('does not block editing when an existing challenge is being edited', () => {
      serviceStub.ownChallenges.value.set(page('Desafío Existente'));
      fixture.componentRef.setInput('challengeId', 'current-id');
      component.title.set('Desafío Existente');
      fixture.detectChanges();

      expect(component.isTitleDuplicate()).toBe(false);
      expect(component.titleCheckPending()).toBe(false);
      expect(component.titleBlocksCreate()).toBe(false);
    });

    it('says the check failed and retries it, without creating meanwhile', () => {
      serviceStub.ownChallenges.value.set(undefined);
      serviceStub.ownChallenges.error.set(new Error('Catalogue unavailable'));
      component.title.set('Título Nuevo');
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain('No pudimos comprobar si el título ya existe.');
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);

      component.retryTitleCheck();
      expect(serviceStub.ownChallenges.reload).toHaveBeenCalled();
    });

    it('blocks a match that arrives when the catalog finishes loading', () => {
      serviceStub.ownChallenges.value.set(undefined);
      serviceStub.ownChallenges.isLoading.set(true);
      component.title.set('Último de la lista');
      fixture.detectChanges();

      serviceStub.ownChallenges.value.set(page('último de la lista'));
      serviceStub.ownChallenges.isLoading.set(false);
      fixture.detectChanges();

      expect(component.titleCheckPending()).toBe(false);
      expect(component.isTitleDuplicate()).toBe(true);
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);
    });

    it('continues a challenge already created without waiting for the catalog', () => {
      const continueCreated = vi
        .spyOn(
          component as unknown as { continueCreatedChallenge: () => void },
          'continueCreatedChallenge',
        )
        .mockImplementation(() => undefined);
      component.createdChallenge.set(mockCreatedChallenge);
      serviceStub.ownChallenges.value.set(page(mockCreatedChallenge.title));
      serviceStub.ownChallenges.isLoading.set(true);
      component.title.set(mockCreatedChallenge.title);
      fixture.detectChanges();

      component.onSubmit();
      expect(continueCreated).toHaveBeenCalledTimes(1);
      expect(serviceStub.callCount).toBe(0);
    });
  });

  describe('editing an existing challenge', () => {
    function loadChallenge(dueDate: string | null = FUTURE_DATE + 'T23:59:45'): void {
      const challenge = { ...mockCreatedChallenge, dueDate, opensAt: '2099-01-01T10:00:00' };
      vi.spyOn(component, 'navigationChallenge').mockReturnValue(challenge);
      serviceStub.catalog.value.set(challenge);
      serviceStub.versions.value.set([
        { ...challenge, versionNumber: 1, changedFields: [], createdBy: challenge.authorId },
      ]);
      fixture.componentRef.setInput('challengeId', challenge.id);
    }

    it('shows nothing of a challenge dado de baja in its view, only that it is gone', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge(null);
      serviceStub.catalog.value.set({ ...mockCreatedChallenge, status: 'ARCHIVED' });
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).toContain('Este desafío fue dado de baja');
      expect(root.querySelector('form')?.hidden).toBe(true);
    });

    it('presents the view route as read-only without changing edit permissions', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge(null);
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('h1')?.textContent).toContain('Ver desafío');
      expect(root.textContent).toContain('Los datos de este desafío no se pueden modificar');
      expect(root.querySelector('app-challenge-rules-card')).not.toBeNull();
      expect(root.querySelector('generic-callout[tone="info"]')?.hasAttribute('role')).toBe(false);
      expect(root.textContent).not.toContain('Obligatoria: último día');
      expect(root.textContent).not.toContain('Opcional · por defecto');
      const deadlineInput = [...root.querySelectorAll('generic-input')].find(input =>
        input.textContent?.includes('Fecha límite'),
      );
      expect(deadlineInput).toBeUndefined();
      expect(component.fieldsDisabled()).toBe(true);
      expect(root.querySelector('.page-actions generic-button[variant="primary"]')).toBeNull();
      expect(root.querySelector('generic-date-field')).toBeNull();
      expect(root.querySelector('generic-time-field')).toBeNull();

      expect(
        root.querySelector('app-challenge-definition-card .cardh app-field-help'),
      ).not.toBeNull();
      expect(root.querySelector('app-challenge-rules-card .cardh app-field-help')).not.toBeNull();
      expect(serviceStub.updateChallenge).not.toHaveBeenCalled();
    });

    describe('publishing the new revision when the edit ends', () => {
      function editAs(over: Partial<Challenge>): void {
        serviceStub.opening.value.set({ opensAt: null });
        loadChallenge(null);
        serviceStub.catalog.value.set({ ...mockCreatedChallenge, ...over });
        fixture.detectChanges();
        component.title.set('Updated title');
      }

      it('freezes the revision of a published practical challenge once, then leaves', async () => {
        editAs({ type: 'PRACTICAL', status: 'PUBLISHED' });

        component.onSubmit();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
        expect(serviceStub.freezePublication).toHaveBeenCalledTimes(1);
        expect(serviceStub.freezePublication).toHaveBeenCalledWith(mockCreatedChallenge.id);
        expect(navigate).toHaveBeenCalledWith(['/challenges', mockCreatedChallenge.id]);
      });

      it('holds the way out until the revision is published', async () => {
        const pending = new Subject<void>();
        serviceStub.freezePublication.mockReturnValue(pending);
        editAs({ type: 'PRACTICAL', status: 'PUBLISHED' });

        component.onSubmit();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(navigate).not.toHaveBeenCalled();

        pending.next();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(navigate).toHaveBeenCalledWith(['/challenges', mockCreatedChallenge.id]);
      });

      it('does not freeze a practical challenge that is not published yet', async () => {
        editAs({ type: 'PRACTICAL', status: 'DRAFT' });

        component.onSubmit();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(serviceStub.freezePublication).not.toHaveBeenCalled();
        expect(navigate).toHaveBeenCalledWith(['/challenges', mockCreatedChallenge.id]);
      });

      it('does not freeze a theoretical challenge', async () => {
        editAs({ type: 'THEORETICAL', status: 'PUBLISHED' });

        component.onSubmit();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(serviceStub.freezePublication).not.toHaveBeenCalled();
        expect(navigate).toHaveBeenCalledWith(['/challenges', mockCreatedChallenge.id]);
      });

      it('does not freeze when the save goes on to the content editor', async () => {
        editAs({ type: 'PRACTICAL', status: 'PUBLISHED' });

        component.submitEdit(true);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(serviceStub.freezePublication).not.toHaveBeenCalled();
        expect(navigate.mock.calls[0]?.[0]).toEqual([
          '/challenges',
          'practical',
          'edit',
          mockCreatedChallenge.id,
        ]);
      });

      it('keeps the save and offers to try again when the freeze fails', async () => {
        serviceStub.freezePublication.mockReturnValueOnce(throwError(() => new Error('boom')));
        editAs({ type: 'PRACTICAL', status: 'PUBLISHED' });

        component.onSubmit();
        fixture.detectChanges();
        await fixture.whenStable();

        const root = fixture.nativeElement as HTMLElement;
        expect(root.textContent).toContain('la versión nueva no se pudo publicar');
        expect(root.textContent).toContain('Reintentar');
        expect(navigate).not.toHaveBeenCalled();

        const retry = [...root.querySelectorAll('tpi-revision-publication button')].find(button =>
          button.textContent?.includes('Reintentar'),
        ) as HTMLButtonElement | undefined;
        retry?.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(serviceStub.freezePublication).toHaveBeenCalledTimes(2);
        expect(navigate).toHaveBeenCalledWith(['/challenges', mockCreatedChallenge.id]);
      });
    });

    it('saves other changes resending the loaded expired deadline untouched', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge('2020-01-01T12:00:45');
      fixture.detectChanges();
      component.title.set('Updated title');

      expect(component.isFormInitialized()).toBe(true);
      expect(component.isFormValid()).toBe(true);
      component.onSubmit();

      expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
      const [id, payload] = serviceStub.updateChallenge.mock.calls[0];
      expect(id).toBe(mockCreatedChallenge.id);
      expect(payload.title).toBe('Updated title');
      expect(payload.dueDate).toBe('2020-01-01T12:00:45');
    });

    it('keeps the legacy update request body for the same fields accepted by create', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge();
      fixture.detectChanges();
      component.title.set('Introducción a Algoritmos');
      component.description.set('Resolver ejercicios básicos');
      component.difficulty.set('MEDIUM');
      component.retries.set('2');
      component.approvalThreshold.set('70');
      component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 50 });

      component.onSubmit();

      expect(serviceStub.updateChallenge.mock.calls[0]?.[1]).toEqual({
        title: 'Introducción a Algoritmos',
        description: 'Resolver ejercicios básicos',
        difficulty: 'MEDIUM',
        retries: 2,
        approvalThreshold: 70,
        // The dates have no controls any more: the edit resends the loaded ones untouched.
        dueDate: '2099-12-31T23:59:45',
        opensAt: null,
        // The AI is on: the tutor type travels explicitly, the one the engine applies by default.
        settings: {
          ...CHALLENGE_SETTINGS_DEFAULTS,
          coins: 50,
          tutorMode: 'SOCRATIC_TUTOR',
        },
        baseVersion: 1,
      });
    });

    it('keeps a cleared server opening instead of restoring the navigation date', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge();
      fixture.detectChanges();
      component.onSubmit();

      expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
      expect(serviceStub.updateChallenge.mock.calls[0][1].opensAt).toBeNull();
    });

    it('waits for the opening lookup before initializing the form', () => {
      serviceStub.opening.isLoading.set(true);
      loadChallenge();
      fixture.detectChanges();
      expect(component.isFormInitialized()).toBe(false);

      serviceStub.opening.value.set({ opensAt: '2099-02-01T14:30:45' });
      serviceStub.opening.isLoading.set(false);
      fixture.detectChanges();
      component.onSubmit();

      expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
      expect(serviceStub.updateChallenge.mock.calls[0][1].opensAt).toBe('2099-02-01T14:30:45');
    });

    it('uses the navigation opening only when the lookup fails', () => {
      serviceStub.opening.error.set(new Error('Opening unavailable'));
      loadChallenge();
      fixture.detectChanges();
      component.onSubmit();

      expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
      expect(serviceStub.updateChallenge.mock.calls[0][1].opensAt).toBe('2099-01-01T10:00:00');
    });
  });

  /** Fills the only field that starts empty: the title. */
  const JAVA_COMPOSITION = {
    technologies: ['java'],
    compositionVersion: 1,
    executionFunction: null,
    persistenceKind: null,
  };

  /** Languages the catalog enables besides Java, so a resolved language is one the screen can create. */
  function catalogWith(...codes: string[]): void {
    fakeLanguageCatalog().languages.set([
      JAVA_LANGUAGE,
      ...codes.map(code => ({ ...JAVA_LANGUAGE, code, name: code })),
    ]);
    fakeLanguageCatalog().options.set([
      catalogOption(JAVA_LANGUAGE.code, JAVA_LANGUAGE.name),
      ...codes.map(code => catalogOption(code)),
    ]);
  }

  /** The fake that stands in for the resolver on this screen. */
  function fakeSelection(): FakeTechnologySelectionStore {
    return component.selection as unknown as FakeTechnologySelectionStore;
  }

  /** Lets the effects that follow the backend's answer run. */
  function settle(): void {
    fixture.detectChanges();
    fixture.detectChanges();
  }

  function fillRequired(title = 'Algoritmos'): void {
    component.title.set(title);
  }

  /** Submits the form and returns the `llmAllowed` the backend received (undefined if nothing was sent). */
  function submittedLlmAllowed(): boolean | undefined {
    serviceStub.lastPayload = undefined;
    component.createdChallenge.set(null);
    component.submitting.set(false);
    fillRequired();
    component.onSubmit();
    return (serviceStub.lastPayload as CreateChallengeRequest | undefined)?.settings?.llmAllowed;
  }

  function createButton(): HTMLButtonElement | undefined {
    return [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'footer.actions button',
      ),
    ].at(-1);
  }

  function blockedNote(): string | undefined {
    return (fixture.nativeElement as HTMLElement)
      .querySelector('.create-blocked')
      ?.textContent?.trim();
  }

  it('initializes on basic information with defaults and the settings below, with no advanced switch', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('generic-modal, generic-drawer')).toBeNull();
    expect(root.querySelector('[role="tablist"], [role="tab"]')).toBeNull();
    expect(root.querySelector('app-challenge-rules-card')).not.toBeNull();
    expect(root.querySelector('generic-checkbox[label="Configuración avanzada"]')).toBeNull();
    expect(root.querySelector('app-challenge-definition-card')).not.toBeNull();
    expect(component.type()).toBe('PRACTICAL');
    expect(component.difficulty()).toBe('MEDIUM');
    expect(component.retries()).toBe('2');
    expect(component.approvalThreshold()).toBe('60');
  });

  it('exposes a single visible level-one heading below the top bar breadcrumb', () => {
    const root = fixture.nativeElement as HTMLElement;
    const headings = root.querySelectorAll('h1, [role="heading"][aria-level="1"]');
    // The empty editor has no heading of its own: its H1 only exists once the author marks a title.
    expect(headings.length).toBe(1);
    expect(headings[0].closest('#rtEditor')).toBeNull();
    expect(headings[0].textContent).toContain('Nuevo desafío práctico');
    expect(headings[0].classList.contains('visually-hidden')).toBe(false);
    expect(root.querySelector('[role="tablist"]')).toBeNull();
    expect(root.querySelector('.headrow .flow, app-teaching-destination-picker')).toBeNull();
  });

  it('uses the card header tooltip affordances without title anchored hints', () => {
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.title-row app-help-hint')).toBeNull();
    expect(root.querySelector('.crumb-row app-help-hint')).toBeNull();
    expect(
      root.querySelectorAll('app-challenge-definition-card .cardh app-field-help').length,
    ).toBeGreaterThan(0);
    expect(
      root.querySelectorAll('app-challenge-rules-card .cardh app-field-help').length,
    ).toBeGreaterThan(0);
  });
  it('prepares the practical destination separately from Motor metadata and opens the editor', () => {
    fillRequired('Programming');
    fixture.detectChanges();
    component.onSubmit();
    expect(component.practicalDestination()?.cohortId).toBe(DESTINATION_COHORT_ID);
    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
      DESTINATION_COHORT_ID,
      undefined,
      undefined,
      JAVA_COMPOSITION,
    );
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'edit', 'challenge-123'], {
      queryParams: { courseCohortId: DESTINATION_COHORT_ID },
      state: { challenge: mockCreatedChallenge },
    });
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseId');
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseCohortId');
  });

  it('reuses the creation key while the same payload is retried, and changes it with the payload', () => {
    serviceStub.failure = new Error('timeout');
    fillRequired('Algoritmos');
    component.onSubmit();
    settle();
    component.submitting.set(false);
    component.onSubmit();
    settle();

    const firstKey = serviceStub.idempotencyKeys[0];
    expect(firstKey).toBeTruthy();
    expect(serviceStub.idempotencyKeys[1]).toBe(firstKey);

    serviceStub.failure = undefined;
    component.submitting.set(false);
    fillRequired('Otro nombre');
    component.onSubmit();
    settle();

    expect(serviceStub.idempotencyKeys[2]).toBeTruthy();
    expect(serviceStub.idempotencyKeys[2]).not.toBe(firstKey);
  });

  it('sends the web stack the professor chose with the composition', () => {
    fillRequired('Programming');
    fixture.detectChanges();
    fakeSelection().chosenStackId.set('java-spring-boot-h2');
    fixture.detectChanges();

    component.onSubmit();

    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
      DESTINATION_COHORT_ID,
      undefined,
      undefined,
      { ...JAVA_COMPOSITION, stackId: 'java-spring-boot-h2' },
    );
  });

  it('prepares a C# challenge with the frontend the resolver answered', () => {
    catalogWith('CSHARP');
    fakeSelection().resolveAs(
      resolvedSelection(['csharp', 'angular'], {
        language: 'CSHARP',
        frontendKind: 'ANGULAR',
        compositionVersion: 2,
      }),
    );
    settle();
    fillRequired('Programación');
    fixture.detectChanges();

    component.onSubmit();

    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
      DESTINATION_COHORT_ID,
      'CSHARP',
      'angular',
      expect.objectContaining({ technologies: ['csharp', 'angular'], compositionVersion: 2 }),
    );
  });

  it('offers the backend stacks the platform publishes, and none when it offers none', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-web-stack-selector')).toBeNull();

    fakeSelection().stackOptions.set([
      {
        id: 'java-spring-boot-h2',
        technologyId: 'java',
        technology: 'Java',
        framework: 'spring_boot',
        persistence: 'jpa_h2',
        available: true,
        reasonCode: null,
      },
    ]);
    fixture.detectChanges();

    const selector = root.querySelector('app-web-stack-selector');
    expect(selector).not.toBeNull();
    expect(selector?.textContent).toContain('Spring Boot');
  });

  it('offers the bug-fixing type, explains it and prepares the challenge with it', () => {
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    expect(component.practicalTypeHint()).toBe('');

    fillRequired();
    component.practicalType.set(PracticalChallengeType.BugFixing);
    fixture.detectChanges();
    expect(component.practicalTypeHint()).toContain('El código inicial tiene que traer el bug');
    // The hint reaches the modality field of the definition card (wiring restored).
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'El código inicial tiene que traer el bug',
    );
    component.onSubmit();

    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.BugFixing,
      DESTINATION_COHORT_ID,
      undefined,
      undefined,
      JAVA_COMPOSITION,
    );
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'edit', 'challenge-123'], {
      queryParams: { courseCohortId: DESTINATION_COHORT_ID },
      state: { challenge: mockCreatedChallenge },
    });
  });

  it('offers the refactoring type for Java, explains it and prepares the challenge with it', () => {
    fillRequired();
    component.practicalType.set(PracticalChallengeType.Refactoring);
    fixture.detectChanges();
    expect(component.practicalTypeHint()).toContain('mejorar la mantenibilidad');

    component.onSubmit();

    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.Refactoring,
      DESTINATION_COHORT_ID,
      'JAVA',
      undefined,
      JAVA_COMPOSITION,
    );
  });

  it('offers the inline types for Java, prepares the chosen one and opens its answer key editor', () => {
    fillRequired('Programming');
    component.practicalType.set(PracticalChallengeType.BugHunting);
    fixture.detectChanges();
    component.onSubmit();

    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.BugHunting,
      DESTINATION_COHORT_ID,
      undefined,
      undefined,
      JAVA_COMPOSITION,
    );
    // The inline answer key editor lives on the setup page, not in the template editor.
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'setup', 'challenge-123'], {
      queryParams: { courseCohortId: DESTINATION_COHORT_ID },
      state: { challenge: mockCreatedChallenge },
    });
  });

  it('always offers every modality, whatever types the catalog publishes for the language', () => {
    fakeLanguageCatalog().options.set([
      publishingOption('JAVA', 'Java', [
        'BUG_HUNTING',
        'ALGORITHMS_WITH_AUTOMATIC_TESTS',
        'NEW_TYPE',
      ]),
    ]);
    settle();
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    fillRequired();
    component.practicalType.set(PracticalChallengeType.Refactoring);
    settle();
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    expect(component.pendingType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
    expect(component.practicalConfigurationValid()).toBe(false);

    fakeLanguageCatalog().options.set([publishingOption('JAVA', 'Java', [])]);
    settle();
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    expect(component.pendingType()).toBeNull();
    expect(component.practicalConfigurationValid()).toBe(false);
    component.onSubmit();
    expect(ensureFromMotor).not.toHaveBeenCalled();
  });

  it('never swaps the chosen modality silently when the resolved language does not offer it', () => {
    catalogWith('JAVASCRIPT');
    component.practicalType.set(PracticalChallengeType.BugHunting);
    fakeSelection().resolveAs(
      resolvedSelection(['javascript'], { language: 'JAVASCRIPT', executionFunction: 'BACKEND' }),
    );
    settle();

    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    expect(component.practicalType()).toBe(PracticalChallengeType.BugHunting);
    expect(component.pendingType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
    expect(component.practicalConfigurationValid()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Hay que cambiar la modalidad',
    );

    component.confirmTypeReplacement();
    settle();
    expect(component.practicalType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
    expect(component.pendingType()).toBeNull();
    expect(component.practicalConfigurationValid()).toBe(true);
  });

  it('only reveals practical settings for new practical challenges', () => {
    const root = fixture.nativeElement as HTMLElement;
    // Modality, language and the technology selector: the practical fields of the definition card.
    expect(
      root.querySelectorAll(
        'app-challenge-definition-card .practical-only select, app-technology-selector',
      ).length,
    ).toBe(2);
    component.type.set('THEORETICAL');
    fixture.detectChanges();
    expect(
      root.querySelectorAll(
        'app-challenge-definition-card .practical-only select, app-technology-selector',
      ).length,
    ).toBe(0);
    component.type.set('PRACTICAL');
    fixture.detectChanges();
    expect(
      root.querySelectorAll(
        'app-challenge-definition-card .practical-only select, app-technology-selector',
      ).length,
    ).toBe(2);
    fixture.componentRef.setInput('challengeId', mockCreatedChallenge.id);
    fixture.detectChanges();
    expect(
      root.querySelectorAll(
        'app-challenge-definition-card .practical-only select, app-technology-selector',
      ).length,
    ).toBe(0);
  });

  it('blocks creation while destination lookup is pending, failed, or unavailable', () => {
    fillRequired();
    teaching.loading.set(true);
    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
    teaching.loading.set(false);
    teaching.error.set(new Error('Offline'));
    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
    teaching.error.set(undefined);
    teaching.options.set({ courses: [], cohorts: [] });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.create-blocked')).not.toBeNull();
    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
    expect(ensureFromMotor).not.toHaveBeenCalled();
  });

  it('asks for the cohort when creation has no origin and several are available', () => {
    fillRequired();
    teaching.options.set({
      courses: [
        { value: 'course-base-2', label: 'Other course' },
        { value: 'course-base-1', label: 'Programming' },
      ],
      cohorts: [
        { value: 'cohort-2', courseId: 'course-base-2', label: 'Other cohort' },
        { value: DESTINATION_COHORT_ID, courseId: 'course-base-1', label: 'Programming 2026' },
        { value: 'cohort-3', courseId: 'course-base-2', label: 'Third cohort' },
      ],
    });
    fixture.detectChanges();

    // Without a chosen cohort nothing is created: the picker asks instead of picking for the professor.
    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
    expect(component.practicalDestination()).toBeUndefined();
    expect(component.errorMessage()).toBeTruthy();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-teaching-destination-picker'),
    ).not.toBeNull();

    component.manualDestination.set({ courseId: 'course-base-2', cohortId: 'cohort-3' });
    component.onSubmit();
    expect(serviceStub.callCount).toBe(1);
    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-2',
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
      'cohort-3',
      undefined,
      undefined,
      JAVA_COMPOSITION,
    );
    expect(serviceStub.lastPayload).not.toHaveProperty('courseId');
    expect(serviceStub.lastPayload).not.toHaveProperty('courseCohortId');
  });

  it('rejects unsupported practical configurations before creating anything', () => {
    fillRequired();
    component.programmingLanguage.set('PYTHON');
    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
    component.programmingLanguage.set('JAVA');
    component.practicalType.set('UNSUPPORTED');
    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
  });

  describe('the IDE tutorial mark', () => {
    const marked = (): void => {
      fillRequired('Tutorial del IDE');
      component.ideTutorialChosen.set(true);
      fixture.detectChanges();
    };
    const unavailable = (): WriteHttpError =>
      new WriteHttpError(503, 'Service unavailable', {
        code: undefined,
        type: undefined,
        title: undefined,
        detail: undefined,
        retryAfter: undefined,
      });

    it('offers the switch for a practical workspace challenge, with its warning', () => {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('app-challenge-definition-card generic-switch')).not.toBeNull();
      expect(root.textContent).toContain('Desafío tutorial del IDE');
      expect(root.textContent).toContain(
        'No da experiencia ni monedas. Es informativo, a modo de tutorial para el alumno.',
      );
    });

    it('is off by default and a normal creation sends no mark to either backend', () => {
      fillRequired('Algoritmos');
      component.onSubmit();

      expect(serviceStub.lastPayload).not.toHaveProperty('ideTutorial');
      // Exactly the arguments it always had: no eighth one.
      expect(ensureFromMotor.mock.calls[0]).toHaveLength(7);
    });

    it('sends the mark to Motor AND to Practical in the same creation', () => {
      marked();

      component.onSubmit();

      expect(serviceStub.lastPayload?.ideTutorial).toBe(true);
      expect(ensureFromMotor).toHaveBeenCalledTimes(1);
      expect(ensureFromMotor.mock.calls[0]).toHaveLength(8);
      expect(ensureFromMotor.mock.calls[0][7]).toBe(true);
    });

    it('never marks only one side: a theoretical challenge drops it for both', () => {
      marked();
      component.type.set('THEORETICAL');
      fixture.detectChanges();

      component.onSubmit();

      expect(serviceStub.lastPayload).not.toHaveProperty('ideTutorial');
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          'app-challenge-definition-card generic-switch',
        ),
      ).toBeNull();
    });

    it('is not offered, nor sent, for an inline modality', () => {
      marked();
      component.practicalType.set(PracticalChallengeType.BugHunting);
      fixture.detectChanges();

      component.onSubmit();

      expect(serviceStub.lastPayload).not.toHaveProperty('ideTutorial');
      expect(ensureFromMotor.mock.calls[0]).toHaveLength(7);
    });

    it('keeps the mark of the draft for the retry, even if the author changes the switch meanwhile', () => {
      marked();
      ensureFromMotor.mockReturnValueOnce(throwError(() => unavailable()));

      component.onSubmit();
      expect(component.createdChallenge()).not.toBeNull();
      component.ideTutorialChosen.set(false);
      fixture.detectChanges();
      component.onSubmit();

      expect(serviceStub.callCount).toBe(1);
      expect(ensureFromMotor).toHaveBeenCalledTimes(2);
      expect(ensureFromMotor.mock.calls[1][7]).toBe(true);
    });

    it('locks the switch once the Motor draft exists', () => {
      marked();
      ensureFromMotor.mockReturnValueOnce(throwError(() => unavailable()));

      component.onSubmit();
      fixture.detectChanges();

      const toggle = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        'app-challenge-definition-card generic-switch input',
      );
      expect(toggle?.disabled).toBe(true);
    });

    it('leaves no half-marked state when Practical refuses for good: the Motor draft is archived', () => {
      const archive = vi.fn(() => of(mockCreatedChallenge));
      (serviceStub as unknown as { updateChallengeStatus: unknown }).updateChallengeStatus =
        archive;
      marked();
      ensureFromMotor.mockReturnValueOnce(
        throwError(
          () =>
            new WriteHttpError(422, 'Unprocessable', {
              code: 'PRACTICAL_COMPOSITION_REFUSED',
              type: undefined,
              title: undefined,
              detail: undefined,
              retryAfter: undefined,
            }),
        ),
      );

      component.onSubmit();

      expect(archive).toHaveBeenCalledExactlyOnceWith(mockCreatedChallenge.id, 'ARCHIVED');
      expect(component.createdChallenge()).toBeNull();
      // A new try starts over, from the switch the author sees now.
      ensureFromMotor.mockClear();
      component.onSubmit();
      expect(serviceStub.lastPayload?.ideTutorial).toBe(true);
      expect(ensureFromMotor.mock.calls[0][7]).toBe(true);
    });

    it('does not open the authoring editor when Practical failed (the author is told instead)', () => {
      marked();
      ensureFromMotor.mockReturnValueOnce(throwError(() => unavailable()));

      component.onSubmit();

      expect(navigate).not.toHaveBeenCalled();
      expect(component.errorMessage()).not.toBe('');
    });
  });

  describe('the Motor draft of a practical challenge', () => {
    const unprocessable = (): WriteHttpError =>
      new WriteHttpError(422, 'Unprocessable', {
        code: 'PRACTICAL_COMPOSITION_REFUSED',
        type: undefined,
        title: undefined,
        detail: undefined,
        retryAfter: undefined,
      });
    let archive: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      archive = vi.fn(() => of(mockCreatedChallenge));
      (serviceStub as unknown as { updateChallengeStatus: unknown }).updateChallengeStatus =
        archive;
    });

    it('is not created when the final check of the combination refuses it', () => {
      fillRequired('Algoritmos');
      fakeSelection().revalidation = of(false);

      component.onSubmit();

      expect(fakeSelection().revalidations).toBe(1);
      expect(serviceStub.callCount).toBe(0);
      expect(ensureFromMotor).not.toHaveBeenCalled();
      expect(component.submitting()).toBe(false);
      expect(component.errorMessage()).toBe(spanishI18n().t('technologySelector.notResolved'));
    });

    it('is created after the final check accepts the combination', () => {
      fillRequired('Algoritmos');

      component.onSubmit();

      expect(fakeSelection().revalidations).toBe(1);
      expect(serviceStub.callCount).toBe(1);
    });

    it('is archived when Practical refuses the combination for good', () => {
      fillRequired('Algoritmos');
      ensureFromMotor.mockReturnValueOnce(throwError(() => unprocessable()));

      component.onSubmit();

      expect(archive).toHaveBeenCalledExactlyOnceWith(mockCreatedChallenge.id, 'ARCHIVED');
      expect(component.createdChallenge()).toBeNull();
    });

    it('ignores a failure of the archive itself', () => {
      fillRequired('Algoritmos');
      archive.mockReturnValueOnce(throwError(() => new Error('down')));
      ensureFromMotor.mockReturnValueOnce(throwError(() => unprocessable()));

      expect(() => component.onSubmit()).not.toThrow();
      expect(component.submitting()).toBe(false);
    });

    it('is kept for the retry on a 503, and archived only when the author abandons', () => {
      fillRequired('Algoritmos');
      ensureFromMotor.mockReturnValueOnce(
        throwError(
          () =>
            new WriteHttpError(503, 'Service unavailable', {
              code: undefined,
              type: undefined,
              title: undefined,
              detail: undefined,
              retryAfter: undefined,
            }),
        ),
      );

      component.onSubmit();
      expect(archive).not.toHaveBeenCalled();
      expect(component.createdChallenge()).not.toBeNull();

      component.onCancel();
      expect(archive).toHaveBeenCalledExactlyOnceWith(mockCreatedChallenge.id, 'ARCHIVED');
    });

    it('is not archived when the preparation succeeded', async () => {
      fillRequired('Algoritmos');
      component.onSubmit();
      await fixture.whenStable();

      component.onCancel();

      expect(archive).not.toHaveBeenCalled();
    });
  });

  it('retries preparation with the same created id instead of creating another challenge', async () => {
    fillRequired();
    ensureFromMotor.mockReturnValueOnce(throwError(() => new Error('Offline')));
    component.onSubmit();
    fixture.detectChanges();
    expect(serviceStub.callCount).toBe(1);
    expect(component.fieldsDisabled()).toBe(true);
    expect(component.errorMessage()).toContain('El desafío ya se creó');
    expect(navigate).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Continuar al contenido');
    component.onSubmit();
    await fixture.whenStable();
    expect(serviceStub.callCount).toBe(1);
    expect(ensureFromMotor).toHaveBeenCalledTimes(2);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('stays on the screen with the workspace message when the Git workspace is not configured', () => {
    fillRequired('Algoritmos');
    ensureFromMotor.mockReturnValueOnce(
      throwError(
        () =>
          new WriteHttpError(503, 'Service unavailable', {
            code: 'PRACTICAL_WORKSPACE_NOT_CONFIGURED',
            type: undefined,
            title: undefined,
            detail: 'raw backend detail that must never be displayed',
            retryAfter: undefined,
          }),
      ),
    );

    component.onSubmit();
    fixture.detectChanges();

    expect(ensureFromMotor).toHaveBeenCalledTimes(1);
    expect(component.errorMessage()).toBe(
      spanishI18n().t('practicalLanguages.workspaceNotConfigured'),
    );
    expect(component.errorMessage()).not.toContain('raw backend detail');
    expect(component.submitting()).toBe(false);
    expect(component.preparingPractical()).toBe(false);
    const visited = [...navigate.mock.calls, ...navigateByUrl.mock.calls].map(call =>
      JSON.stringify(call[0]),
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(visited.some(url => url.includes('/challenges/practical/edit/'))).toBe(false);
    expect(visited.some(url => url.includes('/setup/'))).toBe(false);
  });

  it('keeps the form and explains how to fix a practical refused for missing Git identity', () => {
    fillRequired('Algoritmos');
    component.description.set('Resolver ejercicios básicos');
    serviceStub.failure = backendProblem(422, 'PRACTICAL_PROFESSOR_GIT_NOT_CONFIGURED');

    component.onSubmit();
    fixture.detectChanges();

    expect(serviceStub.callCount).toBe(1);
    expect(ensureFromMotor).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(component.createdChallenge()).toBeNull();
    expect(component.fieldsDisabled()).toBe(false);
    expect(component.title()).toBe('Algoritmos');
    expect(component.description()).toBe('Resolver ejercicios básicos');
    expect(component.errorMessage()).toContain('GitHub');
    expect(component.errorMessage()).not.toContain('raw backend detail');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('GitHub');
    const gitLink = host.querySelector<HTMLAnchorElement>('generic-callout a[href="/profile"]');
    expect(gitLink).not.toBeNull();
    expect(gitLink?.getAttribute('target')).toBe('_blank');
    expect(gitLink?.getAttribute('rel')).toContain('noopener');
  });

  it('keeps the form and asks to retry when Git eligibility cannot be checked', () => {
    fillRequired('Algoritmos');
    component.description.set('Resolver ejercicios básicos');
    serviceStub.failure = backendProblem(503, 'PRACTICAL_AUTHORING_ELIGIBILITY_UNAVAILABLE');

    component.onSubmit();
    fixture.detectChanges();

    expect(serviceStub.callCount).toBe(1);
    expect(ensureFromMotor).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(component.createdChallenge()).toBeNull();
    expect(component.fieldsDisabled()).toBe(false);
    expect(component.title()).toBe('Algoritmos');
    expect(component.description()).toBe('Resolver ejercicios básicos');
    expect(component.errorMessage().toLowerCase()).toContain('reintent');
    expect(component.errorMessage()).not.toContain('raw backend detail');
  });

  it('creates the practical again after the Git refusal is fixed, without an invented id', async () => {
    fillRequired('Algoritmos');
    serviceStub.failure = backendProblem(422, 'PRACTICAL_PROFESSOR_GIT_NOT_CONFIGURED');

    component.onSubmit();
    expect(component.createdChallenge()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();

    serviceStub.failure = null;
    component.onSubmit();
    await fixture.whenStable();

    expect(serviceStub.callCount).toBe(2);
    expect(ensureFromMotor).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('keeps the pending preparation destination immutable and prevents repeated submits', async () => {
    fillRequired();
    const pending = new Subject<{ courseCohortId: string }>();
    ensureFromMotor.mockReturnValueOnce(pending);
    component.onSubmit();
    component.onSubmit();
    expect(serviceStub.callCount).toBe(1);
    expect(component.preparingPractical()).toBe(true);
    teaching.options.set({
      courses: [{ value: 'other-course', label: 'Other course' }],
      cohorts: [{ value: 'other-cohort', courseId: 'other-course', label: 'Other cohort' }],
    });
    pending.next({ courseCohortId: DESTINATION_COHORT_ID });
    pending.complete();
    await fixture.whenStable();
    expect(component.submitting()).toBe(false);
    expect(navigate.mock.calls[0][1]?.queryParams?.['courseCohortId']).toBe(DESTINATION_COHORT_ID);
  });

  it('blocks a stored practical challenge belonging to a different cohort', () => {
    fillRequired();
    ensureFromMotor.mockReturnValueOnce(of({ courseCohortId: 'other-cohort' }));
    component.onSubmit();
    expect(component.errorMessage()).toBeTruthy();
    expect(component.submitting()).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('recovers from rejected navigation without repeating Motor creation', async () => {
    fillRequired();
    navigate.mockRejectedValueOnce(new Error('Navigation failed'));
    component.onSubmit();
    await fixture.whenStable();
    expect(component.errorMessage()).toContain('no pudimos abrir');
    expect(component.submitting()).toBe(false);
    component.onSubmit();
    await fixture.whenStable();
    expect(serviceStub.callCount).toBe(1);
    expect(navigate).toHaveBeenCalledTimes(2);
  });

  it('shows every setting at once, without groups, and sends what was chosen', async () => {
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();

    expect(root.querySelector('[role="tab"]')).toBeNull();
    expect(root.querySelector('generic-disclosure')).toBeNull();
    component.title.set('Algoritmos');
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 250 });
    fixture.detectChanges();
    await fixture.whenStable();
    component.onSubmit();
    expect(serviceStub.lastPayload?.settings?.coins).toBe(250);
  });

  it('groups the form in cards, with the passing score beside the other scoring settings', async () => {
    const root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();

    expect(root.querySelectorAll('.cards-grid > app-challenge-definition-card').length).toBe(1);
    expect(root.querySelectorAll('.cards-grid > app-challenge-rules-card').length).toBe(1);
    expect(root.querySelector('app-challenge-definition-card')?.textContent).toContain(
      'El desafío',
    );
    expect(root.querySelector('app-challenge-rules-card')?.textContent).toContain('Reglas');
    expect(root.querySelector('.page-subtitle')).toBeNull();
    expect(root.textContent).not.toContain('Definí los parámetros académicos');
  });

  it('focuses an invalid description even with the advanced groups open', async () => {
    component.title.set('Algoritmos');
    component.description.set('<p>' + 'B'.repeat(20000) + '</p>');
    fixture.detectChanges();
    await fixture.whenStable();
    component.onSubmit();
    await fixture.whenStable();
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
      'textarea#rtEditor[name="description"]',
    );
    expect(document.activeElement).toBe(field);
    expect(serviceStub.callCount).toBe(0);
  });

  it('starts a new challenge with a passing score of 60 and no authorable rewards, without counting it as a change', () => {
    expect(component.approvalThreshold()).toBe('60');
    expect(component.settings().coins).toBeNull();
    expect(component.settings().xp).toBeNull();
    expect(component.hasUnsavedChanges()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Sugerido: 60.');
  });

  it('shows no suggestion under the retries field, nor a counter under the description', () => {
    const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).not.toContain('Sugerido: 2');
    expect(text()).not.toContain('0/500');

    component.retries.set('0');
    fixture.detectChanges();

    expect(text()).not.toContain('Un solo intento');
  });

  it('shows the level-one page heading beneath the top bar breadcrumb', () => {
    const heading = (fixture.nativeElement as HTMLElement).querySelector('h1');
    expect(heading?.textContent).toContain('Nuevo desafío práctico');
    expect(heading?.classList.contains('visually-hidden')).toBe(false);
  });

  it('puts the retry-only options on standard when the retries are changed to 0', async () => {
    component.settings.set({
      ...CHALLENGE_SETTINGS_DEFAULTS,
      cooldownMinutes: 30,
      retryPenaltyPercent: 20,
      countedAttempt: 'LAST',
      coins: 40,
    });
    fixture.detectChanges();
    await fixture.whenStable();

    component.retries.set('0');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.settings().cooldownMinutes).toBe(0);
    expect(component.settings().retryPenaltyPercent).toBe(0);
    expect(component.settings().countedAttempt).toBe('BEST');
    expect(component.settings().coins).toBe(40);
  });

  it('never sends retry-only options with a single attempt, even if they were set elsewhere', () => {
    fillRequired();
    component.retries.set('0');
    component.settings.set({
      ...CHALLENGE_SETTINGS_DEFAULTS,
      cooldownMinutes: 45,
      retryPenaltyPercent: 15,
      countedAttempt: 'FIRST_PASSED',
      coins: 25,
    });

    component.onSubmit();

    const sent = serviceStub.lastPayload?.settings;
    expect(sent?.cooldownMinutes).toBe(0);
    expect(sent?.retryPenaltyPercent).toBe(0);
    expect(sent?.countedAttempt).toBe('BEST');
    expect(sent?.coins).toBe(25);
    expect(serviceStub.lastPayload?.retries).toBe(0);
  });

  it('sends the retry-only options untouched when there can be retries', () => {
    fillRequired();
    component.retries.set('3');
    component.settings.set({
      ...CHALLENGE_SETTINGS_DEFAULTS,
      cooldownMinutes: 45,
      retryPenaltyPercent: 15,
      countedAttempt: 'FIRST_PASSED',
    });

    component.onSubmit();

    const sent = serviceStub.lastPayload?.settings;
    expect(sent?.cooldownMinutes).toBe(45);
    expect(sent?.retryPenaltyPercent).toBe(15);
    expect(sent?.countedAttempt).toBe('FIRST_PASSED');
  });

  it('refuses retries above the PAR-13 ceiling before the engine does', () => {
    parameters().value.set({ ...FAKE_AUTHORING_PARAMETERS, maxRetries: 3 });
    fillRequired();
    component.retries.set('4');

    expect(component.retriesError()).toBe('El máximo de intentos que no consumen vidas es 3.');
    expect(component.isFormValid()).toBe(false);

    component.onSubmit();
    expect(serviceStub.callCount).toBe(0);
  });

  it('allows exactly the ceiling and anything below it, including 0', () => {
    parameters().value.set({ ...FAKE_AUTHORING_PARAMETERS, maxRetries: 3 });
    fillRequired();

    for (const retries of ['0', '1', '3']) {
      component.retries.set(retries);
      expect(component.retriesError()).toBe('');
      expect(component.isFormValid()).toBe(true);
    }
  });

  it('does not invent a ceiling when the engine does not expose the parameters', () => {
    parameters().value.set(null);
    fillRequired();
    component.retries.set('50');

    expect(component.retriesError()).toBe('');
    expect(component.isFormValid()).toBe(true);
  });

  it('applies the ceiling that arrives after the form was already filled', () => {
    parameters().value.set(null);
    fillRequired();
    component.retries.set('9');
    expect(component.isFormValid()).toBe(true);

    parameters().value.set({ ...FAKE_AUTHORING_PARAMETERS, maxRetries: 4 });

    expect(component.isFormValid()).toBe(false);
    expect(component.retriesError()).toContain('máximo de intentos que no consumen vidas es 4');
  });

  it('renders help on the two new card headers', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(
      root.querySelector('app-challenge-definition-card .cardh app-field-help'),
    ).not.toBeNull();
    expect(root.querySelector('app-challenge-rules-card .cardh app-field-help')).not.toBeNull();
  });

  it('opens theoretical authoring for a theoretical challenge', () => {
    serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
    fillRequired();
    component.type.set('THEORETICAL');
    teaching.error.set(new Error('Cohorts unavailable'));
    component.onSubmit();
    expect(ensureFromMotor).not.toHaveBeenCalled();
    // Without a course in the URL Motor keeps the challenge as its author's.
    expect(serviceStub.lastPayload).not.toHaveProperty('courseCohortId');
    expect(navigate).toHaveBeenCalledWith(
      ['/challenges', 'theoretical', 'authoring', mockCreatedChallenge.id],
      { state: { challenge: { ...mockCreatedChallenge, type: 'THEORETICAL' } } },
    );
  });

  it('submits on Enter from a single-line field of the form', () => {
    fillRequired();
    const root = fixture.nativeElement as HTMLElement;
    const field = [...root.querySelectorAll<HTMLInputElement>('.create-challenge-form input')].find(
      input => input.type === 'text',
    )!;

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    field.dispatchEvent(enter);

    expect(enter.defaultPrevented).toBe(true);
    expect(serviceStub.callCount).toBe(1);
  });

  it('keeps the Enter that confirms an IME composition from submitting', () => {
    fillRequired();
    const root = fixture.nativeElement as HTMLElement;
    const field = [...root.querySelectorAll<HTMLInputElement>('.create-challenge-form input')].find(
      input => input.type === 'text',
    )!;

    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    field.dispatchEvent(enter);

    expect(enter.defaultPrevented).toBe(false);
    expect(serviceStub.callCount).toBe(0);
  });

  it('keeps Enter out of the submit when it comes from a multi-line field', () => {
    const textarea = document.createElement('textarea');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    textarea.dispatchEvent(enter);

    component.submitOnEnter(enter);

    expect(enter.defaultPrevented).toBe(false);
    expect(serviceStub.callCount).toBe(0);
  });

  it('keeps the leave confirmation cancel on the app-wide Seguir editando wording', async () => {
    component.pendingNavigation.set({ cancel: true });
    fixture.detectChanges();
    await fixture.whenStable();

    const modal = (fixture.nativeElement as HTMLElement).querySelector('generic-confirm-modal');
    expect(modal?.textContent).toContain('Seguir editando');
    expect(modal?.textContent).not.toContain('Cancelar');
  });

  it('focuses the first invalid field without submitting', async () => {
    component.title.set('');
    component.onSubmit();
    await fixture.whenStable();

    expect(component.titleError()).toBeTruthy();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('#tm');
    expect(document.activeElement).toBe(input);
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    const [errorId] = input?.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    expect(root.querySelector('#' + errorId)?.textContent?.trim()).toBe(component.titleError());
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates title max length of 100 characters', () => {
    component.title.set('A'.repeat(101));
    component.onSubmit();

    expect(component.titleError()).toBe('El título no puede superar los 100 caracteres.');
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates description HTML max length of 20000 characters', () => {
    component.title.set('Algoritmos');
    component.description.set('<p>' + 'B'.repeat(20000) + '</p>');
    component.onSubmit();

    expect(component.descriptionError()).toBe(
      'La descripción HTML no puede superar los 20.000 caracteres.',
    );
    expect(serviceStub.callCount).toBe(0);
  });

  it('submits a plain title and serialized description HTML', () => {
    component.title.set('Árboles');
    component.description.set('<p>Texto <strong>rico</strong></p>');
    component.onSubmit();

    expect(serviceStub.lastPayload?.title).toBe('Árboles');
    expect(serviceStub.lastPayload?.description).toBe('<p>Texto <strong>rico</strong></p>');
  });

  it('rejects negative retries', () => {
    component.title.set('Algoritmos');
    component.retries.set('-1');
    component.onSubmit();

    expect(component.retriesError()).toBe(
      'La cantidad de intentos que no consumen vidas debe ser un número entero mayor o igual a 0.',
    );
    expect(serviceStub.callCount).toBe(0);
  });

  function parameters(): FakeAuthoringParametersService {
    return TestBed.inject(AuthoringParametersService) as unknown as FakeAuthoringParametersService;
  }

  it('accepts retries above three, which PAR-13 now allows', () => {
    parameters().value.set({ ...FAKE_AUTHORING_PARAMETERS, maxRetries: 5 });
    fillRequired();
    component.retries.set('5');
    component.onSubmit();

    expect(component.retriesError()).toBe('');
    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastPayload?.retries).toBe(5);
  });

  it('takes the threshold cap from the configured score scale', () => {
    fillRequired();
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, maxScore: 200 });
    component.approvalThreshold.set('150');
    component.onSubmit();

    expect(component.approvalThresholdError()).toBe('');
    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastPayload?.approvalThreshold).toBe(150);
  });

  it('validates approval threshold range between 0 and the score scale', () => {
    component.title.set('Algoritmos');
    component.approvalThreshold.set('150');
    component.onSubmit();

    expect(component.approvalThresholdError()).toBe(
      'El puntaje de aprobación debe ser un número entero entre 0 y 100.',
    );
    expect(serviceStub.callCount).toBe(0);
  });

  it('blocks the submit when the engine would reject a setting', async () => {
    fillRequired();
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, timeLimitMinutes: 0 });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isFormValid()).toBe(false);
    component.onSubmit();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(serviceStub.callCount).toBe(0);
    expect(blockedNote()).toBeUndefined();
  });
  it('submits valid payload and opens the authoring page', () => {
    component.title.set('Introducción a Algoritmos');
    component.description.set('Resolver ejercicios básicos');
    component.type.set('PRACTICAL');
    component.difficulty.set('MEDIUM');
    component.retries.set('2');
    component.approvalThreshold.set('70');

    component.onSubmit();

    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastPayload).toEqual({
      title: 'Introducción a Algoritmos',
      description: 'Resolver ejercicios básicos',
      type: 'PRACTICAL',
      difficulty: 'MEDIUM',
      retries: 2,
      approvalThreshold: 70,
      // Rewards are not authorable: the engine resolves XP (PAR-01) and coins (PAR-03).
      settings: {
        ...CHALLENGE_SETTINGS_DEFAULTS,
        coins: null,
        llmAllowed: false,
        tutorMode: null,
      },
    });
    expect(navigate).toHaveBeenCalledWith(
      ['/challenges', 'practical', 'edit', mockCreatedChallenge.id],
      {
        queryParams: { courseCohortId: DESTINATION_COHORT_ID },
        state: { challenge: mockCreatedChallenge },
      },
    );
  });

  describe('dates are no longer part of the form', () => {
    it('renders no opening or deadline controls', () => {
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('generic-date-field')).toBeNull();
      expect(root.querySelector('generic-time-field')).toBeNull();
      expect(root.textContent).not.toContain('Vence');
    });

    it('does not send dueDate nor opensAt when creating, not even as null', async () => {
      fillRequired();
      component.onSubmit();
      await fixture.whenStable();

      expect(serviceStub.callCount).toBe(1);
      expect(serviceStub.lastPayload).not.toHaveProperty('dueDate');
      expect(serviceStub.lastPayload).not.toHaveProperty('opensAt');
    });

    it('keeps Crear operable with only the title filled', () => {
      expect(createButton()?.disabled).toBe(false);
      expect(blockedNote()).toBeUndefined();

      component.title.set('Algoritmos');
      fixture.detectChanges();

      expect(component.isFormValid()).toBe(true);
      expect(createButton()?.disabled).toBe(false);
    });
  });

  describe('engine refusals', () => {
    it('points at the advanced settings when the engine refused one of them', () => {
      fillRequired();
      serviceStub.failure = refusal('settings.max_score');
      component.onSubmit();

      expect(component.errorMessage()).toBe(
        'Revisa los valores de la configuración avanzada y vuelve a intentarlo.',
      );
      expect(component.titleError()).toBe('');
    });

    it('shows a refusal of the items on their switch until the settings change', async () => {
      fillRequired();
      serviceStub.failure = refusal('settings.items_allowed');
      component.onSubmit();
      fixture.detectChanges();
      await fixture.whenStable();

      const message =
        'El servidor no aceptó el uso de items sin efectos permitidos. Desactivá y volvé a activar el uso de items para permitir todos los efectos.';
      expect(component.refusedSettingsFields()).toEqual(['itemsAllowed']);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(message);

      component.settings.update(current => ({ ...current, coins: 10 }));
      expect(component.refusedSettingsFields()).toEqual([]);
    });

    it('blocks a submit that allows items without any effect', () => {
      fillRequired();
      component.settings.update(current => ({
        ...current,
        itemsAllowed: true,
        allowedItemEffects: [],
      }));
      fixture.detectChanges();

      component.onSubmit();

      expect(serviceStub.callCount).toBe(0);
    });

    it('keeps the general message when the engine names no field it can mark', () => {
      fillRequired();
      // A rule over the whole body is reported under the name of the request object.
      serviceStub.failure = refusal('challengeCreateRequest');
      component.onSubmit();

      expect(component.errorMessage()).toBe(
        'No pudimos crear el desafío. Revisa los datos del formulario y vuelve a intentarlo.',
      );
    });
  });

  it('asks before leaving with a draft and only navigates once it is confirmed', async () => {
    component.title.set('Borrador');
    fixture.detectChanges();
    component.requestCancel();
    fixture.detectChanges();

    expect(serviceStub.callCount).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
    expect(component.pendingNavigation()).toEqual({ cancel: true });
    expect(component.title()).toBe('Borrador');

    component.cancelLeave();
    expect(component.pendingNavigation()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(component.title()).toBe('Borrador');

    component.requestCancel();
    component.confirmLeave();
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/courses');
    expect(component.title()).toBe('');
  });

  describe('course authoring context', () => {
    const COHORT_ID = '550e8400-e29b-41d4-a716-446655440000';
    const SECTION_ID = '6ba7b810-9dad-41d1-80b4-00c04fd430c8';
    const COURSE_RETURN_URL = '/courses/12/sections/34?tab=students#challenges';

    /** Rebuilds the page with the query string (and optional challenge id) of the entry. */
    async function openWithContext(
      queryParams: Record<string, string>,
      challengeId?: string,
    ): Promise<{ setQuery: (params: Record<string, string>) => void }> {
      TestBed.resetTestingModule();
      serviceStub = new ChallengesServiceStub();
      navigate.mockClear();
      navigateByUrl.mockClear();
      const queryParamMap = new BehaviorSubject(convertToParamMap(queryParams));
      await TestBed.configureTestingModule({
        imports: [ChallengeCreatePageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideJavaCatalog(),
          provideFakeAuthoringParameters(),
          { provide: ChallengesService, useValue: serviceStub },
          { provide: TeachingOptionsService, useValue: teaching },
          { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
          {
            provide: Router,
            useValue: { navigate, navigateByUrl, events: new Subject(), url: '/' },
          },
          provideSpanishI18n({
            'challengeCreate.ui.validation.descriptionHtmlTooLong':
              'La descripción HTML no puede superar los 20.000 caracteres.',
          }),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap(challengeId ? { challengeId } : {}),
                queryParamMap: queryParamMap.value,
                data: {},
              },
              queryParamMap: queryParamMap.asObservable(),
            },
          },
        ],
      })
        .overrideComponent(ChallengeCreatePageComponent, {
          set: { providers: [provideFakeTechnologySelection()] },
        })
        .compileComponents();
      fixture = TestBed.createComponent(ChallengeCreatePageComponent);
      fixture.detectChanges();
      component = fixture.componentInstance;
      const httpMock = TestBed.inject(HttpTestingController);
      const pendingCohort = httpMock.match(r => r.url.includes('/course/course-cohorts/'));
      for (const req of pendingCohort) {
        const cohortId = req.request.url.split('/').pop() ?? 'cohort';
        req.flush({
          id: cohortId,
          courseBaseId: 'base-1',
          courseBaseName: 'Programming',
          status: 'ACTIVE',
          startDate: '2026-03-01',
          endDate: '2026-11-30',
          aiEnabled: true,
        });
      }
      return {
        setQuery: (params: Record<string, string>): void => {
          queryParamMap.next(convertToParamMap(params));
        },
      };
    }

    it('preselects and locks the modality requested by the course section', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        courseCohortId: COHORT_ID,
        sectionId: SECTION_ID,
        returnUrl: COURSE_RETURN_URL,
      });

      expect(component.type()).toBe('THEORETICAL');
      expect(component.isTypeLocked()).toBe(true);
      const typeButtons = (
        fixture.nativeElement as HTMLElement
      ).querySelectorAll<HTMLButtonElement>(
        'app-challenge-definition-card .type-seg button[aria-pressed]',
      );
      expect(typeButtons.length).toBeGreaterThan(0);
      expect([...typeButtons].every(button => button.disabled)).toBe(true);
    });

    it('never falls back to a different cohort when the course context is unavailable or malformed', async () => {
      const entry = await openWithContext({
        origin: 'course',
        courseCohortId: '6ba7b810-9dad-41d1-80b4-00c04fd430c8',
      });
      fillRequired();
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);
      expect(component.practicalDestination()).toBeUndefined();
      entry.setQuery({ origin: 'course', courseCohortId: 'not-a-uuid' });
      fixture.detectChanges();
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);
      expect(component.practicalDestination()).toBeUndefined();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-teaching-destination-picker'),
      ).toBeNull();
    });

    it('creates a theoretical challenge in the course of the URL, so its quiz cannot be bound elsewhere', async () => {
      serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        courseCohortId: COHORT_ID,
        returnUrl: COURSE_RETURN_URL,
      });
      fillRequired();

      component.onSubmit();

      expect(serviceStub.lastPayload).toMatchObject({
        type: 'THEORETICAL',
        courseCohortId: COHORT_ID,
      });
    });

    it('answers an unusable course cohort with a single message: the inline notice, no extra callout', async () => {
      await openWithContext({ origin: 'course', courseCohortId: 'missing-cohort' });
      fillRequired();
      component.onSubmit();
      fixture.detectChanges();

      expect(serviceStub.callCount).toBe(0);
      expect(component.errorMessage()).toBe('');
      expect(blockedNote()).toContain('No pudimos verificar el contexto del curso');
      const root = fixture.nativeElement as HTMLElement;
      // No second, differently worded message on top of the notice.
      expect(root.textContent).not.toContain('No encontramos ninguna comisión disponible');
      expect(document.activeElement).toBe(root.querySelector('.create-blocked'));
    });

    it('fills the basic fields a roadmap node editor already chose', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        title: 'Bucles',
        description: 'Practicar for',
        difficulty: 'ADVANCED',
        returnUrl: COURSE_RETURN_URL,
      });

      expect(component.title()).toBe('Bucles');
      expect(component.description()).toBe('Practicar for');
      expect(component.difficulty()).toBe('ADVANCED');
    });

    it('continues to the authoring screen carrying the node that waits for the challenge', async () => {
      await openWithContext({
        origin: 'course',
        type: 'PRACTICAL',
        nodeUnitId: 'unit-7',
        returnUrl: COURSE_RETURN_URL,
      });
      fillRequired();

      component.onSubmit();

      // The node is linked when the author leaves the authoring flow, once the challenge exists.
      expect(navigateByUrl).not.toHaveBeenCalled();
      const [path, extras] = navigate.mock.calls[0] as [
        string[],
        { queryParams: Record<string, string> },
      ];
      expect(path).toEqual(['/challenges', 'practical', 'edit', 'challenge-123']);
      expect(extras.queryParams['nodeUnitId']).toBe('unit-7');
      // The authoring screen names the challenge without asking for it again.
      expect((extras as { state?: { challenge?: { id?: string } } }).state?.challenge?.id).toBe(
        'challenge-123',
      );
    });

    it('goes back to the course when a creation opened from a unit is cancelled', async () => {
      await openWithContext({
        origin: 'course',
        nodeUnitId: 'unit-7',
        returnUrl: COURSE_RETURN_URL,
      });

      component.requestCancel();

      expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
    });

    it('leaves the modality unlocked and practical by default when the course entry carries none', async () => {
      await openWithContext({
        origin: 'course',
        courseCohortId: COHORT_ID,
        sectionId: SECTION_ID,
        returnUrl: COURSE_RETURN_URL,
      });

      expect(component.type()).toBe('PRACTICAL');
      expect(component.isTypeLocked()).toBe(false);
      const host = fixture.nativeElement as HTMLElement;
      expect(
        [
          ...host.querySelectorAll<HTMLButtonElement>(
            'app-challenge-definition-card .type-seg button[aria-pressed]',
          ),
        ].every(button => !button.disabled),
      ).toBe(true);
      expect(host.textContent).not.toContain('Modalidad fijada desde la sección del curso');

      component.type.set('THEORETICAL');
      fixture.detectChanges();
      expect(component.type()).toBe('THEORETICAL');
    });

    it('follows a new requested modality when the reused create page gets a new context', async () => {
      const route = await openWithContext({});
      component.type.set('THEORETICAL');
      fixture.detectChanges();
      expect(component.isTypeLocked()).toBe(false);

      route.setQuery({ origin: 'course', type: 'PRACTICAL', returnUrl: COURSE_RETURN_URL });
      fixture.detectChanges();

      expect(component.type()).toBe('PRACTICAL');
      expect(component.isTypeLocked()).toBe(true);
      const typeButtons = (
        fixture.nativeElement as HTMLElement
      ).querySelectorAll<HTMLButtonElement>(
        'app-challenge-definition-card .type-seg button[aria-pressed]',
      );
      expect(typeButtons.length).toBeGreaterThan(0);
      expect([...typeButtons].every(button => button.disabled)).toBe(true);
    });

    it('opened from a roadmap node, its Cancel names the node and goes back to it', async () => {
      await openWithContext({
        origin: 'course',
        courseCohortId: COHORT_ID,
        nodeUnitId: 'unit-7',
        returnUrl: COURSE_RETURN_URL,
      });
      const cancel = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.btn-cancel',
      )!;

      expect(cancel.textContent?.trim()).toBe('Cancelar y volver al nodo');
      cancel.click();
      await fixture.whenStable();

      expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
    });

    it('opened from a roadmap node in read-only, its button names the node', async () => {
      await openWithContext(
        {
          origin: 'course',
          courseCohortId: COHORT_ID,
          nodeUnitId: 'unit-7',
          returnUrl: COURSE_RETURN_URL,
        },
        'challenge-existing-1',
      );
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(component.cancelButtonKey()).toBe('challengeForm.backToNode');
      const cancel = (fixture.nativeElement as HTMLElement).querySelector('.btn-cancel');
      expect(cancel?.textContent?.trim()).toBe('Volver al nodo');
    });

    it('opened from the course alone, keeps «Cancelar»', async () => {
      await openWithContext({ origin: 'course', returnUrl: COURSE_RETURN_URL });

      expect(component.cancelButtonKey()).toBe('challengeForm.cancel');
    });

    it('keeps the standalone selection when the query update carries no modality', async () => {
      const route = await openWithContext({});
      component.type.set('THEORETICAL');
      fixture.detectChanges();

      route.setQuery({ origin: 'course', returnUrl: COURSE_RETURN_URL });
      fixture.detectChanges();

      expect(component.type()).toBe('THEORETICAL');
      expect(component.isTypeLocked()).toBe(false);
    });

    it('drops the URL-fixed modality when a query update removes it', async () => {
      const route = await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });
      expect(component.type()).toBe('THEORETICAL');

      route.setQuery({ origin: 'course', returnUrl: COURSE_RETURN_URL });
      fixture.detectChanges();

      expect(component.type()).toBe('PRACTICAL');
      expect(component.isTypeLocked()).toBe(false);
      expect(component.hasUnsavedChanges()).toBe(false);
    });

    it('keeps the requested modality in the payload although the select is disabled', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });
      fillRequired();

      component.onSubmit();

      expect(serviceStub.lastPayload?.type).toBe('THEORETICAL');
    });

    it('does not treat the modality chosen by the URL as an unsaved change', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });

      expect(component.hasUnsavedChanges()).toBe(false);

      component.title.set('Borrador');

      expect(component.hasUnsavedChanges()).toBe(true);
    });

    it('resets back to the modality in the URL, not the standard one', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });
      component.title.set('Borrador');
      component.type.set('PRACTICAL');

      component.requestCancel();
      expect(component.pendingNavigation()).toEqual({ cancel: true });
      component.confirmLeave();
      await fixture.whenStable();

      expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
      expect(component.type()).toBe('THEORETICAL');
      expect(component.title()).toBe('');
    });

    it('sends Cancel straight to the course return URL when the form is clean', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });

      component.requestCancel();

      expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('resumes Cancel to the course return URL after confirming a draft', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });
      component.title.set('Borrador');

      component.requestCancel();
      expect(navigateByUrl).not.toHaveBeenCalled();

      component.confirmLeave();
      await fixture.whenStable();

      expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('falls back to the courses when the entry return URL is unsafe', async () => {
      await openWithContext({ origin: 'course', returnUrl: 'https://evil.example/steal' });
      component.title.set('Borrador');

      component.requestCancel();
      component.confirmLeave();
      await fixture.whenStable();

      expect(navigateByUrl).toHaveBeenCalledWith('/courses');
    });

    it('resolves the course cohort automatically and propagates context directly to the editor', async () => {
      await openWithContext({
        origin: 'course',
        type: 'PRACTICAL',
        courseCohortId: COHORT_ID,
        sectionId: SECTION_ID,
        returnUrl: COURSE_RETURN_URL,
      });
      fillRequired();

      component.onSubmit();

      expect(navigate).toHaveBeenCalledWith(
        ['/challenges', 'practical', 'edit', mockCreatedChallenge.id],
        {
          queryParams: {
            origin: 'course',
            courseCohortId: COHORT_ID,
            sectionId: SECTION_ID,
            returnUrl: COURSE_RETURN_URL,
            // The course allows AI and the Evaluator was left unchecked: the choice travels.
            aiEvaluator: 'INTERNAL',
          },
          state: { challenge: mockCreatedChallenge },
        },
      );
      const context = navigate.mock.calls.at(-1)?.[1]?.queryParams as Record<string, unknown>;
      expect(Object.keys(context)).not.toContain('type');
      expect(ensureFromMotor).toHaveBeenCalledWith(
        mockCreatedChallenge.id,
        'course-base-1',
        PracticalChallengeType.AlgorithmsWithAutomaticTests,
        COHORT_ID,
        undefined,
        undefined,
        JAVA_COMPOSITION,
      );
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('app-teaching-destination-picker'),
      ).toBeNull();
    });

    it('propagates the context to the theoretical authoring screen', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        courseCohortId: COHORT_ID,
        sectionId: SECTION_ID,
        returnUrl: COURSE_RETURN_URL,
      });
      serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
      fillRequired();

      component.onSubmit();
      await fixture.whenStable();

      expect(navigate).toHaveBeenCalledWith(
        ['/challenges', 'theoretical', 'authoring', mockCreatedChallenge.id],
        {
          queryParams: {
            origin: 'course',
            courseCohortId: COHORT_ID,
            sectionId: SECTION_ID,
            returnUrl: COURSE_RETURN_URL,
          },
          state: { challenge: { ...mockCreatedChallenge, type: 'THEORETICAL' } },
        },
      );
    });

    it('binds the course as the parent breadcrumb when opened from a course', async () => {
      let parentFactory: (() => ParentCrumb) | undefined;
      const bindSpy = vi
        .spyOn(BreadcrumbService.prototype, 'bindParentCrumb')
        .mockImplementation(factory => {
          parentFactory = factory;
        });

      await openWithContext({
        origin: 'course',
        courseCohortId: COHORT_ID,
        sectionId: SECTION_ID,
        returnUrl: COURSE_RETURN_URL,
      });

      expect(bindSpy).toHaveBeenCalled();
      expect(parentFactory?.()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programming', path: COURSE_RETURN_URL },
      ]);
    });

    it('defaults the parent breadcrumb path to /courses/:id/general when returnUrl is absent', async () => {
      let parentFactory: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        parentFactory = factory;
      });

      await openWithContext({
        origin: 'course',
        courseCohortId: COHORT_ID,
      });

      expect(parentFactory?.()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programming', path: `/courses/${COHORT_ID}/general` },
      ]);
    });

    it('keeps the default breadcrumb while loading and resolves once the cohort loads', async () => {
      let parentFactory: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        parentFactory = factory;
      });

      TestBed.resetTestingModule();
      serviceStub = new ChallengesServiceStub();
      navigate.mockClear();
      navigateByUrl.mockClear();
      const queryParamMap = new BehaviorSubject(
        convertToParamMap({
          origin: 'course',
          courseCohortId: COHORT_ID,
          sectionId: SECTION_ID,
          returnUrl: COURSE_RETURN_URL,
        }),
      );
      await TestBed.configureTestingModule({
        imports: [ChallengeCreatePageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideFakeLanguageCatalog(),
          provideFakeAuthoringParameters(),
          { provide: ChallengesService, useValue: serviceStub },
          { provide: TeachingOptionsService, useValue: teaching },
          { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
          {
            provide: Router,
            useValue: { navigate, navigateByUrl, events: new Subject(), url: '/' },
          },
          provideSpanishI18n(),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap({}),
                queryParamMap: queryParamMap.value,
                data: {},
              },
              queryParamMap: queryParamMap.asObservable(),
            },
          },
        ],
      }).compileComponents();
      fixture = TestBed.createComponent(ChallengeCreatePageComponent);
      fixture.detectChanges();
      component = fixture.componentInstance;

      expect(parentFactory?.()).toBeNull();

      const httpMock = TestBed.inject(HttpTestingController);
      // This setup uses the real selection store, so the card asks for the stack catalog too.
      httpMock
        .match(r => r.url.includes('/composition-capabilities'))
        .forEach(request => request.flush({ max_components: 3, capabilities: [] }));
      const pendingCohort = httpMock.match(r => r.url.includes('/course/course-cohorts/'));
      for (const req of pendingCohort) {
        req.flush({
          id: COHORT_ID,
          courseBaseId: 'base-1',
          courseBaseName: 'Programming',
          status: 'ACTIVE',
          startDate: '2026-03-01',
          endDate: '2026-11-30',
          aiEnabled: true,
        });
      }
      fixture.detectChanges();
      await fixture.whenStable();

      expect(parentFactory?.()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programming', path: COURSE_RETURN_URL },
      ]);
    });

    it('names the course crumb "Curso", not "Cursos" twice, when loading the cohort fails', async () => {
      let parentFactory: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        parentFactory = factory;
      });

      TestBed.resetTestingModule();
      serviceStub = new ChallengesServiceStub();
      navigate.mockClear();
      navigateByUrl.mockClear();
      const queryParamMap = new BehaviorSubject(
        convertToParamMap({
          origin: 'course',
          courseCohortId: COHORT_ID,
          returnUrl: COURSE_RETURN_URL,
        }),
      );
      await TestBed.configureTestingModule({
        imports: [ChallengeCreatePageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideFakeLanguageCatalog(),
          provideFakeAuthoringParameters(),
          { provide: ChallengesService, useValue: serviceStub },
          { provide: TeachingOptionsService, useValue: teaching },
          { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
          {
            provide: Router,
            useValue: { navigate, navigateByUrl, events: new Subject(), url: '/' },
          },
          provideSpanishI18n(),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap({}),
                queryParamMap: queryParamMap.value,
                data: {},
              },
              queryParamMap: queryParamMap.asObservable(),
            },
          },
        ],
      }).compileComponents();
      fixture = TestBed.createComponent(ChallengeCreatePageComponent);
      fixture.detectChanges();
      component = fixture.componentInstance;

      const httpMock = TestBed.inject(HttpTestingController);
      // This setup uses the real selection store, so the card asks for the stack catalog too.
      httpMock
        .match(r => r.url.includes('/composition-capabilities'))
        .forEach(request => request.flush({ max_components: 3, capabilities: [] }));
      const pending = httpMock.match(r => r.url.includes(`/course/course-cohorts/${COHORT_ID}`));
      for (const req of pending) {
        req.error(new ProgressEvent('Network error'), { status: 500, statusText: 'Server Error' });
      }
      fixture.detectChanges();
      await fixture.whenStable();

      expect(parentFactory?.()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Curso', path: COURSE_RETURN_URL },
      ]);
    });

    it('returns null parent breadcrumb when creating a challenge standalone', async () => {
      let parentFactory: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        parentFactory = factory;
      });

      await openWithContext({});

      expect(parentFactory?.()).toBeNull();
    });

    it('binds course parent breadcrumb and says backToCourse on cancel button when viewing in read-only mode from a course', async () => {
      let parentFactory: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        parentFactory = factory;
      });

      await openWithContext(
        {
          origin: 'course',
          courseCohortId: COHORT_ID,
          returnUrl: COURSE_RETURN_URL,
        },
        'challenge-existing-1',
      );
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(component.isReadOnly()).toBe(true);
      expect(parentFactory?.()).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programming', path: COURSE_RETURN_URL },
      ]);
      expect(component.cancelButtonKey()).toBe('challengeForm.backToCourse');
      const cancelBtn = (fixture.nativeElement as HTMLElement).querySelector('.btn-cancel');
      expect(cancelBtn?.textContent).toContain('Volver al curso');
    });

    it('displays backToCourse on cancel button when viewing read-only without course origin', async () => {
      await openWithContext({}, 'challenge-existing-1');
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(component.cancelButtonKey()).toBe('challengeForm.backToCourse');
      const cancelBtn = (fixture.nativeElement as HTMLElement).querySelector('.btn-cancel');
      expect(cancelBtn?.textContent).toContain('Volver al curso');
    });

    it('keeps the modality of the edited challenge over the one in the URL', async () => {
      await openWithContext(
        { origin: 'course', type: 'THEORETICAL', returnUrl: COURSE_RETURN_URL },
        mockCreatedChallenge.id,
      );

      const challenge = {
        ...mockCreatedChallenge,
        dueDate: FUTURE_DATE + 'T23:59:45',
        opensAt: null,
      };
      serviceStub.catalog.value.set(challenge);
      serviceStub.versions.value.set([
        { ...challenge, versionNumber: 1, changedFields: [], createdBy: challenge.authorId },
      ]);
      serviceStub.opening.value.set({ opensAt: null });
      fixture.detectChanges();

      expect(component.type()).toBe('PRACTICAL');
      expect(component.isTypeLocked()).toBe(false);
    });
  });
  it('starts with no assumption: Java is only used once the backend resolved it', () => {
    const fresh = TestBed.createComponent(ChallengeCreatePageComponent).componentInstance;
    expect(fresh.selection.resolved()).toBe(true);
    expect(component.languageOptions().map(option => option.value)).toEqual(['JAVA']);
  });

  it('sends the composition the backend resolved for a standalone JavaScript challenge', () => {
    catalogWith('JAVASCRIPT');
    fakeSelection().resolveAs(
      resolvedSelection(['javascript'], { language: 'JAVASCRIPT', executionFunction: 'FRONTEND' }),
    );
    settle();
    expect(component.programmingLanguage()).toBe('JAVASCRIPT');
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    fillRequired();
    component.onSubmit();
    expect(ensureFromMotor.mock.calls[0]).toEqual([
      mockCreatedChallenge.id,
      'course-base-1',
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      DESTINATION_COHORT_ID,
      'JAVASCRIPT',
      undefined,
      {
        technologies: ['javascript'],
        compositionVersion: 1,
        executionFunction: 'FRONTEND',
        persistenceKind: null,
      },
    ]);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[0]).toEqual([
      '/challenges',
      'practical',
      'edit',
      mockCreatedChallenge.id,
    ]);
    // The authoring screen and the setup hand-off learn the language from the query string.
    expect(navigate.mock.calls.at(-1)?.[1]?.queryParams).toEqual({
      courseCohortId: DESTINATION_COHORT_ID,
      language: 'JAVASCRIPT',
    });
  });

  it('sends the difficulty picked next to the technologies together with the resolved composition', () => {
    catalogWith('JAVASCRIPT');
    fakeSelection().resolveAs(
      resolvedSelection(['javascript'], { language: 'JAVASCRIPT', executionFunction: 'BACKEND' }),
    );
    settle();
    fillRequired();
    component.difficulty.set('ADVANCED');
    fixture.detectChanges();

    component.onSubmit();

    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastPayload).toMatchObject({ type: 'PRACTICAL', difficulty: 'ADVANCED' });
    expect(ensureFromMotor).toHaveBeenCalledTimes(1);
  });

  it('asks the resolver again for the modality the author picks', () => {
    component.practicalType.set(PracticalChallengeType.BugFixing);
    settle();
    expect(fakeSelection().challengeType()).toBe('BUG_FIXING');
  });

  it('never creates until the backend resolved exactly the selection on screen', () => {
    const store = fakeSelection();
    fillRequired();

    const unresolved: [string, () => void][] = [
      [
        'unanswered',
        (): void => {
          store.result.set(undefined);
          store.state.set('loading');
        },
      ],
      [
        'failed',
        (): void => {
          store.result.set(undefined);
          store.state.set('error');
        },
      ],
      [
        'asking',
        (): void =>
          store.resolveAs(
            resolvedSelection(['javascript'], {
              status: 'NEEDS_CLARIFICATION',
              language: null,
              compositionVersion: null,
              questions: [
                {
                  id: 'execution_function',
                  technologies: ['javascript'],
                  options: ['BACKEND', 'FRONTEND'],
                  reason: 'Either',
                },
              ],
            }),
          ),
      ],
      [
        'unsupported',
        (): void =>
          store.resolveAs(
            resolvedSelection(['csharp', 'java'], {
              status: 'UNSUPPORTED',
              language: null,
              compositionVersion: null,
              unsupportedReason: 'csharp_standalone_only',
            }),
          ),
      ],
    ];
    for (const [, arrange] of unresolved) {
      arrange();
      settle();
      component.onSubmit();
      expect(component.practicalConfigurationValid()).toBe(false);
      expect(component.errorMessage()).toContain('Elegí las tecnologías');
    }
    expect(ensureFromMotor).not.toHaveBeenCalled();
    expect(serviceStub.lastPayload).toBeUndefined();
  });

  it('never assumes Java while the catalog is unavailable and says why nothing was created', () => {
    fillRequired();
    expect(component.practicalConfigurationValid()).toBe(true);

    const catalog = fakeLanguageCatalog();
    catalog.languages.set([]);
    catalog.state.set('error');

    expect(component.languageOptions()).toEqual([]);
    expect(component.practicalConfigurationValid()).toBe(false);
    component.onSubmit();
    expect(ensureFromMotor).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('lenguajes disponibles');
  });

  it('sends the selected Java frontend to practical repository provisioning', () => {
    fakeSelection().resolveAs(resolvedSelection(['java', 'angular'], { frontendKind: 'ANGULAR' }));
    settle();
    expect(component.frontendKind()).toBe('angular');
    fillRequired();

    component.onSubmit();

    expect(ensureFromMotor.mock.calls[0]).toEqual([
      mockCreatedChallenge.id,
      'course-base-1',
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      DESTINATION_COHORT_ID,
      undefined,
      'angular',
      {
        technologies: ['java', 'angular'],
        compositionVersion: 1,
        executionFunction: null,
        persistenceKind: null,
      },
    ]);
  });

  it('sends Java with H2 as persistence in the existing provisioning contract', () => {
    fakeSelection().resolveAs(resolvedSelection(['java', 'h2'], { persistenceKind: 'H2' }));
    settle();
    fillRequired();

    component.onSubmit();

    expect(ensureFromMotor.mock.calls[0]).toEqual([
      mockCreatedChallenge.id,
      'course-base-1',
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      DESTINATION_COHORT_ID,
      undefined,
      undefined,
      {
        technologies: ['java', 'h2'],
        compositionVersion: 1,
        executionFunction: null,
        persistenceKind: 'H2',
      },
    ]);
  });

  it('keeps the chosen modality when SQL resolves and only proposes the query for the author to confirm', () => {
    catalogWith('SQL');
    fakeSelection().resolveAs(resolvedSelection(['sql-query'], { language: 'SQL' }));
    settle();
    // Nothing rewrote the modality: it stays as chosen, still renderable, and submitting is refused.
    expect(component.practicalType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    expect(component.pendingType()).toBe(PracticalChallengeType.SqlQuery);
    expect(component.practicalConfigurationValid()).toBe(false);
    component.confirmTypeReplacement();
    settle();
    expect(component.practicalType()).toBe(PracticalChallengeType.SqlQuery);
    expect(component.pendingType()).toBeNull();
    expect(component.practicalConfigurationValid()).toBe(true);
    fillRequired();
    component.onSubmit();
    expect(ensureFromMotor.mock.calls[0]).toEqual([
      mockCreatedChallenge.id,
      'course-base-1',
      'SQL_QUERY',
      DESTINATION_COHORT_ID,
      'SQL',
      undefined,
      {
        technologies: ['sql-query'],
        compositionVersion: 1,
        executionFunction: null,
        persistenceKind: null,
      },
    ]);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]).toEqual([
      ['/challenges', 'practical', 'setup', mockCreatedChallenge.id],
      {
        queryParams: { courseCohortId: DESTINATION_COHORT_ID, language: 'SQL' },
        state: { challenge: mockCreatedChallenge },
      },
    ]);

    // Leaving SQL never takes the query modality back by itself either.
    fakeSelection().resolveAs(resolvedSelection(['java']));
    settle();
    expect(component.practicalType()).toBe(PracticalChallengeType.SqlQuery);
  });

  it('keeps an inline modality when SQL resolves: SQL is the language of the file', () => {
    fakeLanguageCatalog().languages.set([
      JAVA_LANGUAGE,
      { ...JAVA_LANGUAGE, code: 'SQL', name: 'SQL' },
    ]);
    fakeLanguageCatalog().options.set([
      catalogOption(JAVA_LANGUAGE.code, JAVA_LANGUAGE.name),
      publishingOption('SQL', 'SQL', ['BUG_HUNTING', 'CODE_COMPLETION', 'SQL_QUERY']),
    ]);
    component.practicalType.set(PracticalChallengeType.BugHunting);
    settle();
    fakeSelection().resolveAs(resolvedSelection(['sql-query'], { language: 'SQL' }));
    settle();

    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(ALL_MODALITIES);
    expect(component.practicalType()).toBe(PracticalChallengeType.BugHunting);
    expect(component.pendingType()).toBeNull();
  });

  describe('course AI permission on challenge creation (F7)', () => {
    const COHORT_A = '550e8400-e29b-41d4-a716-446655440001';
    const COHORT_B = '550e8400-e29b-41d4-a716-446655440002';
    const COHORT_A_URL = `/api/course/course-cohorts/${COHORT_A}`;
    const COHORT_B_URL = `/api/course/course-cohorts/${COHORT_B}`;

    const cohortDetail = (id: string, aiEnabled?: boolean): CourseCohortDetail => ({
      id,
      courseBaseId: 'course-1',
      courseBaseName: 'Programming',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-11-30',
      aiEnabled,
    });

    const settleAi = async (): Promise<void> => {
      await Promise.resolve();
      TestBed.flushEffects();
      await TestBed.inject(ApplicationRef).whenStable();
      TestBed.flushEffects();
      fixture.detectChanges();
    };

    async function setupAiTest(
      queryParams: Record<string, string> = {},
      challengeId: string | null = null,
      extraProviders: Provider[] = [],
      catalogType: Challenge['type'] | null = 'PRACTICAL',
    ): Promise<{
      setQuery: (params: Record<string, string>) => void;
      httpMock: HttpTestingController;
    }> {
      TestBed.resetTestingModule();
      serviceStub = new ChallengesServiceStub();
      // The Engine catalog tells the type of an edited challenge; only a practical one is read from Practical.
      if (challengeId && catalogType) {
        serviceStub.catalog.value.set({
          ...mockCreatedChallenge,
          id: challengeId,
          type: catalogType,
        });
      }
      teaching = new TeachingOptionsStub();
      teaching.options.set({
        courses: [{ value: 'course-base-1', label: 'Programming' }],
        cohorts: [
          { value: DESTINATION_COHORT_ID, courseId: 'course-base-1', label: 'Programming 2026' },
          { value: COHORT_A, courseId: 'course-base-1', label: 'Programming Cohort A' },
          { value: COHORT_B, courseId: 'course-base-1', label: 'Programming Cohort B' },
        ],
      });
      ensureFromMotor = vi.fn<EnsureFromMotorStub>(
        (_challengeId, _courseId, _type, courseCohortId) =>
          of({ courseCohortId: courseCohortId ?? DESTINATION_COHORT_ID }),
      );
      navigate.mockClear();
      navigateByUrl.mockClear();
      const queryParamMap = new BehaviorSubject(convertToParamMap(queryParams));
      await TestBed.configureTestingModule({
        imports: [ChallengeCreatePageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideJavaCatalog(),
          provideFakeAuthoringParameters(),
          { provide: ChallengesService, useValue: serviceStub },
          { provide: TeachingOptionsService, useValue: teaching },
          { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
          {
            provide: Router,
            useValue: { navigate, navigateByUrl, events: new Subject(), url: '/' },
          },
          ...extraProviders,
          provideSpanishI18n({
            'challengeCreate.ui.validation.descriptionHtmlTooLong':
              'La descripción HTML no puede superar los 20.000 caracteres.',
          }),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                paramMap: convertToParamMap(challengeId ? { challengeId } : {}),
                queryParamMap: queryParamMap.value,
                data: {},
              },
              queryParamMap: queryParamMap.asObservable(),
            },
          },
        ],
      })
        .overrideComponent(ChallengeCreatePageComponent, {
          set: { providers: [provideFakeTechnologySelection()] },
        })
        .compileComponents();
      fixture = TestBed.createComponent(ChallengeCreatePageComponent);
      fixture.detectChanges();
      component = fixture.componentInstance;
      const httpMock = TestBed.inject(HttpTestingController);
      return {
        setQuery: (params: Record<string, string>): void => {
          queryParamMap.next(convertToParamMap(params));
        },
        httpMock,
      };
    }

    it('1) A: enables AI switch when ai_enabled is true, allowing llm_allowed=true on submit or false when turned off', async () => {
      const { httpMock } = await setupAiTest({ courseCohortId: COHORT_A });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.aiPermission()).toBe('allowed');
      expect(component.settings().llmAllowed).toBe(false);

      // Activating AI setting
      component.settings.update(s => ({ ...s, llmAllowed: true }));
      fixture.detectChanges();
      expect(submittedLlmAllowed()).toBe(true);

      // Turning it off
      component.settings.update(s => ({ ...s, llmAllowed: false }));
      fixture.detectChanges();
      expect(submittedLlmAllowed()).toBe(false);
    });

    it('2) B: disables switch and chips when ai_enabled is false, keeps Create enabled and preserves the challenge tutor setting', async () => {
      const { httpMock } = await setupAiTest({ courseCohortId: COHORT_B });
      httpMock.expectOne(COHORT_B_URL).flush(cohortDetail(COHORT_B, false));
      await settleAi();

      expect(component.aiPermission()).toBe('denied');
      expect(createButton()?.disabled).toBe(false);

      // The course forbids the AI at runtime, but it never rewrites the challenge's own setting:
      // a cohort that turns the AI back on must not need the challenge edited again.
      component.settings.update(s => ({ ...s, llmAllowed: true }));
      TestBed.flushEffects();
      fixture.detectChanges();

      expect(component.settings().llmAllowed).toBe(true);
      expect(submittedLlmAllowed()).toBe(true);
    });

    it('3) Error 500 sets unknown state, sends llm_allowed=false, and retry re-requests permission', async () => {
      const { httpMock } = await setupAiTest({ courseCohortId: COHORT_A });
      httpMock
        .expectOne(COHORT_A_URL)
        .flush('Server Error', { status: 500, statusText: 'Server Error' });
      await settleAi();

      expect(component.aiPermission()).toBe('unknown');
      expect(submittedLlmAllowed()).toBe(false);

      // Retry
      component.retryAiPermission();
      TestBed.flushEffects();
      const req = httpMock.expectOne(COHORT_A_URL);
      req.flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.aiPermission()).toBe('allowed');
    });

    it('4) Sin ai_enabled o con otro id sets permission to unknown', async () => {
      // 4a: without aiEnabled
      const testA = await setupAiTest({ courseCohortId: COHORT_A });
      testA.httpMock.expectOne(COHORT_A_URL).flush({ id: COHORT_A });
      await settleAi();
      expect(component.aiPermission()).toBe('unknown');
      expect(submittedLlmAllowed()).toBe(false);

      // 4b: with different id
      const testB = await setupAiTest({ courseCohortId: COHORT_A });
      testB.httpMock.expectOne(COHORT_A_URL).flush(cohortDetail('completely-different-id', true));
      await settleAi();
      expect(component.aiPermission()).toBe('unknown');
      expect(submittedLlmAllowed()).toBe(false);
    });

    it('5) Sin courseCohortId does not query Courses and submits llm_allowed=false', async () => {
      const { httpMock } = await setupAiTest({});
      httpMock.expectNone(req => req.url.includes('/course/course-cohorts'));

      expect(component.aiCohortId()).toBeNull();
      expect(component.aiPermission()).toBe('none');
      // Several cohorts mean the form asks for the destination before it can create anything.
      component.manualDestination.set({
        courseId: 'course-base-1',
        cohortId: DESTINATION_COHORT_ID,
      });
      expect(submittedLlmAllowed()).toBe(false);
    });

    it('6) Cambio A -> B -> A por query param re-queries each time and keeps the challenge tutor setting', async () => {
      const { setQuery, httpMock } = await setupAiTest({ courseCohortId: COHORT_A });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.aiPermission()).toBe('allowed');
      component.settings.update(s => ({ ...s, llmAllowed: true }));
      expect(component.settings().llmAllowed).toBe(true);

      // Change to B: the cohort forbids the AI, but the challenge keeps its own setting.
      setQuery({ courseCohortId: COHORT_B });
      TestBed.flushEffects();
      fixture.detectChanges();

      expect(component.settings().llmAllowed).toBe(true);

      httpMock.expectOne(COHORT_B_URL).flush(cohortDetail(COHORT_B, false));
      await settleAi();

      expect(component.aiPermission()).toBe('denied');
      expect(component.settings().llmAllowed).toBe(true);

      // Change back to A
      setQuery({ courseCohortId: COHORT_A });
      TestBed.flushEffects();
      fixture.detectChanges();

      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.aiPermission()).toBe('allowed');
      expect(component.settings().llmAllowed).toBe(true);
    });

    it('7) Payload y query params never contain aiEnabled or ai_enabled', async () => {
      const { httpMock } = await setupAiTest({
        origin: 'course',
        courseCohortId: COHORT_A,
        returnUrl: '/courses/c1',
      });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      component.settings.update(s => ({ ...s, llmAllowed: true }));
      fillRequired();
      component.onSubmit();

      expect(serviceStub.callCount).toBe(1);
      const payload = serviceStub.lastPayload as unknown as Record<string, unknown>;
      expect('aiEnabled' in payload).toBe(false);
      expect('ai_enabled' in payload).toBe(false);
      expect('aiEnabled' in (payload['settings'] as Record<string, unknown>)).toBe(false);
      expect('ai_enabled' in (payload['settings'] as Record<string, unknown>)).toBe(false);

      for (const call of ensureFromMotor.mock.calls) {
        for (const arg of call) {
          expect(arg).not.toBe(true);
          expect(arg).not.toBe('aiEnabled');
          expect(arg).not.toBe('ai_enabled');
        }
      }

      const lastExtras = navigate.mock.calls.at(-1)?.[1] as
        { queryParams?: Record<string, unknown> } | undefined;
      if (lastExtras?.queryParams) {
        expect('aiEnabled' in lastExtras.queryParams).toBe(false);
        expect('ai_enabled' in lastExtras.queryParams).toBe(false);
      }
    });

    it('8) Edición: does not query Courses, preserves loaded llmAllowed and locks AI block', async () => {
      const editChallenge: Challenge = {
        ...mockCreatedChallenge,
        id: 'challenge-edit-1',
        settings: { ...CHALLENGE_SETTINGS_DEFAULTS, llmAllowed: true },
      };
      const { httpMock } = await setupAiTest({}, 'challenge-edit-1');
      httpMock.expectNone(req => req.url.includes('/course/course-cohorts'));

      vi.spyOn(component, 'navigationChallenge').mockReturnValue(editChallenge);
      serviceStub.catalog.value.set(editChallenge);
      serviceStub.versions.value.set([
        {
          ...editChallenge,
          versionNumber: 1,
          changedFields: [],
          createdBy: editChallenge.authorId,
        },
      ]);
      TestBed.flushEffects();
      fixture.detectChanges();

      expect(component.isEditing()).toBe(true);
      expect(component.aiCohortId()).toBeNull();
      expect(component.aiPermission()).toBe('none');
      expect(component.settings().llmAllowed).toBe(true);
      component.onSubmit();
      expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
      const updatePayload = serviceStub.updateChallenge.mock.calls[0][1];
      expect(updatePayload?.settings?.llmAllowed).toBe(true);
    });

    it('8b) Edición: reads the course of the challenge so AI can still be turned on', async () => {
      const { httpMock } = await setupAiTest({}, 'challenge-edit-2');
      httpMock
        .expectOne(request =>
          request.url.endsWith('/practical-challenge/challenges/challenge-edit-2'),
        )
        .flush({ course_cohort_id: COHORT_A });
      // Stability would wait for the course request this very read triggers: only run the effects.
      await Promise.resolve();
      TestBed.flushEffects();
      fixture.detectChanges();
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.isEditing()).toBe(true);
      expect(component.aiCohortId()).toBe(COHORT_A);
      expect(component.aiPermission()).toBe('allowed');
    });

    it('8c) Edición teórica: never asks Practical for the challenge or its grading plan', async () => {
      const id = 'challenge-theoretical-1';
      const theoretical: Challenge = { ...mockCreatedChallenge, id, type: 'THEORETICAL' };
      const { httpMock } = await setupAiTest(
        {},
        id,
        [{ provide: GRADING_PLAN_ENABLED, useValue: true }],
        null,
      );
      serviceStub.opening.value.set({ opensAt: null });
      vi.spyOn(component, 'navigationChallenge').mockReturnValue(theoretical);
      serviceStub.catalog.value.set(theoretical);
      serviceStub.versions.value.set([
        { ...theoretical, versionNumber: 1, changedFields: [], createdBy: theoretical.authorId },
      ]);
      TestBed.flushEffects();
      fixture.detectChanges();
      await Promise.resolve();

      expect(component.isEditing()).toBe(true);
      expect(component.aiCohortId()).toBeNull();
      httpMock.expectNone(request => request.url.includes('/practical-challenge/challenges/'));
    });

    describe('editing a challenge from a roadmap node', () => {
      const RETURN_URL = '/courses/12/general';
      const nodeParams = {
        origin: 'course',
        courseCohortId: COHORT_A,
        nodeUnitId: 'unit-1',
        returnUrl: RETURN_URL,
      };

      const openEdit = async (
        id: string,
        queryParams: Record<string, string>,
      ): Promise<HttpTestingController> => {
        const editChallenge: Challenge = { ...mockCreatedChallenge, id };
        const { httpMock } = await setupAiTest(queryParams, id);
        // The edit always reads the practical challenge (its kind, and its course when the URL has none).
        httpMock
          .expectOne(request => request.url.endsWith(`/practical-challenge/challenges/${id}`))
          .flush({});
        if (queryParams['courseCohortId']) {
          httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
        }
        serviceStub.opening.value.set({ opensAt: null });
        vi.spyOn(component, 'navigationChallenge').mockReturnValue(editChallenge);
        serviceStub.catalog.value.set(editChallenge);
        serviceStub.versions.value.set([
          {
            ...editChallenge,
            versionNumber: 1,
            changedFields: [],
            createdBy: editChallenge.authorId,
          },
        ]);
        TestBed.flushEffects();
        fixture.detectChanges();
        return httpMock;
      };

      it('offers to save and continue to the content, or to save and go back to the node', async () => {
        await openEdit('challenge-node-1', nodeParams);

        expect(component.canContinueToContent()).toBe(true);
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('[data-testid="save-and-return"]')).not.toBeNull();
        expect(root.querySelector('[data-testid="submit-challenge"]')?.textContent).toContain(
          'continuar al contenido',
        );
      });

      it('goes back to the node, handing the challenge back, when saved with "volver"', async () => {
        await openEdit('challenge-node-2', nodeParams);

        component.submitEdit(false);
        await fixture.whenStable();

        expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
        expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL, {
          state: {
            createdChallengeForNode: { nodeUnitId: 'unit-1', challengeId: 'challenge-node-2' },
          },
        });
      });

      it('goes to the course when saved with a course but without a return URL', async () => {
        await openEdit('challenge-node-4', { origin: 'course', courseCohortId: COHORT_A });

        component.submitEdit(false);
        await fixture.whenStable();

        expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
        expect(navigateByUrl).toHaveBeenCalledWith(`/courses/${COHORT_A}/general`);
        expect(navigate).not.toHaveBeenCalled();
      });

      it('stays on the challenge when saved with no context', async () => {
        await openEdit('challenge-node-6', {});

        component.submitEdit(false);
        await fixture.whenStable();

        expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-node-6']);
        expect(navigateByUrl).not.toHaveBeenCalled();
      });

      it('goes to the return URL when saved with one', async () => {
        await openEdit('challenge-node-5', { origin: 'course', returnUrl: RETURN_URL });

        component.submitEdit(false);
        await fixture.whenStable();

        expect(navigateByUrl).toHaveBeenCalledWith(RETURN_URL, expect.anything());
        expect(navigate).not.toHaveBeenCalled();
      });

      it('continues to the content editor with the same course context when saved with "continuar"', async () => {
        await openEdit('challenge-node-3', { ...nodeParams, usesAi: 'true' });

        component.submitEdit(true);
        await fixture.whenStable();

        const call = navigate.mock.calls.at(-1);
        expect(call?.[0]).toEqual(['/challenges', 'practical', 'edit', 'challenge-node-3']);
        expect(call?.[1]?.queryParams).toMatchObject({
          origin: 'course',
          courseCohortId: COHORT_A,
          nodeUnitId: 'unit-1',
          returnUrl: RETURN_URL,
          usesAi: true,
          aiEvaluator: 'INTERNAL',
        });
      });

      it('stays on the challenge after the plain save when the edit did not come from a node', async () => {
        await openEdit('challenge-plain-1', {});

        expect(component.canContinueToContent()).toBe(false);
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('[data-testid="save-and-return"]')).toBeNull();

        component.onSubmit();
        await fixture.whenStable();

        expect(navigate).toHaveBeenLastCalledWith(['/challenges', 'challenge-plain-1']);
        expect(navigateByUrl).not.toHaveBeenCalled();
      });
    });

    describe('turning AI on while editing', () => {
      const openWithTutor = async (id: string, llmAllowed: boolean): Promise<void> => {
        const edit: Challenge = {
          ...mockCreatedChallenge,
          id,
          settings: { ...CHALLENGE_SETTINGS_DEFAULTS, llmAllowed },
        };
        const { httpMock } = await setupAiTest(
          { origin: 'course', courseCohortId: COHORT_A, usesAi: 'true' },
          id,
        );
        httpMock
          .expectOne(request => request.url.endsWith(`/practical-challenge/challenges/${id}`))
          .flush({});
        httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
        serviceStub.opening.value.set({ opensAt: null });
        vi.spyOn(component, 'navigationChallenge').mockReturnValue(edit);
        serviceStub.catalog.value.set(edit);
        serviceStub.versions.value.set([
          { ...edit, versionNumber: 1, changedFields: [], createdBy: edit.authorId },
        ]);
        TestBed.flushEffects();
        fixture.detectChanges();
        await settleAi();
      };

      it('lets a challenge saved without AI turn on the Tutor and the Evaluator', async () => {
        await openWithTutor('challenge-ai-off', false);

        expect(component.aiPermission()).toBe('allowed');
        const chips = Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
            'generic-filter-chips.ai-uses button',
          ),
        );
        expect(chips.length).toBe(2);
        expect(chips.every(chip => !chip.disabled)).toBe(true);

        chips[0].click();
        chips[1].click();
        fixture.detectChanges();
        expect(component.settings().llmAllowed).toBe(true);
        expect(component.aiEvaluator()).toBe(true);

        component.onSubmit();
        expect(serviceStub.updateChallenge.mock.calls[0][1]?.settings?.llmAllowed).toBe(true);
      });

      it.each(['pending', 'error'] as const)(
        'does not send an evaluator choice when the saved plan is %s',
        async state => {
          const id = `challenge-plan-${state}`;
          const edit: Challenge = { ...mockCreatedChallenge, id };
          const { httpMock } = await setupAiTest(
            { origin: 'course', courseCohortId: COHORT_A, nodeUnitId: 'unit-1', usesAi: 'true' },
            id,
            [{ provide: GRADING_PLAN_ENABLED, useValue: true }],
          );
          httpMock
            .expectOne(request => request.url.endsWith(`/practical-challenge/challenges/${id}`))
            .flush({});
          httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
          const plan = httpMock.expectOne(request =>
            request.url.endsWith(`/practical-challenge/challenges/${id}/grading-plan`),
          );
          serviceStub.opening.value.set({ opensAt: null });
          vi.spyOn(component, 'navigationChallenge').mockReturnValue(edit);
          serviceStub.catalog.value.set(edit);
          serviceStub.versions.value.set([
            { ...edit, versionNumber: 1, changedFields: [], createdBy: edit.authorId },
          ]);
          if (state === 'error') {
            plan.flush({}, { status: 503, statusText: 'Unavailable' });
            await settleAi();
          }
          TestBed.flushEffects();
          fixture.detectChanges();

          expect(component.evaluatorAvailable()).toBe(false);
          expect(component.evaluatorReason()).toBe(
            `challengeCreate.rules.aiEvaluatorReason.${state === 'error' ? 'planUnavailable' : 'planLoading'}`,
          );
          component.submitEdit(true);

          expect(serviceStub.updateChallenge).toHaveBeenCalledTimes(1);
          const call = navigate.mock.calls.at(-1);
          expect(call?.[0]).toEqual(['/challenges', 'practical', 'edit', id]);
          expect(call?.[1]?.queryParams).not.toHaveProperty('aiEvaluator');

          if (state === 'pending') {
            plan.flush({
              candidate: { document: { items: [{ source: 'NON_DETERMINISTIC' }] } },
              active: null,
              pending_prompt_item_ids: [],
            });
            await settleAi();
            expect(component.aiEvaluator()).toBe(true);
            expect(component.evaluatorAvailable()).toBe(true);
          }
        },
      );

      it('starts the Evaluator on when the saved plan already has AI criteria', async () => {
        const id = 'challenge-with-plan';
        const edit: Challenge = {
          ...mockCreatedChallenge,
          id,
          settings: { ...CHALLENGE_SETTINGS_DEFAULTS, llmAllowed: false },
        };
        const { httpMock } = await setupAiTest(
          { origin: 'course', courseCohortId: COHORT_A, usesAi: 'true' },
          id,
          [{ provide: GRADING_PLAN_ENABLED, useValue: true }],
        );
        httpMock
          .expectOne(request => request.url.endsWith(`/practical-challenge/challenges/${id}`))
          .flush({});
        httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
        httpMock
          .expectOne(request =>
            request.url.endsWith(`/practical-challenge/challenges/${id}/grading-plan`),
          )
          .flush({
            candidate: {
              document: { items: [{ item_id: 'design', source: 'NON_DETERMINISTIC' }] },
            },
            active: null,
            pending_prompt_item_ids: [],
          });
        vi.spyOn(component, 'navigationChallenge').mockReturnValue(edit);
        serviceStub.catalog.value.set(edit);
        serviceStub.versions.value.set([
          { ...edit, versionNumber: 1, changedFields: [], createdBy: edit.authorId },
        ]);
        TestBed.flushEffects();
        fixture.detectChanges();
        await settleAi();

        expect(component.aiEvaluator()).toBe(true);
      });

      it('keeps the AI editable once the challenge uses it, and sends the Motor every state', async () => {
        await openWithTutor('challenge-ai-on', true);

        expect(component.aiPermission()).toBe('allowed');
        const chips = Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
            'generic-filter-chips.ai-uses button',
          ),
        );
        expect(chips.every(chip => !chip.disabled)).toBe(true);
        expect(chips[0].getAttribute('aria-pressed')).toBe('true');

        // Turning the Tutor off reaches the Motor with the next save.
        chips[0].click();
        fixture.detectChanges();
        component.onSubmit();
        expect(serviceStub.updateChallenge.mock.calls.at(-1)?.[1]?.settings?.llmAllowed).toBe(
          false,
        );
      });
    });

    it('9) Import does not change llmAllowed', () => {
      expect(component.settings().llmAllowed).toBe(false);
      component.applyImportedValues({
        title: 'Imported Test',
        description: 'Desc',
        type: 'PRACTICAL',
        difficulty: 'BASIC',
        retries: 1,
        approvalThreshold: 60,
        practicalType: null,
        language: null,
        frontendKind: null,
        timeLimitMinutes: null,
        onTimeLimit: null,
        gradingMode: 'AUTOMATIC',
        itemsAllowed: false,
        scoreRounding: 'HALF_UP',
        coins: 50,
        xp: null,
        xpSemantics: 'FLAT',
        tutorEnabled: true,
        evaluatorEnabled: true,
      });
      expect(component.settings().llmAllowed).toBe(false);
    });

    it('11) Node without AI: hides the AI options, clears the evaluator and keeps the challenge tutor setting', async () => {
      const { httpMock } = await setupAiTest({
        origin: 'course',
        courseCohortId: COHORT_A,
        usesAi: 'false',
      });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();
      component.settings.update(current => ({ ...current, llmAllowed: true }));
      component.aiEvaluator.set(true);
      await settleAi();

      expect(component.aiHidden()).toBe(true);
      // The node decides its AI at runtime: hiding the block never rewrites the challenge default,
      // only the evaluator, which belongs to the authoring plan.
      expect(component.settings().llmAllowed).toBe(true);
      expect(component.aiEvaluator()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('generic-filter-chips.ai-uses'),
      ).toBeNull();
    });

    it('12) Node with AI in a course with AI: offers the options', async () => {
      const { httpMock } = await setupAiTest({
        origin: 'course',
        courseCohortId: COHORT_A,
        usesAi: 'true',
      });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.aiHidden()).toBe(false);
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('generic-filter-chips.ai-uses'),
      ).not.toBeNull();
    });

    it('13) Course without AI: offers no AI options even when the node asked for them', async () => {
      const { httpMock } = await setupAiTest({
        origin: 'course',
        courseCohortId: COHORT_A,
        usesAi: 'true',
      });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, false));
      await settleAi();

      expect(component.aiPermission()).toBe('denied');
      expect(component.aiHidden()).toBe(true);
    });

    it('14) Theoretical challenge: hides the AI block even when the node and the course allow it', async () => {
      const { httpMock } = await setupAiTest({
        origin: 'course',
        courseCohortId: COHORT_A,
        usesAi: 'true',
      });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();
      const aiBlock = (): HTMLElement | null =>
        (fixture.nativeElement as HTMLElement).querySelector('generic-filter-chips.ai-uses');

      component.type.set('THEORETICAL');
      await settleAi();
      expect(component.aiHidden()).toBe(true);
      expect(aiBlock()).toBeNull();

      component.type.set('PRACTICAL');
      await settleAi();
      expect(component.aiHidden()).toBe(false);
      expect(aiBlock()).not.toBeNull();
    });

    it('10) Evaluator intention: adds aiEvaluator=LLM to navigation only when aiEvaluator is true and aiPermission is allowed', async () => {
      const { httpMock } = await setupAiTest({
        origin: 'course',
        courseCohortId: COHORT_A,
      });
      httpMock.expectOne(COHORT_A_URL).flush(cohortDetail(COHORT_A, true));
      await settleAi();

      expect(component.aiPermission()).toBe('allowed');
      expect(component.evaluatorAvailable()).toBe(true);
      expect(component.evaluatorReason()).toBe('');

      // Set evaluator intention
      component.aiEvaluator.set(true);
      fillRequired();

      // Submit and continue to practical authoring
      component.onSubmit();
      await fixture.whenStable();

      const lastNav = navigate.mock.calls.at(-1);
      expect(lastNav?.[0]).toEqual(['/challenges', 'practical', 'edit', mockCreatedChallenge.id]);
      const lastParams = lastNav?.[1]?.queryParams as Record<string, unknown> | undefined;
      expect(lastParams?.['aiEvaluator']).toBe('LLM');

      // With the Evaluator unchecked the choice still travels, so the editor offers no AI criteria
      navigate.mockClear();
      component.aiEvaluator.set(false);
      component.createdChallenge.set(mockCreatedChallenge);
      component.onSubmit();
      await fixture.whenStable();

      const secondNav = navigate.mock.calls.at(-1);
      expect(secondNav?.[0]).toEqual(['/challenges', 'practical', 'edit', mockCreatedChallenge.id]);
      const secondParams = secondNav?.[1]?.queryParams as Record<string, unknown> | undefined;
      expect(secondParams?.['aiEvaluator']).toBe('INTERNAL');
    });
  });
});
