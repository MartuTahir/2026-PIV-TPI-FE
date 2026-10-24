import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { expect, it, vi } from 'vitest';

import { RequestOptions } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../../core/models/problem-details.model';

import { LanguageCatalogService } from '../../practical-challenges/data-access/language-catalog.service';
import {
  JAVA_LANGUAGE,
  LanguageDescriptor,
} from '../../practical-challenges/data-access/language-registry';
import { provideFakeLanguageCatalog } from '../../practical-challenges/data-access/language-catalog-testing';
import { ChallengesService } from '../../data-access/challenges.service';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import {
  Challenge,
  ChallengeVersion,
  CreateChallengeRequest,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { ChallengeCreatePageComponent } from './challenge-create-page.component';
import {
  FAKE_AUTHORING_PARAMETERS,
  FakeAuthoringParametersService,
  provideFakeAuthoringParameters,
} from '../../data-access/authoring-parameters.testing';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';
import { TeachingOptionsService } from '../../data-access/teaching-options.service';
import { TeachingOptions } from '../../data-access/teaching-options.models';
import { ChallengeAuthoringService } from '../../practical-challenges/data-access/challenge-authoring.service';
import { ChallengeType as PracticalChallengeType } from '../../practical-challenges/data-access/practical-challenges.models';

const DESTINATION_COHORT_ID = '550e8400-e29b-41d4-a716-446655440000';

type EnsureFromMotorStub = (
  challengeId: string,
  courseId: string,
  type: PracticalChallengeType,
  courseCohortId?: string,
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

/** A deadline date far enough ahead to stay valid. */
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
  readonly updateChallenge = vi.fn<
    (id: string, payload: UpdateChallengeRequest, options?: RequestOptions) => Observable<Challenge>
  >(() => of(this.result));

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
  ): Observable<Challenge> {
    this.callCount += 1;
    this.lastPayload = payload;
    this.lastOptions = options;
    return this.failure ? throwError(() => this.failure) : of(this.result);
  }
}

interface ResourceStub<T> {
  value: WritableSignal<T | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  reload: () => void;
}

