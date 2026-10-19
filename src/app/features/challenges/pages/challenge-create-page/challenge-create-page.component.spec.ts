import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { RequestOptions } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ChallengesService } from '../../data-access/challenges.service';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import {
  Challenge,
  ChallengeVersion,
  CreateChallengeRequest,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { ChallengeSettingsFormComponent } from '../../ui/challenge-settings-form/challenge-settings-form.component';
import { ChallengeCreatePageComponent } from './challenge-create-page.component';
import {
  FAKE_AUTHORING_PARAMETERS,
  FakeAuthoringParametersService,
  provideFakeAuthoringParameters,
} from '../../data-access/authoring-parameters.testing';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';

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

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    navigate.mockClear();
    navigateByUrl.mockClear();
    vi.spyOn(window, 'scrollTo').mockImplementation((): void => {
      // No-op for tests: jsdom does not implement window.scrollTo
    });

    await TestBed.configureTestingModule({
      imports: [ChallengeCreatePageComponent],
      providers: [
        provideFakeAuthoringParameters(),
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: { navigate, navigateByUrl } },
        provideSpanishI18n(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeCreatePageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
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
      expect(root.querySelector('h1, [role="heading"][aria-level="1"]')?.textContent).toContain(
        'Detalle de desafío',
      );
      expect(root.textContent).toContain('Los datos de este desafío no se pueden modificar');
      expect(root.querySelector('.advanced-toggle-block, .standard-summary')).toBeNull();
      expect(root.querySelector('.advanced-settings')).not.toBeNull();
      expect(root.querySelector('generic-callout[tone="info"]')?.hasAttribute('role')).toBe(false);
      expect(root.textContent).not.toContain('Obligatoria: último día');
      expect(root.textContent).not.toContain('Opcional · por defecto');
      const deadlineInput = [...root.querySelectorAll('generic-input')].find(input =>
        input.textContent?.includes('Fecha límite'),
      );
      expect(deadlineInput?.querySelector('input')?.required).toBe(false);
      expect(component.fieldsDisabled()).toBe(true);
      expect(root.querySelector('.page-actions generic-button[variant="primary"]')).toBeNull();
      const settingsForm = fixture.debugElement.query(By.directive(ChallengeSettingsFormComponent))
        .componentInstance as ChallengeSettingsFormComponent;
      expect(settingsForm.isOpen('window')).toBe(false);
      expect(root.querySelector('.advanced-header button')?.hasAttribute('disabled')).toBe(false);
      const emptyDates = [...root.querySelectorAll<HTMLInputElement>('input[type="text"]')].filter(
        input => input.value === 'Sin fecha',
      );
      const emptyTimes = [...root.querySelectorAll<HTMLInputElement>('input[type="text"]')].filter(
        input => input.value === 'Sin hora',
      );
      expect(emptyDates.length).toBe(2);
      expect(emptyTimes.length).toBe(2);
      expect(emptyDates.every(input => input.disabled)).toBe(true);
      expect(emptyTimes.every(input => input.disabled)).toBe(true);

      component.toggleAllSections();
      fixture.detectChanges();
      expect(settingsForm.allOpen()).toBe(true);
      const helpNames = [...root.querySelectorAll('app-field-help button')].map(button =>
        button.getAttribute('aria-label'),
      );
      expect(helpNames.length).toBe(23);
      expect(helpNames.every(name => name?.startsWith('Ayuda sobre: '))).toBe(true);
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
        '.page-actions button',
      ),
    ].at(-1);
  }

  function blockedNote(): string | undefined {
    return (fixture.nativeElement as HTMLElement)
      .querySelector('.create-blocked')
      ?.textContent?.trim();
  }

  it('initializes on basic information with defaults and standard mode (no settings groups)', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(component.isAdvancedMode()).toBe(false);
    expect(root.querySelector('generic-modal, generic-drawer')).toBeNull();
    expect(root.querySelector('[role="tablist"], [role="tab"]')).toBeNull();
    expect(root.querySelector('app-challenge-settings-form')).toBeNull();
    expect(root.querySelector('[data-form-view="basic"]')).not.toBeNull();
    expect(component.type()).toBe('PRACTICAL');
    expect(component.difficulty()).toBe('MEDIUM');
    expect(component.retries()).toBe('2');
    expect(component.approvalThreshold()).toBe('70');
  });
  it('exposes a single visible level-one heading below the breadcrumb', () => {
    const root = fixture.nativeElement as HTMLElement;
    const headings = root.querySelectorAll('h1, [role="heading"][aria-level="1"]');
    expect(headings.length).toBe(1);
    expect(headings[0].textContent).toContain('Crear desafío');
    expect(headings[0].classList.contains('visually-hidden')).toBe(false);
    expect(root.querySelector('nav')).not.toBeNull();
    expect(root.querySelector('[role="tablist"]')).toBeNull();
  });

  it('places contextual help buttons beside the page, basic information, and advanced settings titles and never inside headings', () => {
    const root = fixture.nativeElement as HTMLElement;
    component.toggleAdvancedMode(true);
    fixture.detectChanges();

    const triggers = [
      ...root.querySelectorAll<HTMLButtonElement>('.title-row app-help-hint button'),
    ];
    expect(triggers.map(trigger => trigger.getAttribute('aria-label'))).toEqual([
      'Ayuda: Formulario de creación del desafío',
      'Ayuda: Información básica',
      'Ayuda: Configuración avanzada',
    ]);
    for (const trigger of triggers) {
      expect(trigger.closest('h1, h2, h3, h4, generic-title')).toBeNull();
    }
  });
  it('keeps destination selection out of Motor creation and navigates with metadata only', () => {
    fillRequired('Programming');
    fixture.detectChanges();
    component.onSubmit();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-teaching-destination-picker'),
    ).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/challenges', 'practical', 'setup', 'challenge-123']);
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseId');
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseCohortId');
  });

  it('shows the settings as vertical groups and keeps every value when advanced mode is on', async () => {
    const root = fixture.nativeElement as HTMLElement;
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root.querySelector('[role="tab"]')).toBeNull();
    expect(root.querySelectorAll('[data-settings-section]').length).toBe(6);
    expect(root.querySelectorAll('generic-disclosure').length).toBe(6);
    component.title.set('Algoritmos');
    component.description.set('A description');
    component.deadlineDate.set('2030-01-01');
    component.deadlineTime.set('12:00');
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 250 });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.title()).toBe('Algoritmos');
    expect(component.description()).toBe('A description');
    expect(component.settings().coins).toBe(250);
    component.onSubmit();
    expect(serviceStub.lastPayload?.dueDate).toBe('2030-01-01T12:00');
    expect(serviceStub.lastPayload?.settings?.coins).toBe(250);
  });

  it('keeps the basic fields above the advanced groups and labels both as sections', async () => {
    const root = fixture.nativeElement as HTMLElement;
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const basic = root.querySelector<HTMLElement>('[data-form-view="basic"]')!;
    const advanced = root.querySelector<HTMLElement>('#challenge-advanced-settings')!;
    expect(basic).not.toBeNull();
    expect(advanced).not.toBeNull();
    expect(basic.compareDocumentPosition(advanced) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(advanced.getAttribute('aria-label')).toBe('Configuración avanzada');
    expect(basic.getAttribute('aria-labelledby')).toBe('challenge-basic-title');
    expect(basic.textContent).toContain('Datos básicos');
  });

  it('starts with the first group open and expands or collapses all of them', async () => {
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(ChallengeSettingsFormComponent))
      .componentInstance as ChallengeSettingsFormComponent;

    expect(form.isOpen('window')).toBe(true);
    expect(form.isOpen('grading')).toBe(false);
    expect(component.allSectionsOpen()).toBe(false);

    component.toggleAllSections();
    expect(component.allSectionsOpen()).toBe(true);
    expect(form.isOpen('visibility')).toBe(true);

    component.toggleAllSections();
    expect(component.allSectionsOpen()).toBe(false);
    expect(form.isOpen('window')).toBe(false);
  });

  it('does nothing when asked to toggle the groups while advanced mode is off', () => {
    expect(() => component.toggleAllSections()).not.toThrow();
    expect(component.allSectionsOpen()).toBe(false);
  });
  it('brings the advanced groups into view when advanced mode is switched on', async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      component.toggleAdvancedMode(true);
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise(resolve => requestAnimationFrame(resolve));
      fixture.detectChanges();
      expect(scrollIntoView).toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
  it('focuses an invalid description even with the advanced groups open', async () => {
    component.title.set('Algoritmos');
    component.description.set('B'.repeat(501));
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();
    component.onSubmit();
    await fixture.whenStable();
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
      'textarea',
    );
    expect(document.activeElement).toBe(field);
    expect(serviceStub.callCount).toBe(0);
  });
  it('says everything in the advanced settings is optional and counts what was customized', async () => {
    const root = fixture.nativeElement as HTMLElement;
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const note = (): string => root.querySelector('.advanced-note')?.textContent ?? '';
    expect(note()).toContain('Todo es opcional');
    expect(note()).toContain('Todo en valores estándar');
    expect(component.customizedCount()).toBe(0);

    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 10, maxScore: 200 });
    fixture.detectChanges();

    expect(component.customizedCount()).toBe(2);
    expect(note()).toContain('Valores personalizados: 2');
    expect(note()).not.toContain('Todo en valores estándar');
  });

  it('asks before leaving advanced mode only when something was customized', async () => {
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();

    component.toggleAdvancedMode(false);
    expect(component.showResetModal()).toBe(false);
    expect(component.isAdvancedMode()).toBe(false);

    component.toggleAdvancedMode(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 10 });
    component.toggleAdvancedMode(false);

    expect(component.showResetModal()).toBe(true);
    expect(component.isAdvancedMode()).toBe(true);
  });

  it('tells the form how many attempts there are, from the retries typed above', () => {
    expect(component.settingsContext()).toEqual({
      retries: 2,
      approvalThreshold: 70,
    });

    component.retries.set('0');
    component.approvalThreshold.set('');

    expect(component.settingsContext()).toEqual({
      retries: 0,
      approvalThreshold: null,
    });
  });

  it('explains what retries 0 means next to the retries field', () => {
    const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).toContain('Sugerido: 2. Con 0 hay un solo intento.');

    component.retries.set('0');
    fixture.detectChanges();

    expect(text()).toContain('Un solo intento: no se configuran espera ni penalización.');
  });

  it('puts the retry-only options on standard when the retries are changed to 0', async () => {
    component.toggleAdvancedMode(true);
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
    component.toggleAdvancedMode(true);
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
    component.toggleAdvancedMode(true);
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

    expect(component.retriesError()).toBe(
      'El máximo de reintentos permitido es 3 (lo define el Backoffice, PAR-13).',
    );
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

  it('puts a help button next to the basic fields that explain themselves', () => {
    const buttons = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'app-field-help button',
      ),
    ];
    const names = buttons.map(button => button.getAttribute('aria-label'));

    expect(names).toContain('Ayuda sobre: Dificultad');
    expect(names).toContain('Ayuda sobre: Reintentos permitidos');
    expect(names).toContain('Ayuda sobre: Puntaje de aprobación');
    expect(names).not.toContain('Ayuda sobre: Desafío obligatorio');
  });

  it('opens theoretical authoring for a theoretical challenge', () => {
    serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
    fillRequired();
    component.type.set('THEORETICAL');
    component.onSubmit();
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

    expect(component.titleError()).toBe('El título es requerido y no puede estar vacío.');
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input');
    expect(document.activeElement).toBe(input);
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    const [errorId] = input?.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    expect(root.querySelector('#' + errorId)?.textContent).toBe(component.titleError());
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates title max length of 100 characters', () => {
    component.title.set('A'.repeat(101));
    component.onSubmit();

    expect(component.titleError()).toBe('El título no puede superar los 100 caracteres.');
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates description max length of 500 characters', () => {
    component.title.set('Algoritmos');
    component.description.set('B'.repeat(501));
    component.onSubmit();

    expect(component.descriptionError()).toBe(
      'La descripción no puede superar los 500 caracteres.',
    );
    expect(serviceStub.callCount).toBe(0);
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

  it('blocks the submit when the engine would reject a setting and opens its group', async () => {
    fillRequired();
    component.toggleAdvancedMode(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, xpMultiplier: 99 });
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(ChallengeSettingsFormComponent))
      .componentInstance as ChallengeSettingsFormComponent;
    expect(form.isOpen('rewards')).toBe(false);
    expect(form.summaries().rewards).toContain('Revisá los campos (1)');

    component.onSubmit();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(form.isOpen('rewards')).toBe(true);
    expect(serviceStub.callCount).toBe(0);
    // Title and deadline are set, so the notice points at the advanced settings instead.
    expect(blockedNote()).toBe(
      'Para crear el desafío, corregí los campos marcados en la configuración avanzada.',
    );
  });

  it('opens every group that holds an error, not only the first one', async () => {
    fillRequired();
    component.toggleAdvancedMode(true);
    component.settings.set({
      ...CHALLENGE_SETTINGS_DEFAULTS,
      timeLimitMinutes: 99999,
      maxScore: 5000,
      xpMultiplier: 99,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(By.directive(ChallengeSettingsFormComponent))
      .componentInstance as ChallengeSettingsFormComponent;
    form.collapseAll();

    component.onSubmit();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(form.isOpen('window')).toBe(true);
    expect(form.isOpen('grading')).toBe(true);
    expect(form.isOpen('rewards')).toBe(true);
    expect(form.isOpen('items')).toBe(false);
    expect(form.isOpen('visibility')).toBe(false);
  });

  it('ignores settings errors once advanced mode is off', async () => {
    fillRequired();
    component.toggleAdvancedMode(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, timeLimitMinutes: 99999 });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.isFormValid()).toBe(false);

    component.confirmResetToStandard();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isAdvancedMode()).toBe(false);
    expect(component.settings()).toEqual(CHALLENGE_SETTINGS_DEFAULTS);
    expect(component.isFormValid()).toBe(true);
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
      opensAt: null,
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS },
    });
    expect(navigate).toHaveBeenCalledWith([
      '/challenges',
      'practical',
      'setup',
      mockCreatedChallenge.id,
    ]);
  });

  describe('opening date', () => {
    it('is optional: nothing is sent and creating stays possible', () => {
      fillRequired();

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
    it('keeps Crear operable while required fields are missing and guides what to complete', () => {
      expect(createButton()?.disabled).toBe(false);
      expect(blockedNote()).toBe(
        'Para crear el desafío, completá el título y corregí los campos marcados.',
      );
      // Before a submit attempt the note guides the action; the fields show no error.
      expect(component.deadlineError()).toBe('');

      // The deadline no longer gates creation (G09-HU39): the title is enough.
      component.title.set('Algoritmos');
      fixture.detectChanges();
      expect(component.deadlineDate()).toBe('');
      expect(component.isFormValid()).toBe(true);
      expect(createButton()?.disabled).toBe(false);
      expect(blockedNote()).toBeUndefined();
    });

    it('clears the due date on the wire when the professor leaves it blank', async () => {
      component.title.set('Algoritmos');
      expect(component.deadlineDate()).toBe('');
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
      expect(component.errorMessage()).toBe(
        'El servidor no aceptó los campos marcados. Corregilos y volvé a intentar.',
      );
      expect(component.deadlineError()).toBe(
        'El servidor tomó esta fecha límite como vencida. Elegí una fecha y hora más adelante.',
      );
      const dateInput = (fixture.nativeElement as HTMLElement).querySelector(
        'input[type="date"][aria-invalid="true"]',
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
        'El servidor no aceptó un valor de la configuración avanzada. Revisá sus pestañas y volvé a intentar.',
      );
      expect(component.titleError()).toBe('');
      expect(component.deadlineError()).toBe('');
    });

    it('keeps the general message when the engine names no field it can mark', () => {
      fillRequired();
      // A rule over the whole body is reported under the name of the request object.
      serviceStub.failure = refusal('challengeCreateRequest');
      component.onSubmit();

      expect(component.errorMessage()).toBe('Revisá los datos ingresados.');
    });
  });

  it('asks before leaving with a draft and only navigates once it is confirmed', async () => {
    component.title.set('Borrador');
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.page-header button')
      ?.click();
    fixture.detectChanges();

    expect(serviceStub.callCount).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
    expect(component.pendingNavigation()).toEqual({ cancel: true });
    expect(component.title()).toBe('Borrador');

    component.cancelLeave();
    expect(component.pendingNavigation()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(component.title()).toBe('Borrador');

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.page-header button')
      ?.click();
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

  it('prompts confirmation when turning off advanced mode with modified settings', () => {
    const switchChecked = (): boolean => component.isAdvancedMode() && !component.showResetModal();

    component.toggleAdvancedMode(true);
    expect(switchChecked()).toBe(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, maxScore: 500 });
    expect(component.hasCustomSettings()).toBe(true);

    component.toggleAdvancedMode(false);
    expect(component.showResetModal()).toBe(true);
    expect(component.isAdvancedMode()).toBe(true);
    expect(switchChecked()).toBe(false);

    component.cancelResetModal();
    expect(component.showResetModal()).toBe(false);
    expect(component.isAdvancedMode()).toBe(true);
    expect(switchChecked()).toBe(true);
    expect(component.settings().maxScore).toBe(500);

    component.toggleAdvancedMode(false);
    expect(component.showResetModal()).toBe(true);
    expect(switchChecked()).toBe(false);

    component.confirmResetToStandard();
    expect(component.showResetModal()).toBe(false);
    expect(component.isAdvancedMode()).toBe(false);
    expect(switchChecked()).toBe(false);
    expect(component.settings().maxScore).toBe(100);
  });

  it('turns off advanced mode without modal when settings were not modified', () => {
    const switchChecked = (): boolean => component.isAdvancedMode() && !component.showResetModal();

    component.toggleAdvancedMode(true);
    expect(component.hasCustomSettings()).toBe(false);

    component.toggleAdvancedMode(false);
    expect(component.showResetModal()).toBe(false);
    expect(component.isAdvancedMode()).toBe(false);
    expect(switchChecked()).toBe(false);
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
          provideFakeAuthoringParameters(),
          { provide: ChallengesService, useValue: serviceStub },
          { provide: Router, useValue: { navigate, navigateByUrl } },
          provideSpanishI18n(),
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
      const typeSelect = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
        'generic-select select',
      );
      expect(typeSelect?.disabled).toBe(true);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Modalidad fijada desde la sección del curso',
      );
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
      expect(path).toEqual(['/challenges', 'practical', 'setup', 'challenge-123']);
      expect(extras.queryParams['nodeUnitId']).toBe('unit-7');
    });

    it('goes back to the node editor, as it was, when the creation is cancelled', async () => {
      // No `type`: the form's modality stays free, the node editor's travels apart.
      await openWithContext({
        origin: 'course',
        title: 'Bucles',
        description: 'Practicar for',
        nodeUnitId: 'unit-7',
        nodeChallengeType: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });

      expect(component.isTypeLocked()).toBe(false);
      // The values the node editor filled in are not a draft to confirm.
      expect(component.hasUnsavedChanges()).toBe(false);
      component.requestCancel();

      expect(navigateByUrl).toHaveBeenCalledWith(COURSE_RETURN_URL, {
        state: {
          reopenNodeEditor: {
            nodeUnitId: 'unit-7',
            title: 'Bucles',
            description: 'Practicar for',
            type: 'THEORETICAL',
          },
        },
      });
    });

    it('labels the first breadcrumb as the way back to the course when a return path exists', async () => {
      await openWithContext({
        origin: 'course',
        type: 'THEORETICAL',
        returnUrl: COURSE_RETURN_URL,
      });

      const crumb = (fixture.nativeElement as HTMLElement).querySelector('.crumb');
      expect(crumb?.textContent?.trim()).toBe('Volver al curso');
    });

    it('keeps the catalog breadcrumb when the entry carries no return path', async () => {
      await openWithContext({ origin: 'course', type: 'THEORETICAL' });

      const crumb = (fixture.nativeElement as HTMLElement).querySelector('.crumb');
      expect(crumb?.textContent?.trim()).toBe('Catálogo de desafíos');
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
      const typeSelect = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
        'generic-select select',
      );
      expect(typeSelect?.disabled).toBe(true);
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

    it('propagates the context to the practical setup screen without the modality', async () => {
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
        ['/challenges', 'practical', 'setup', mockCreatedChallenge.id],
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
});
