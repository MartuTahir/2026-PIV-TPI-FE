import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { RequestOptions } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ChallengesService } from '../../data-access/challenges.service';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { Challenge, CreateChallengeRequest } from '../../types/challenge-response';
import { ChallengeCreatePageComponent } from './challenge-create-page.component';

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
  let serviceStub: ChallengesServiceStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    navigate.mockClear();
    vi.spyOn(window, 'scrollTo').mockImplementation((): void => {
      // No-op for tests: jsdom does not implement window.scrollTo
    });

    await TestBed.configureTestingModule({
      imports: [ChallengeCreatePageComponent],
      providers: [
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: { navigate } },
        provideSpanishI18n(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeCreatePageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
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

  it('initializes on basic information with defaults and standard mode (settings tabs locked)', () => {
    expect(component.activeTab()).toBe('basic');
    expect(component.isAdvancedMode()).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-modal, generic-drawer'),
    ).toBeNull();
    const tabs = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      '[role="tab"]',
    );
    expect([...tabs].filter(tab => !tab.disabled).length).toBe(1);
    expect(component.type()).toBe('PRACTICAL');
    expect(component.difficulty()).toBe('MEDIUM');
    expect(component.mandatory()).toBe(true);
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
    expect(
      root.querySelector('[role="tablist"]') ?? root.querySelector('[role="tab"]'),
    ).not.toBeNull();
  });

  it('keeps destination selection out of Motor creation and navigates with metadata only', () => {
    fillRequired('Programming');
    fixture.detectChanges();
    component.onSubmit();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-teaching-destination-picker'),
    ).toBeNull();
    expect(navigate).toHaveBeenCalledWith([
      '/challenges',
      'practical',
      'authoring',
      'challenge-123',
    ]);
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseId');
    expect(Object.keys(serviceStub.lastPayload ?? {})).not.toContain('courseCohortId');
  });

  it('has a tab per settings group and preserves values across tabs when advanced mode is on', async () => {
    const root = fixture.nativeElement as HTMLElement;
    component.toggleAdvancedMode(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root.querySelectorAll('[role="tab"]').length).toBe(7);
    expect(root.querySelector('generic-disclosure')).toBeNull();
    component.title.set('Algoritmos');
    component.description.set('A description');
    component.deadlineDate.set('2030-01-01');
    component.deadlineTime.set('12:00');
    component.setTab('rewards');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector<HTMLElement>('[data-settings-section="rewards"]')?.hidden).toBe(
      false,
    );
    expect(root.querySelector<HTMLElement>('[data-settings-section="items"]')?.hidden).toBe(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 250 });
    component.setTab('basic');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.title()).toBe('Algoritmos');
    expect(component.description()).toBe('A description');
    expect(component.settings().coins).toBe(250);
    component.onSubmit();
    expect(serviceStub.lastPayload?.dueDate).toBe('2030-01-01T12:00');
    expect(serviceStub.lastPayload?.settings?.coins).toBe(250);
  });

  it('elevates scroll to show sections when toggling advanced mode on', async () => {
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation((): void => {
      // Spy on scroll behavior in jsdom
    });
    component.toggleAdvancedMode(true);
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(scrollToSpy).toHaveBeenCalled();
  });

  it('switches to basic tab and focuses an invalid description', async () => {
    component.title.set('Algoritmos');
    component.description.set('B'.repeat(501));
    component.setTab('rewards');
    component.onSubmit();
    await fixture.whenStable();
    expect(component.activeTab()).toBe('basic');
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
      'textarea',
    );
    expect(document.activeElement).toBe(field);
    expect(serviceStub.callCount).toBe(0);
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
    const errorId = input?.getAttribute('aria-describedby');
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

  it('accepts retries above three, which PAR-13 now allows', () => {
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
    component.toggleAdvancedMode(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, timeLimitMinutes: 99999 });
    fixture.detectChanges();
    await fixture.whenStable();

    component.onSubmit();
    await fixture.whenStable();
    expect(component.activeTab()).toBe('window');
    expect(serviceStub.callCount).toBe(0);
    // Title and deadline are set, so the notice points at the advanced settings instead.
    expect(blockedNote()).toBe(
      'Para crear el desafío, corregí los campos marcados en la configuración avanzada.',
    );
  });

  it('submits valid payload and opens the authoring page', () => {
    component.title.set('Introducción a Algoritmos');
    component.description.set('Resolver ejercicios básicos');
    component.type.set('PRACTICAL');
    component.difficulty.set('MEDIUM');
    component.mandatory.set(true);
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
      mandatory: true,
      retries: 2,
      approvalThreshold: 70,
      // Without a chosen time the deadline closes at the end of that day.
      dueDate: '2099-12-31T23:59',
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS },
    });
    expect(navigate).toHaveBeenCalledWith([
      '/challenges',
      'practical',
      'authoring',
      mockCreatedChallenge.id,
    ]);
  });

  describe('required deadline', () => {
    it('keeps Create disabled and says why until the title and a deadline are set', () => {
      expect(createButton()?.disabled).toBe(true);
      expect(blockedNote()).toBe(
        'Para crear el desafío, completá el título y la fecha límite y corregí los campos marcados.',
      );
      // Before a submit attempt the note explains the disabled button; the fields show no error.
      expect(component.deadlineError()).toBe('');

      component.title.set('Algoritmos');
      fixture.detectChanges();
      expect(createButton()?.disabled).toBe(true);

      component.deadlineDate.set(FUTURE_DATE);
      fixture.detectChanges();
      expect(component.canCreate()).toBe(true);
      expect(createButton()?.disabled).toBe(false);
      expect(blockedNote()).toBeUndefined();
    });

    it('reports a missing deadline on submit and focuses it without calling the engine', async () => {
      component.title.set('Algoritmos');
      component.onSubmit();
      await fixture.whenStable();

      expect(component.deadlineError()).toBe('Indicá la fecha límite de entrega del desafío.');
      const dateInput = (fixture.nativeElement as HTMLElement).querySelector('input[type="date"]');
      expect(document.activeElement).toBe(dateInput);
      expect(serviceStub.callCount).toBe(0);
    });

    it('refuses a deadline that already passed as soon as it is entered', () => {
      fillRequired();
      component.deadlineDate.set('2020-01-01');
      component.deadlineTime.set('10:00');
      fixture.detectChanges();

      expect(component.deadlineError()).toBe('Elegí una fecha límite posterior al momento actual.');
      expect(createButton()?.disabled).toBe(true);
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
      const dateInput = (fixture.nativeElement as HTMLElement).querySelector('input[type="date"]');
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

  it('cancels without submitting and returns to the catalog', () => {
    component.title.set('Borrador');
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.page-header button')
      ?.click();

    expect(serviceStub.callCount).toBe(0);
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
});