function resourceStub<T>(value: T | undefined): ResourceStub<T> {
  return {
    value: signal(value),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn(),
  };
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
        provideFakeLanguageCatalog(),
        provideFakeAuthoringParameters(),
        { provide: ChallengesService, useValue: serviceStub },
        { provide: TeachingOptionsService, useValue: teaching },
        { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
        { provide: Router, useValue: { navigate, navigateByUrl } },
        provideSpanishI18n({
          'challengeCreate.ui.validation.descriptionHtmlTooLong':
            'La descripción HTML no puede superar los 20.000 caracteres.',
        }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeCreatePageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('applies imported fields together and ignores phase-three AI flags', () => {
    const hiddenSettings = {
      ...component.settings(),
      latePolicy: 'REJECT' as const,
      allowedItemEffects: ['SHIELD'],
    };
    component.settings.set(hiddenSettings);
    component.applyImportedValues({
      title: 'Imported',
      description: 'Description',
      type: 'THEORETICAL',
      difficulty: 'ADVANCED',
      retries: 3,
      approvalThreshold: 70,
      opensDate: null,
      opensTime: null,
      dueDate: null,
      dueTime: null,
      practicalType: null,
      language: null,
      timeLimitMinutes: null,
      onTimeLimit: null,
      gradingMode: 'MIXED',
      itemsAllowed: false,
      scoreRounding: 'DOWN',
      coins: 200,
      xpMultiplier: 1.5,
      tutorEnabled: true,
      evaluatorEnabled: true,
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
    expect(component.settings().xpMultiplier).toBe(1.5);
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

    it('presents the view route as read-only without changing edit permissions', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge(null);
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(component.pageTitleKey()).toBe('challengeForm.viewTitle');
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
      const emptyDates = [
        ...root.querySelectorAll<HTMLInputElement>('.dcombo input[role="combobox"]'),
      ];
      const emptyTimes = [
        ...root.querySelectorAll<HTMLInputElement>('.tcombo input[role="combobox"]'),
      ];
      expect(emptyDates.length).toBe(2);
      expect(emptyTimes.length).toBe(2);
      expect(emptyDates.every(input => input.disabled)).toBe(true);
      expect(emptyTimes.every(input => input.disabled)).toBe(true);

      expect(root.querySelector('app-challenge-definition-card .ch-tip')).not.toBeNull();
      expect(root.querySelector('app-challenge-rules-card .ch-tip')).not.toBeNull();
      expect(serviceStub.updateChallenge).not.toHaveBeenCalled();
    });

    it('saves other changes while preserving an expired deadline', () => {
      serviceStub.opening.value.set({ opensAt: null });
      loadChallenge('2020-01-01T12:00:45');
      fixture.detectChanges();
      component.title.set('Updated title');

      expect(component.isFormInitialized()).toBe(true);
      expect(component.deadlineDate()).toBe('2020-01-01');
      expect(component.deadlineTime()).toBe('12:00');
      expect(component.deadlineError()).toBe('');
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
      loadChallenge(null);
      fixture.detectChanges();
      component.title.set('Introducción a Algoritmos');
      component.description.set('Resolver ejercicios básicos');
      component.difficulty.set('MEDIUM');
      component.retries.set('2');
      component.approvalThreshold.set('70');
      component.deadlineDate.set(FUTURE_DATE);
      component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 50 });

      component.onSubmit();

      expect(serviceStub.updateChallenge.mock.calls[0]?.[1]).toEqual({
        title: 'Introducción a Algoritmos',
        description: 'Resolver ejercicios básicos',
        difficulty: 'MEDIUM',
        retries: 2,
        approvalThreshold: 70,
        dueDate: '2099-12-31T23:59',
        opensAt: null,
        settings: { ...CHALLENGE_SETTINGS_DEFAULTS, coins: 50 },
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

  /** Fills the two fields that start empty: the title and the deadline date. */
  function fillRequired(title = 'Algoritmos'): void {
    component.title.set(title);
    component.deadlineDate.set(FUTURE_DATE);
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
    expect(root.querySelectorAll('app-challenge-definition-card .ch-tip').length).toBeGreaterThan(
      0,
    );
    expect(root.querySelectorAll('app-challenge-rules-card .ch-tip').length).toBeGreaterThan(0);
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
    );
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'edit', 'challenge-123'], {
      queryParams: { courseCohortId: DESTINATION_COHORT_ID },
    });
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseId');
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseCohortId');
  });

  it('offers the bug-fixing type, explains it and prepares the challenge with it', () => {
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual([
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
      PracticalChallengeType.BugFixing,
      PracticalChallengeType.Refactoring,
      PracticalChallengeType.ArchitectureAndMicroservicesModeling,
      PracticalChallengeType.BugHunting,
      PracticalChallengeType.CodeCompletion,
    ]);
    expect(component.practicalTypeHint()).toBe('');

    fillRequired();
    component.practicalType.set(PracticalChallengeType.BugFixing);
    fixture.detectChanges();
    expect(component.practicalTypeHint()).toContain('El código inicial tiene que traer el bug');
    component.onSubmit();

    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-1',
      PracticalChallengeType.BugFixing,
      DESTINATION_COHORT_ID,
    );
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'edit', 'challenge-123'], {
      queryParams: { courseCohortId: DESTINATION_COHORT_ID },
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
    );
    // The inline answer key editor lives on the setup page, not in the template editor.
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'setup', 'challenge-123'], {
      queryParams: { courseCohortId: DESTINATION_COHORT_ID },
    });
  });

  it('falls back to algorithms when a language without bug fixing or the inline types is chosen', () => {
    component.practicalType.set(PracticalChallengeType.CodeCompletion);
    component.programmingLanguage.set('JAVASCRIPT');
    fixture.detectChanges();

    expect(component.practicalTypeOptions().map(option => option.value)).toEqual([
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
    ]);
    expect(component.practicalType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
  });

  it('only reveals practical settings for new practical challenges', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(
      root.querySelectorAll('app-challenge-definition-card .practical-only select').length,
    ).toBe(2);
    component.type.set('THEORETICAL');
    fixture.detectChanges();
    expect(
      root.querySelectorAll('app-challenge-definition-card .practical-only select').length,
    ).toBe(0);
    component.type.set('PRACTICAL');
    fixture.detectChanges();
    expect(
      root.querySelectorAll('app-challenge-definition-card .practical-only select').length,
    ).toBe(2);
    fixture.componentRef.setInput('challengeId', mockCreatedChallenge.id);
    fixture.detectChanges();
    expect(
      root.querySelectorAll('app-challenge-definition-card .practical-only select').length,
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

  it('automatically uses the first returned cohort when creation has no origin', () => {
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
    component.onSubmit();
    expect(serviceStub.callCount).toBe(1);
    expect(ensureFromMotor).toHaveBeenCalledWith(
      'challenge-123',
      'course-base-2',
      PracticalChallengeType.AlgorithmsWithAutomaticTests,
      'cohort-2',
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
    component.deadlineDate.set('2030-01-01');
    component.deadlineTime.set('12:00');
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 250 });
    fixture.detectChanges();
    await fixture.whenStable();
    component.onSubmit();
    expect(serviceStub.lastPayload?.dueDate).toBe('2030-01-01T12:00');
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

  it('tells the form how many attempts there are, from the retries typed above', () => {
    expect(component.settingsContext()).toEqual({
      retries: 2,
      approvalThreshold: 60,
      baseXp: 250,
    });

    component.retries.set('0');
    component.approvalThreshold.set('');
    component.difficulty.set('ADVANCED');

    expect(component.settingsContext()).toEqual({
      retries: 0,
      approvalThreshold: null,
      baseXp: 500,
    });
  });

  it('starts a new challenge with a passing score of 60 and 50 coins, without counting it as a change', () => {
    expect(component.approvalThreshold()).toBe('60');
    expect(component.settings().coins).toBe(50);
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

  it('starts at publish time with a one-week deadline', () => {
    const today = component.today;
    expect(component.opensDate()).toBe('');
    expect(component.deadlineDate()).toBe(addDaysForTest(today, 7));
    expect(component.deadlineTime()).toBe('23:59');
    expect(component.hasUnsavedChanges()).toBe(false);

    const dates = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        '.dcombo input[role="combobox"]',
      ),
    ];
    expect(dates).toHaveLength(2);
    expect(dates.every(input => input.getAttribute('aria-label') === 'Fecha')).toBe(true);

    component.setDate(component.opensDate, '2000-01-01');
    component.setDate(component.deadlineDate, '2000-01-01');
    expect(component.opensDate()).toBe(today);
    expect(component.deadlineDate()).toBe(today);

    component.setDate(component.deadlineDate, FUTURE_DATE);
    expect(component.deadlineDate()).toBe(FUTURE_DATE);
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

    expect(component.retriesError()).toBe('El máximo de reintentos permitido es 3.');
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
    expect(component.retriesError()).toContain('máximo de reintentos permitido es 4');
  });

  it('renders help on the two new card headers', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('app-challenge-definition-card .ch-tip')).not.toBeNull();
    expect(root.querySelector('app-challenge-rules-card .ch-tip')).not.toBeNull();
  });

  it('opens theoretical authoring for a theoretical challenge', () => {
    serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
    fillRequired();
    component.type.set('THEORETICAL');
    teaching.error.set(new Error('Cohorts unavailable'));
    component.onSubmit();
    expect(ensureFromMotor).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith([
      '/challenges',
      'theoretical',
      'authoring',
      mockCreatedChallenge.id,
    ]);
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
      'Los reintentos deben ser un número entero mayor o igual a 0.',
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
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, xpMultiplier: 99 });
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
    component.deadlineDate.set(FUTURE_DATE);

    component.onSubmit();

    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastPayload).toEqual({
      title: 'Introducción a Algoritmos',
      description: 'Resolver ejercicios básicos',
      type: 'PRACTICAL',
      difficulty: 'MEDIUM',
      retries: 2,
      approvalThreshold: 70,
      // Without a chosen time the deadline closes at the end of that day.
      dueDate: '2099-12-31T23:59',
      // The opening defaults to publication.
      opensAt: null,
      // A new challenge gives 50 coins unless the professor changes it.
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS, coins: 50 },
    });
    expect(navigate).toHaveBeenCalledWith(
      ['/challenges', 'practical', 'edit', mockCreatedChallenge.id],
      { queryParams: { courseCohortId: DESTINATION_COHORT_ID } },
    );
  });

  describe('opening date', () => {
    it('is optional: cleared, nothing is sent and creating stays possible', () => {
      fillRequired();
      component.opensDate.set('');

      expect(component.opensAt()).toBe('');
      expect(component.opensAtError()).toBe('');
      component.onSubmit();
      expect(serviceStub.callCount).toBe(1);
      expect(serviceStub.lastPayload?.opensAt).toBeNull();
    });

    it('sends the opening date, starting at 00:00 when no time is chosen', () => {
      fillRequired();
      component.opensDate.set('2099-12-01');

      component.onSubmit();

      expect(serviceStub.lastPayload?.opensAt).toBe('2099-12-01T00:00');
    });

    it('keeps the chosen time', () => {
      fillRequired();
      component.opensDate.set('2099-12-01');
      component.opensTime.set('08:30');

      component.onSubmit();

      expect(serviceStub.lastPayload?.opensAt).toBe('2099-12-01T08:30');
    });

    it('refuses an opening on or after the deadline, without calling the engine', () => {
      fillRequired();
      component.opensDate.set(FUTURE_DATE);
      component.opensTime.set('23:59');

      expect(component.opensAtError()).not.toBe('');
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);
    });

    it('does not reject a past opening: the engine reads it as "opens when published"', () => {
      fillRequired();
      component.opensDate.set('2020-01-01');

      expect(component.opensAtError()).toBe('');
      component.onSubmit();
      expect(serviceStub.callCount).toBe(1);
    });

    it('counts as unsaved changes', () => {
      expect(component.hasUnsavedChanges()).toBe(false);

      component.opensDate.set('2099-12-01');

      expect(component.hasUnsavedChanges()).toBe(true);
    });
  });

  describe('optional deadline', () => {
    it('keeps Crear operable while required fields are missing, without a note below the form', () => {
      expect(createButton()?.disabled).toBe(false);
      expect(blockedNote()).toBeUndefined();
      expect(component.deadlineError()).toBe('');

      // The deadline no longer gates creation (G09-HU39): the title is enough.
      component.title.set('Algoritmos');
      fixture.detectChanges();
      expect(component.deadlineDate()).toBe(addDaysForTest(component.today, 7));
      expect(component.isFormValid()).toBe(true);
      expect(createButton()?.disabled).toBe(false);
    });

    it('clears the due date on the wire when the professor empties it', async () => {
      component.title.set('Algoritmos');
      component.deadlineDate.set('');
      component.onSubmit();
      await fixture.whenStable();

      expect(serviceStub.callCount).toBe(1);
      expect(serviceStub.lastPayload?.dueDate).toBeNull();
    });

    it('refuses a deadline that already passed as soon as it is entered', () => {
      fillRequired();
      component.deadlineDate.set('2020-01-01');
      component.deadlineTime.set('10:00');
      fixture.detectChanges();

      expect(component.deadlineError()).toBe('Elegí una fecha límite posterior al momento actual.');
      expect(createButton()?.disabled).toBe(false);
      component.onSubmit();
      expect(serviceStub.callCount).toBe(0);
    });
  });

  describe('engine refusals', () => {
    it('marks the refused due date, says it once without the global toast and focuses it', async () => {
      fillRequired();
      serviceStub.failure = refusal('due_date');
      component.onSubmit();
      await fixture.whenStable();

      expect(serviceStub.lastOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(component.errorMessage()).toBe('Revisa los campos marcados y vuelve a intentarlo.');
      expect(component.deadlineError()).toBe(
        'La fecha límite ya pasó. Selecciona una fecha y hora posteriores.',
      );
      const dateInput = (fixture.nativeElement as HTMLElement).querySelector(
        '.dcombo input[role="combobox"][aria-invalid="true"]',
      );
      expect(document.activeElement).toBe(dateInput);
      expect(component.titleError()).toBe('');

      // A different date is a new value: the refusal no longer applies to it.
      component.deadlineDate.set('2099-12-30');
      expect(component.deadlineError()).toBe('');
    });

    it('points at the advanced settings when the engine refused one of them', () => {
      fillRequired();
      serviceStub.failure = refusal('settings.max_score');
      component.onSubmit();

      expect(component.errorMessage()).toBe(
        'Revisa los valores de la configuración avanzada y vuelve a intentarlo.',
      );
      expect(component.titleError()).toBe('');
      expect(component.deadlineError()).toBe('');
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

    expect(navigate).toHaveBeenCalledWith(['/challenges']);
    expect(component.title()).toBe('');
  });

  it('keeps the retries input as a non-negative integer', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '-2';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onRetriesInput(event);

    expect(inputElement.value).toBe('2');
    expect(component.retries()).toBe('2');
  });

  it('clamps the approval threshold input to the score scale', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '150';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onApprovalThresholdInput(event);

    expect(inputElement.value).toBe('100');
    expect(component.approvalThreshold()).toBe('100');
  });

  it('strips non-digit characters from the approval threshold input', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '7a0';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onApprovalThresholdInput(event);

    expect(inputElement.value).toBe('70');
    expect(component.approvalThreshold()).toBe('70');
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
          provideFakeLanguageCatalog(),
          provideFakeAuthoringParameters(),
          { provide: ChallengesService, useValue: serviceStub },
          { provide: TeachingOptionsService, useValue: teaching },
          { provide: ChallengeAuthoringService, useValue: { ensureFromMotor } },
          { provide: Router, useValue: { navigate, navigateByUrl } },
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
      }).compileComponents();
      fixture = TestBed.createComponent(ChallengeCreatePageComponent);
      fixture.detectChanges();
      component = fixture.componentInstance;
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
        'app-challenge-definition-card .type-seg button[role="radio"]',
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
      expect(component.description()).toBe('<p>Practicar for</p>');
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
            'app-challenge-definition-card .type-seg button[role="radio"]',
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
        'app-challenge-definition-card .type-seg button[role="radio"]',
      );
      expect(typeButtons.length).toBeGreaterThan(0);
      expect([...typeButtons].every(button => button.disabled)).toBe(true);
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

    it('falls back to the catalog when the entry return URL is unsafe', async () => {
      await openWithContext({ origin: 'course', returnUrl: 'https://evil.example/steal' });
      component.title.set('Borrador');

      component.requestCancel();
      component.confirmLeave();
      await fixture.whenStable();

      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/challenges']);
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
          },
        },
      );
      const context = navigate.mock.calls.at(-1)?.[1]?.queryParams as Record<string, unknown>;
      expect(Object.keys(context)).not.toContain('type');
      expect(ensureFromMotor).toHaveBeenCalledWith(
        mockCreatedChallenge.id,
        'course-base-1',
        PracticalChallengeType.AlgorithmsWithAutomaticTests,
        COHORT_ID,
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
        },
      );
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
  it('uses enabled catalog languages and keeps Java as the creation default', () => {
    expect(component.programmingLanguage()).toBe('JAVA');
    const catalog = TestBed.inject(LanguageCatalogService);
    (
      catalog.languages as import('@angular/core').WritableSignal<readonly LanguageDescriptor[]>
    ).set([
      JAVA_LANGUAGE,
      {
        ...JAVA_LANGUAGE,
        code: 'JAVASCRIPT',
        name: 'JavaScript',
        extensions: ['js'],
        defaultFile: 'src/index.js',
        applicableDimensions: ['correctness'],
        availableStyleChecks: [],
        defaultStyleChecks: [],
      },
    ]);
    expect(component.languageOptions().map(option => option.value)).toEqual(['JAVA', 'JAVASCRIPT']);
    component.programmingLanguage.set('JAVASCRIPT');
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual([
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    ]);
    fillRequired();
    component.onSubmit();
    expect(ensureFromMotor.mock.calls[0]).toEqual([
      mockCreatedChallenge.id,
      'course-base-1',
      'ALGORITHMS_WITH_AUTOMATIC_TESTS',
      DESTINATION_COHORT_ID,
      'JAVASCRIPT',
    ]);
    // The authoring screen and the setup hand-off learn the language from the query string.
    expect(navigate.mock.calls.at(-1)?.[1]?.queryParams).toEqual({
      courseCohortId: DESTINATION_COHORT_ID,
      language: 'JAVASCRIPT',
    });
  });

  it('resets bug fixing when switching from Java to another language', () => {
    component.practicalType.set(PracticalChallengeType.BugFixing);
    fixture.detectChanges();
    component.programmingLanguage.set('PYTHON');
    fixture.detectChanges();

    expect(component.practicalType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
    component.programmingLanguage.set('JAVA');
    fixture.detectChanges();
    expect(component.practicalType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
  });

  it('creates an SQL query when SQL is the chosen language, and returns to algorithms after', () => {
    const catalog = TestBed.inject(LanguageCatalogService);
    (
      catalog.languages as import('@angular/core').WritableSignal<readonly LanguageDescriptor[]>
    ).set([
      JAVA_LANGUAGE,
      {
        ...JAVA_LANGUAGE,
        code: 'SQL',
        name: 'SQL',
        extensions: ['sql'],
        defaultFile: 'starter.sql',
        applicableDimensions: ['correctness'],
        availableStyleChecks: [],
        defaultStyleChecks: [],
      },
    ]);
    expect(component.languageOptions().map(option => option.value)).toEqual(['JAVA', 'SQL']);
    component.programmingLanguage.set('SQL');
    fixture.detectChanges();
    expect(component.practicalTypeOptions().map(option => option.value)).toEqual(['SQL_QUERY']);
    expect(component.practicalType()).toBe(PracticalChallengeType.SqlQuery);
    fillRequired();
    expect(component.practicalConfigurationValid()).toBe(true);
    component.onSubmit();
    expect(ensureFromMotor.mock.calls[0]).toEqual([
      mockCreatedChallenge.id,
      'course-base-1',
      'SQL_QUERY',
      DESTINATION_COHORT_ID,
      'SQL',
    ]);

    component.programmingLanguage.set('JAVA');
    fixture.detectChanges();
    expect(component.practicalType()).toBe(PracticalChallengeType.AlgorithmsWithAutomaticTests);
  });
});

function addDaysForTest(value: string, days: number): string {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
