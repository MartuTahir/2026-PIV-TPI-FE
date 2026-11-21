import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { Router } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';

import { RequestOptions } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { vi } from 'vitest';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ChallengesService } from '../../data-access/challenges.service';
import {
  Challenge,
  ChallengeCatalog,
  ChallengeOpening,
  ChallengeOpeningMode,
  ChallengeStatus,
  ChallengeType,
  ChallengeVersion,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { ChallengeDetailPageComponent } from './challenge-detail-page.component';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';

/** Deadline of the loaded version; the engine requires one on every edit. */
const LOADED_DUE_DATE = '2099-12-31T23:59:00';

/** Success and notices travel as toasts; the spec asserts them instead of the DOM. */
const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

const mockUpdatedChallenge: Challenge = {
  id: 'test-challenge-id',
  authorId: 'author-1',
  type: 'PRACTICAL',
  status: 'DRAFT',
  incomplete: false,
  currentVersion: 2,
  title: 'Desafío Modificado',
  description: 'Nueva descripción',
  difficulty: 'ADVANCED',
  mandatory: false,
  retries: 1,
  approvalThreshold: 90,
  createdAt: '2026-09-27T00:00:00Z',
};

class ChallengesServiceStub {
  /** Challenges whose publication waits for their baseline (#2951). */
  readonly baselinesWaiting = signal<ReadonlySet<string>>(new Set());
  readonly mockVersions = signal<ChallengeVersion[] | undefined>([
    {
      id: 'version-1',
      versionNumber: 1,
      title: 'Desafío de Algoritmos',
      description: 'Implementar inserción',
      difficulty: 'MEDIUM',
      mandatory: true,
      retries: 2,
      approvalThreshold: 70,
      dueDate: LOADED_DUE_DATE,
      changedFields: [],
      createdBy: 'author-1',
      createdAt: '2026-09-27T00:00:00Z',
    },
  ]);

  reloadCalls = 0;
  updateCalls = 0;
  lastUpdateId: string | undefined;
  lastUpdatePayload: UpdateChallengeRequest | undefined;
  lastUpdateOptions: RequestOptions | undefined;
  shouldFailUpdate = false;
  updateError: unknown = { status: 400, error: { detail: 'Error al actualizar desafío.' } };

  readonly catalogValue = signal<ChallengeCatalog | undefined>({
    id: 'test-challenge-id',
    status: 'DRAFT',
    currentVersion: 1,
    type: 'PRACTICAL',
  });

  getChallengeResource(): HttpResourceRef<ChallengeCatalog | undefined> {
    return {
      value: this.catalogValue,
      isLoading: signal(false),
      error: signal<unknown>(null),
      reload: () => {
        this.reloadCalls += 1;
      },
    } as unknown as HttpResourceRef<ChallengeCatalog | undefined>;
  }

  /** Opening date the author reads on load; `null` opens as soon as it is published. */
  readonly openingValue = signal<ChallengeOpening | undefined>({ opensAt: null });
  readonly openingError = signal<unknown>(null);

  getChallengeOpeningResource(): HttpResourceRef<ChallengeOpening | undefined> {
    return {
      value: this.openingValue,
      isLoading: signal(false),
      error: this.openingError,
      reload: () => undefined,
    } as unknown as HttpResourceRef<ChallengeOpening | undefined>;
  }

  getChallengeVersionsResource(): HttpResourceRef<ChallengeVersion[] | undefined> {
    return {
      value: this.mockVersions,
      isLoading: signal(false),
      error: signal<unknown>(null),
      reload: () => {
        this.reloadCalls += 1;
      },
    } as unknown as HttpResourceRef<ChallengeVersion[] | undefined>;
  }

  updateChallenge(
    id: string,
    payload: UpdateChallengeRequest,
    options?: RequestOptions,
  ): Observable<Challenge> {
    this.updateCalls += 1;
    this.lastUpdateId = id;
    this.lastUpdatePayload = payload;
    this.lastUpdateOptions = options;

    if (this.shouldFailUpdate) {
      return throwError(() => this.updateError);
    }
    return of({ ...mockUpdatedChallenge, id, ...payload, currentVersion: payload.baseVersion + 1 });
  }

  updateStatusCalls = 0;
  lastUpdateStatusId: string | undefined;
  lastUpdateStatus: ChallengeStatus | undefined;
  lastUpdateStatusOpening: ChallengeOpeningMode | undefined;
  lastUpdateStatusType: ChallengeType | undefined;
  shouldFailUpdateStatus = false;
  updateStatusResponse: Observable<Challenge> | undefined;
  updateStatusError: unknown = {
    status: 500,
    error: { detail: 'No se pudo actualizar el estado.' },
  };

  updateChallengeStatus(
    id: string,
    status: ChallengeStatus,
    opening?: ChallengeOpeningMode,
    _options?: unknown,
    type?: ChallengeType,
  ): Observable<Challenge> {
    this.updateStatusCalls += 1;
    this.lastUpdateStatusId = id;
    this.lastUpdateStatus = status;
    this.lastUpdateStatusOpening = opening;
    this.lastUpdateStatusType = type;
    if (this.updateStatusResponse) {
      return this.updateStatusResponse;
    }

    if (this.shouldFailUpdateStatus) {
      return throwError(() => this.updateStatusError);
    }
    return of({ ...mockUpdatedChallenge, id, status });
  }
}

class RouterStub {
  lastNavigatedCommands: unknown[] | undefined;
  navigate(commands: unknown[]): Promise<boolean> {
    this.lastNavigatedCommands = commands;
    return Promise.resolve(true);
  }
}

describe('ChallengeDetailPageComponent', () => {
  let component: ChallengeDetailPageComponent;
  let fixture: ComponentFixture<ChallengeDetailPageComponent>;
  let serviceStub: ChallengesServiceStub;
  let routerStub: RouterStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    routerStub = new RouterStub();
    toast.success.mockClear();

    await TestBed.configureTestingModule({
      imports: [ChallengeDetailPageComponent],
      providers: [
        provideFakeAuthoringParameters(),
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: routerStub },
        { provide: ToastService, useValue: toast },
        provideSpanishI18n(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeDetailPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'test-challenge-id');
    fixture.detectChanges();
  });

  it('renders the challenge title in the header from versions resource', () => {
    expect(component.challengeTitle()).toBe('Desafío de Algoritmos');

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('header')?.textContent).toContain('Desafío de Algoritmos');
  });

  it('initializes form fields with data from resolved challenge', () => {
    expect(component.title()).toBe('Desafío de Algoritmos');
    expect(component.description()).toBe('Implementar inserción');
    expect(component.difficulty()).toBe('MEDIUM');
    expect(component.retries()).toBe('2');
    expect(component.approvalThreshold()).toBe('70');
    expect(component.baseVersion()).toBe(1);
    expect(component.isFormInitialized()).toBe(true);
  });

  it('shows the settings below the basic fields, without groups, keeping the loaded values', async () => {
    const loaded = component.settings();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#challenge-basic-title')).not.toBeNull();
    expect(root.querySelector('app-challenge-settings-form')).not.toBeNull();
    expect(root.querySelector('generic-disclosure app-challenge-settings-form')).toBeNull();
    expect(root.querySelector('.advanced-toggle-block')).toBeNull();
    expect(component.settings()).toEqual(loaded);
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  describe('opening date', () => {
    function reload(): void {
      fixture.destroy();
      fixture = TestBed.createComponent(ChallengeDetailPageComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('challengeId', 'test-challenge-id');
      fixture.detectChanges();
    }

    it('seeds the opening date the engine holds, as the input shows it', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();

      expect(component.opensAt()).toBe('2099-11-20T08:30');
      expect(component.hasUnsavedChanges()).toBe(false);
    });

    it('sends the loaded opening date back, so a save never erases it', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();
      component.title.set('Edited title');

      component.onSubmit();

      expect(serviceStub.lastUpdatePayload?.opensAt).toBe('2099-11-20T08:30:00');
    });

    it('clears it only when the author empties the input', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();
      component.opensAt.set('');

      component.onSubmit();

      expect(serviceStub.lastUpdatePayload?.opensAt).toBeNull();
    });

    it('refuses an opening on or after the deadline', () => {
      component.deadline.set('2099-11-01T09:00');
      component.opensAt.set('2099-11-01T09:00');

      expect(component.opensAtError()).not.toBe('');
      expect(component.canSave()).toBe(false);
      component.onSubmit();
      expect(serviceStub.updateCalls).toBe(0);
    });

    it('holds the save when the opening date could not be read, instead of erasing it', () => {
      serviceStub.openingError.set(new Error('503'));
      reload();
      component.title.set('Edited title');

      expect(component.openingUnknown()).toBe(true);
      expect(component.canSave()).toBe(false);
      expect(component.saveBlockedKey()).toBe('challengeForm.saveBlockedOpening');
      component.onSubmit();
      expect(serviceStub.updateCalls).toBe(0);
    });

    it('publishes with a single action when nothing is scheduled', () => {
      serviceStub.catalogValue.update(catalog =>
        catalog ? { ...catalog, type: 'THEORETICAL' } : catalog,
      );
      reload();

      expect(component.scheduledOpening()).toBe(false);
      component.onPublishChallenge();

      expect(serviceStub.lastUpdateStatus).toBe('PUBLISHED');
      expect(serviceStub.lastUpdateStatusOpening).toBeUndefined();
      // #2431: with the type, the service spares a theoretical challenge the refused freeze.
      expect(serviceStub.lastUpdateStatusType).toBe('THEORETICAL');
    });

    it('asks how to open a challenge whose opening date is still ahead', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();

      expect(component.scheduledOpening()).toBe(true);
    });

    it('opens it now by default and forgets the date, so a later save does not send it back', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();

      component.onPublishChallenge();

      expect(serviceStub.lastUpdateStatusOpening).toBe('NOW');
      expect(component.opensAt()).toBe('');
      expect(component.scheduledOpening()).toBe(false);
    });

    it('keeps the opening date when the author chooses to', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();

      component.onPublishChallenge('SCHEDULED');

      expect(serviceStub.lastUpdateStatusOpening).toBe('SCHEDULED');
      expect(component.opensAt()).toBe('2099-11-20T08:30');
    });

    it('asks for confirmation before publishing and publishes only once confirmed', async () => {
      reload();
      const root = fixture.nativeElement as HTMLElement;
      const publishButton = Array.from(
        root.querySelectorAll<HTMLButtonElement>('section[data-form-view="publish"] button'),
      ).find(button => button.textContent?.includes('Publicar desafío'))!;

      publishButton.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(serviceStub.lastUpdateStatus).toBeUndefined();
      const dialog = root.querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]')!;
      expect(dialog.querySelector('h2')?.textContent).toContain('¿Publicar');
      expect(dialog.textContent).toContain('Los alumnos van a poder verlo');
      expect(dialog.textContent).toContain('no vuelve a borrador');

      const confirm = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(
        button => button.textContent?.includes('Publicar desafío'),
      )!;
      confirm.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(serviceStub.lastUpdateStatus).toBe('PUBLISHED');
      expect(root.querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
    });

    it('keeps the draft when the publication confirmation is cancelled', () => {
      reload();

      component.requestPublish();
      expect(component.isPublishConfirmOpen()).toBe(true);
      component.dismissPublish();

      expect(component.pendingPublish()).toBeNull();
      expect(serviceStub.lastUpdateStatus).toBeUndefined();
    });

    it('confirms a kept opening naming its date, and sends the chosen mode', () => {
      serviceStub.openingValue.set({ opensAt: '2099-11-20T08:30:00' });
      reload();

      component.requestPublish('SCHEDULED');

      expect(component.publishConfirmMessage()).toContain(component.scheduledOpeningLabel());
      expect(component.publishConfirmMessage()).toContain('desde el');
      expect(serviceStub.lastUpdateStatus).toBeUndefined();

      component.confirmPublish();

      expect(serviceStub.lastUpdateStatusOpening).toBe('SCHEDULED');
    });

    it('does not open the publication confirmation when publishing is not allowed', () => {
      reload();
      component.publishing.set(true);

      component.requestPublish();

      expect(component.pendingPublish()).toBeNull();
    });
  });

  it('seeds the engine due date of the loaded version', () => {
    serviceStub.mockVersions.set([
      { ...serviceStub.mockVersions()![0], dueDate: '2026-10-20T18:30:00' },
    ]);
    fixture.destroy();
    fixture = TestBed.createComponent(ChallengeDetailPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'test-challenge-id');
    fixture.detectChanges();

    expect(component.deadline()).toBe('2026-10-20T18:30');
  });

  it('sends the due date back when editing', () => {
    component.deadline.set('2099-11-01T09:00');
    component.onSubmit();

    expect(serviceStub.lastUpdatePayload?.dueDate).toBe('2099-11-01T09:00');
  });

  describe('optional due date', () => {
    function loadVersionDue(dueDate: string | null): void {
      serviceStub.mockVersions.set([{ ...serviceStub.mockVersions()![0], dueDate }]);
      fixture.destroy();
      fixture = TestBed.createComponent(ChallengeDetailPageComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('challengeId', 'test-challenge-id');
      fixture.detectChanges();
    }

    function saveButton(): HTMLButtonElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector(
        '.page-actions button[type="submit"]',
      );
    }

    it('saves while the loaded version has no due date, clearing it on the wire', () => {
      loadVersionDue(null);

      expect(component.deadlineError()).toBe('');
      expect(component.canSave()).toBe(true);
      expect(saveButton()?.disabled).toBe(false);
      expect((fixture.nativeElement as HTMLElement).querySelector('.save-blocked')).toBeNull();
      component.onSubmit();
      expect(serviceStub.lastUpdatePayload?.dueDate).toBeNull();
    });

    it('sends the due date once it is filled in', () => {
      loadVersionDue(null);

      component.deadline.set('2099-05-10T18:00');
      fixture.detectChanges();

      expect(component.deadlineError()).toBe('');
      expect(saveButton()?.disabled).toBe(false);
      component.onSubmit();
      expect(serviceStub.lastUpdatePayload?.dueDate).toBe('2099-05-10T18:00');
    });

    it('disables Save again when another field becomes invalid', () => {
      component.title.set('');
      fixture.detectChanges();

      expect(component.titleError()).toBe('El título es requerido y no puede estar vacío.');
      expect(saveButton()?.disabled).toBe(true);
    });

    it('refuses a new due date that already passed', () => {
      component.deadline.set('2020-01-01T10:00');

      expect(component.deadlineError()).toBe('Elegí una fecha límite posterior al momento actual.');
      component.onSubmit();
      expect(serviceStub.updateCalls).toBe(0);
    });

    it('keeps a loaded due date that already passed and sends it unchanged', () => {
      loadVersionDue('2020-01-01T10:00:30');

      expect(component.deadline()).toBe('2020-01-01T10:00');
      expect(component.deadlineError()).toBe('');
      component.title.set('Título corregido');
      component.onSubmit();
      expect(serviceStub.lastUpdatePayload?.dueDate).toBe('2020-01-01T10:00:30');
    });
  });

  it('navigates back to /challenges when clicking goBack()', () => {
    component.goBack();
    expect(routerStub.lastNavigatedCommands).toEqual(['/courses']);
  });

  it('focuses the first invalid field without updating the challenge', async () => {
    component.title.set('');
    component.onSubmit();
    await fixture.whenStable();

    expect(component.titleError()).toBe('El título es requerido y no puede estar vacío.');
    expect(document.activeElement).toBe(
      (fixture.nativeElement as HTMLElement).querySelector('.edit-challenge-form input'),
    );
    expect(serviceStub.updateCalls).toBe(0);
  });

  it('rejects negative retries', () => {
    component.retries.set('-1');
    component.onSubmit();

    expect(component.retriesError()).toBe(
      'La cantidad de intentos que no consumen vidas debe ser un número entero mayor o igual a 0.',
    );
    expect(serviceStub.updateCalls).toBe(0);
  });

  it('validates the approval threshold against the loaded score scale', () => {
    component.approvalThreshold.set('120');
    component.onSubmit();

    expect(component.approvalThresholdError()).toBe(
      'El puntaje de aprobación debe ser un número entero entre 0 y 100.',
    );
    expect(serviceStub.updateCalls).toBe(0);
  });

  it('blocks the save when the engine would reject a setting', async () => {
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, timeLimitMinutes: 99999 });
    await fixture.whenStable();

    component.onSubmit();

    expect(serviceStub.updateCalls).toBe(0);
    // The basic fields are fine, so the notice must not ask for the due date.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.save-blocked')?.textContent?.trim(),
    ).toBe('Para guardar, corregí los campos marcados en la configuración avanzada.');
  });

  it('uses the score scale of the loaded version for the threshold', () => {
    serviceStub.mockVersions.set([
      {
        ...serviceStub.mockVersions()![0],
        settings: { ...CHALLENGE_SETTINGS_DEFAULTS, maxScore: 200 },
      },
    ]);
    fixture.destroy();
    fixture = TestBed.createComponent(ChallengeDetailPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'test-challenge-id');
    fixture.detectChanges();

    expect(component.maximumThreshold()).toBe(200);
    component.approvalThreshold.set('150');
    component.onSubmit();

    expect(component.approvalThresholdError()).toBe('');
    expect(serviceStub.updateCalls).toBe(1);
  });

  it('submits valid PUT payload with baseVersion and shows success message', () => {
    component.title.set('Introducción a Algoritmos v2');
    component.description.set('Resolver ejercicios de ordenamiento actualizados');
    component.difficulty.set('ADVANCED');
    component.retries.set('3');
    component.approvalThreshold.set('80');

    component.onSubmit();

    expect(serviceStub.updateCalls).toBe(1);
    expect(serviceStub.lastUpdateId).toBe('test-challenge-id');
    expect(serviceStub.lastUpdatePayload).toEqual({
      title: 'Introducción a Algoritmos v2',
      description: 'Resolver ejercicios de ordenamiento actualizados',
      difficulty: 'ADVANCED',
      retries: 3,
      approvalThreshold: 80,
      dueDate: LOADED_DUE_DATE,
      opensAt: null,
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS },
      baseVersion: 1,
    });

    expect(component.isSubmitting()).toBe(false);
    // Success is a toast; the form keeps its callout only for failures.
    expect(toast.success).toHaveBeenCalledWith('Los cambios se guardaron exitosamente.');
    expect(component.errorMessage()).toBeNull();
    expect(component.baseVersion()).toBe(2);
  });

  it('sends XP and its semantics in the update payload', () => {
    component.settings.set({
      ...CHALLENGE_SETTINGS_DEFAULTS,
      xp: 300,
      xpSemantics: 'MAX_PROPORTIONAL',
    });

    component.onSubmit();

    expect(serviceStub.lastUpdatePayload?.settings?.xp).toBe(300);
    expect(serviceStub.lastUpdatePayload?.settings?.xpSemantics).toBe('MAX_PROPORTIONAL');
  });

  it('handles 409 conflict error properly', () => {
    serviceStub.shouldFailUpdate = true;
    serviceStub.updateError = new ApiError(
      {
        type: 'https://tpi.utn.frc/errors/edit-conflict',
        title: 'Conflict',
        status: 409,
        detail: 'The request conflicts with the current resource state.',
        instance: '/challenges/test-challenge-id',
        requestId: 'request-1',
      },
      'edit-conflict',
    );

    component.onSubmit();

    expect(serviceStub.updateCalls).toBe(1);
    expect(component.isSubmitting()).toBe(false);
    expect(component.errorMessage()).toContain('Actualiza la página y revisa los cambios');
    // The callout shows the failure, so the global toast must not repeat it.
    expect(serviceStub.lastUpdateOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('marks the field the engine refused and keeps Save off until it changes', async () => {
    serviceStub.shouldFailUpdate = true;
    const problem = {
      type: 'https://tpi.utn.frc/errors/validation-failed',
      title: 'Validation failed',
      status: 400,
      detail: 'The request is invalid.',
      instance: '/api/engine-challenge/challenges/test-challenge-id',
      requestId: 'request-1',
      violations: [{ field: 'title', message: 'title must not be blank', code: 'NotBlank' }],
    };
    serviceStub.updateError = new ApiError(problem, 'validation-failed');

    component.onSubmit();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.errorMessage()).toBe('Revisa los campos marcados y vuelve a intentarlo.');
    expect(component.titleError()).toBe('El título debe tener entre 1 y 100 caracteres.');
    expect(component.canSave()).toBe(false);
    const titleInput = (fixture.nativeElement as HTMLElement).querySelector('input');
    expect(document.activeElement).toBe(titleInput);

    component.title.set('Desafío de Algoritmos II');
    expect(component.titleError()).toBe('');
    expect(component.canSave()).toBe(true);
  });

  describe('archived challenge', () => {
    beforeEach(async () => {
      serviceStub.catalogValue.update(value => (value ? { ...value, status: 'ARCHIVED' } : value));
      await fixture.whenStable();
    });

    it('shows the definition read-only and without a save action', () => {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('generic-callout[tone="info"]')?.textContent).toContain(
        'Podés consultar su definición, pero un desafío archivado ya no se puede editar.',
      );
      const fields = [
        ...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          'section[data-form-view="basic"] :is(input, textarea, select)',
        ),
      ];
      expect(fields.length).toBeGreaterThan(0);
      expect(fields.filter(field => !field.disabled)).toEqual([]);
      expect(root.querySelector('[type="submit"]')).toBeNull();
      expect(root.querySelector('.save-blocked')).toBeNull();
    });

    it('never sends an edit the engine would refuse as a conflict', () => {
      component.title.set('Otro título');
      component.onSubmit();

      expect(component.canSave()).toBe(false);
      expect(serviceStub.updateCalls).toBe(0);
    });

    it('does not ask for a due date on a legacy version without one', async () => {
      serviceStub.mockVersions.update(versions =>
        versions?.map(version => ({ ...version, dueDate: null })),
      );
      fixture.componentRef.setInput('challengeId', 'legacy-challenge-id');
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      // Each date and time field draws its own date and time inputs; none is marked invalid.
      expect(root.querySelectorAll('generic-date-time-field').length).toBeGreaterThan(0);
      expect(root.querySelector('generic-date-time-field [aria-invalid="true"]')).toBeNull();
    });
  });

  it('does not change header challenge title while editing title input, only after saving', () => {
    expect(component.challengeTitle()).toBe('Desafío de Algoritmos');

    // Simulate typing a new title in the form input
    component.title.set('Título En Edición Que No Debe Aparecer En Header');
    fixture.detectChanges();

    // The header title must remain unchanged while editing
    expect(component.challengeTitle()).toBe('Desafío de Algoritmos');

    // Save changes
    component.onSubmit();

    // After saving, the header updates
    expect(component.challengeTitle()).toBe('Título En Edición Que No Debe Aparecer En Header');
  });

  it('does not display or submit a challenge absent from Motor', () => {
    serviceStub.mockVersions.set([]);
    fixture.componentRef.setInput('challengeId', '3fa85f64-5717-4562-b3fc-2c963f66afa6');
    fixture.detectChanges();

    expect(component.resolvedChallenge()).toBeUndefined();
    expect(component.challengeTitle()).toBe('');
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
    component.onSubmit();
    expect(serviceStub.updateCalls).toBe(0);
  });

  describe('publication', () => {
    it('keeps publication disabled until unsaved edits are saved', () => {
      component.title.set('Updated draft title');

      expect(component.canPublish()).toBe(false);
      component.onPublishChallenge();
      expect(serviceStub.updateStatusCalls).toBe(0);
    });

    it('explains why publishing is off while there are unsaved changes', async () => {
      const hint = (): string =>
        (fixture.nativeElement as HTMLElement).querySelector('section[data-form-view="publish"]')
          ?.textContent ?? '';
      await fixture.whenStable();
      expect(hint()).not.toContain('cambios sin guardar');

      component.title.set('Updated draft title');
      fixture.detectChanges();
      await fixture.whenStable();

      expect(hint()).toContain('cambios sin guardar');
    });

    it('focuses the inline publication heading for the publish deep link', async () => {
      fixture.destroy();
      fixture = TestBed.createComponent(ChallengeDetailPageComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('challengeId', 'test-challenge-id');
      fixture.componentRef.setInput('tab', 'publish');
      await fixture.whenStable();

      const heading = (fixture.nativeElement as HTMLElement).querySelector(
        '#challenge-publish-title',
      );
      expect(heading).not.toBeNull();
      expect(document.activeElement).toBe(heading);
    });

    it('shows only a publish action, without cohort, deadline or message inputs', async () => {
      await fixture.whenStable();

      const panel = (fixture.nativeElement as HTMLElement).querySelector(
        'section[data-form-view="publish"]',
      );
      expect(panel?.querySelector('button')?.textContent).toContain('Publicar desafío');
      expect(panel?.querySelectorAll('input, select, textarea').length).toBe(0);
    });

    it('keeps Save visible beside the inline publication section', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('app-challenge-form-tabs')).toBeNull();
      expect(root.querySelector('section[data-form-view="publish"]')?.textContent).toContain(
        'Guardá los cambios antes de publicar',
      );
      const footerText = root.querySelector('.page-actions')?.textContent ?? '';
      expect(footerText).toContain('Guardar cambios');
      expect(footerText).toContain('Cancelar');
    });

    it('shows basic fields and publication together', async () => {
      fixture.detectChanges();
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('section[data-form-view="basic"]')).not.toBeNull();
      expect(root.querySelector('section[data-form-view="publish"]')).not.toBeNull();
      expect(root.querySelector('.page-actions')?.textContent).toContain('Guardar cambios');
    });

    it('does not create a version when publication is requested', () => {
      component.onPublishChallenge();

      expect(serviceStub.updateCalls).toBe(0);
    });

    it('moves focus to the publish error so the failure is announced', async () => {
      serviceStub.shouldFailUpdateStatus = true;
      fixture.detectChanges();
      component.onPublishChallenge();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement?.getAttribute('role')).toBe('alert');
      expect(component.canPublish()).toBe(true);
    });

    for (const status of ['PUBLISHED', 'ARCHIVED'] as const) {
      it(`hides the publication panel and tab for ${status} and refuses to publish`, async () => {
        serviceStub.catalogValue.update(value => (value ? { ...value, status } : value));
        await fixture.whenStable();

        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('section[data-form-view="publish"]')).toBeNull();
        expect(root.querySelector('#challenge-publish-title')).toBeNull();
        component.onPublishChallenge();
        expect(serviceStub.updateStatusCalls).toBe(0);
      });
    }

    it('does not offer publication without a known lifecycle or challenge identity', async () => {
      serviceStub.catalogValue.set(undefined);
      await fixture.whenStable();

      expect(component.showPublishSection()).toBe(false);
      component.onPublishChallenge();
      expect(serviceStub.updateStatusCalls).toBe(0);

      serviceStub.catalogValue.set({
        id: 'test-challenge-id',
        status: 'DRAFT',
        currentVersion: 1,
        type: 'PRACTICAL',
      });
      fixture.componentRef.setInput('challengeId', undefined);
      await fixture.whenStable();

      component.onPublishChallenge();
      expect(serviceStub.updateStatusCalls).toBe(0);
    });

    it('publishes through Motor and hides the action immediately after success', async () => {
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      root.querySelector<HTMLButtonElement>('section[data-form-view="publish"] button')?.click();
      await fixture.whenStable();
      expect(serviceStub.updateStatusCalls).toBe(0);

      // The publication asks first: confirm it in the dialog.
      root
        .querySelectorAll<HTMLButtonElement>('generic-confirm-modal [role="alertdialog"] button')[1]
        ?.click();
      await fixture.whenStable();

      expect(serviceStub.updateStatusCalls).toBe(1);
      expect(serviceStub.lastUpdateStatusId).toBe('test-challenge-id');
      expect(serviceStub.lastUpdateStatus).toBe('PUBLISHED');
      expect(serviceStub.reloadCalls).toBe(2);
      expect(component.resolvedChallenge()?.status).toBe('PUBLISHED');
      expect(root.querySelector('section[data-form-view="publish"]')).toBeNull();
      expect(root.querySelector('#challenge-publish-title')).toBeNull();
      expect(toast.success).toHaveBeenCalledWith('Desafío publicado correctamente.');
      // The success callout no longer renders; only the failure callouts remain.
      expect(root.textContent).not.toContain('Desafío publicado correctamente.');
      expect(root.querySelector('#challenge-basic-title')).not.toBeNull();

      component.onPublishChallenge();
      expect(serviceStub.updateStatusCalls).toBe(1);
    });

    it('blocks duplicate publication and saving while the PATCH is pending', async () => {
      const response = new Subject<Challenge>();
      serviceStub.updateStatusResponse = response;
      component.onPublishChallenge();
      await fixture.whenStable();

      const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'section[data-form-view="publish"] button',
      );
      expect(button?.disabled).toBe(true);
      expect(button?.textContent).toContain('Publicando...');
      component.onPublishChallenge();
      component.onSubmit();
      expect(serviceStub.updateStatusCalls).toBe(1);
      expect(serviceStub.updateCalls).toBe(0);

      response.next({ ...mockUpdatedChallenge, status: 'PUBLISHED' });
      response.complete();
      await fixture.whenStable();
      expect(component.publishing()).toBe(false);
      expect(component.showPublishSection()).toBe(false);
    });

    // Review of PR 2952: the wait for the baseline reads as a validation here too, not as a hang.
    it('says the challenge is being validated while its publication waits for the baseline', async () => {
      const response = new Subject<Challenge>();
      serviceStub.updateStatusResponse = response;
      component.onPublishChallenge();
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[data-testid="detail-baseline-wait"]')).toBeNull();

      serviceStub.baselinesWaiting.set(new Set([serviceStub.lastUpdateStatusId ?? '']));
      fixture.detectChanges();
      const notice = root.querySelector('[data-testid="detail-baseline-wait"]');
      expect(notice?.getAttribute('tone')).toBe('info');
      expect(notice?.textContent).toContain('Validando el desafío contra el código original');

      serviceStub.baselinesWaiting.set(new Set());
      response.next({ ...mockUpdatedChallenge, status: 'PUBLISHED' });
      response.complete();
      await fixture.whenStable();
      expect(root.querySelector('[data-testid="detail-baseline-wait"]')).toBeNull();
    });

    it('does not publish while changes are being saved', () => {
      component.isSubmitting.set(true);
      component.onPublishChallenge();

      expect(serviceStub.updateStatusCalls).toBe(0);
    });

    it('keeps the draft and shows the PATCH failure inline, allowing a retry', async () => {
      serviceStub.shouldFailUpdateStatus = true;
      component.onPublishChallenge();
      await fixture.whenStable();

      const root = fixture.nativeElement as HTMLElement;
      // UUID-011: the raw PATCH detail is not rendered; the localized publish copy is.
      expect(
        root.querySelector('section[data-form-view="publish"] [role="alert"]')?.textContent,
      ).toContain('No pudimos publicar el desafío. Vuelve a intentarlo en unos momentos.');
      expect(component.resolvedChallenge()?.status).toBe('DRAFT');
      expect(component.canPublish()).toBe(true);
      expect(component.publishing()).toBe(false);
      expect(serviceStub.reloadCalls).toBe(0);

      serviceStub.shouldFailUpdateStatus = false;
      component.onPublishChallenge();
      await fixture.whenStable();
      expect(serviceStub.updateStatusCalls).toBe(2);
      expect(component.publishError()).toBeNull();
      expect(component.showPublishSection()).toBe(false);
    });

    it('does not open a missing publish panel from a query parameter', async () => {
      serviceStub.catalogValue.update(value => (value ? { ...value, status: 'PUBLISHED' } : value));
      fixture.destroy();
      fixture = TestBed.createComponent(ChallengeDetailPageComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('challengeId', 'test-challenge-id');
      fixture.componentRef.setInput('tab', 'publish');
      await fixture.whenStable();

      expect(component.showPublishSection()).toBe(false);
    });
  });
});
