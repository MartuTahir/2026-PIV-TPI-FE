import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
import { CourseCohortPageResponse } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { DesafioPublishService } from '../../data-access/desafio-publish.service';
import { ChallengesService } from '../../data-access/challenges.service';
import {
  Challenge,
  ChallengeCatalog,
  ChallengeStatus,
  ChallengeVersion,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { PublishDesafioRequest, PublishDesafioResponse } from '../../types/desafio-publish.model';
import { ChallengeDetailPageComponent } from './challenge-detail-page.component';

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
      changedFields: [],
      createdBy: 'author-1',
      createdAt: '2026-09-27T00:00:00Z',
    },
  ]);

  reloadCalls = 0;
  updateCalls = 0;
  lastUpdateId: string | undefined;
  lastUpdatePayload: UpdateChallengeRequest | undefined;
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

  updateChallenge(id: string, payload: UpdateChallengeRequest): Observable<Challenge> {
    this.updateCalls += 1;
    this.lastUpdateId = id;
    this.lastUpdatePayload = payload;

    if (this.shouldFailUpdate) {
      return throwError(() => this.updateError);
    }
    return of({ ...mockUpdatedChallenge, id, ...payload, currentVersion: payload.baseVersion + 1 });
  }

  updateStatusCalls = 0;
  lastUpdateStatusId: string | undefined;
  lastUpdateStatus: ChallengeStatus | undefined;
  shouldFailUpdateStatus = false;
  /** Sequence shared with the publish stub, so call order can be asserted. */
  callOrder: string[] = [];
  updateStatusError: unknown = {
    status: 500,
    error: { detail: 'No se pudo actualizar el estado.' },
  };

  updateChallengeStatus(id: string, status: ChallengeStatus): Observable<Challenge> {
    this.updateStatusCalls += 1;
    this.lastUpdateStatusId = id;
    this.lastUpdateStatus = status;
    this.callOrder.push('status');

    if (this.shouldFailUpdateStatus) {
      return throwError(() => this.updateStatusError);
    }
    return of({ ...mockUpdatedChallenge, id, status });
  }
}

class CoursesServiceStub {
  readonly myCohorts = signal<CourseCohortPageResponse | undefined>({
    content: [
      {
        id: 'cohort-1',
        courseBaseName: 'Curso de Prueba',
        status: 'ACTIVE',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        professorRole: 'PROFESSOR',
      },
    ],
    page: 0,
    size: 10,
    totalElements: 1,
    totalPages: 1,
  });

  getMyCohortsResource(): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return {
      value: this.myCohorts,
      isLoading: signal(false),
      error: signal<unknown>(null),
      reload: () => undefined,
    } as unknown as HttpResourceRef<CourseCohortPageResponse | undefined>;
  }
}

class DesafioPublishServiceStub {
  studentIdsToReturn: string[] = ['student-1', 'student-2'];
  getStudentIdsCalls = 0;
  lastCohortIdForStudents: string | undefined;
  shouldFailGetStudentIds = false;
  getStudentIdsError: unknown = { status: 500, error: { detail: 'Error al obtener alumnos.' } };

  /** Sequence shared with the service stub, so call order can be asserted. */
  callOrder: string[] = [];

  publishCalls = 0;
  lastPublishDesafioId: string | undefined;
  lastPublishRequest: PublishDesafioRequest | undefined;
  publishResponse: PublishDesafioResponse = { eventId: 'event-1', notifiedCount: 2 };
  shouldFailPublish = false;
  publishError: unknown = new ApiError(
    {
      type: 'https://api.example.com/errors/validation',
      title: 'Solicitud inválida',
      status: 400,
      detail: 'No se pudo publicar el desafío.',
      instance: '/api/notifications/docente/desafios/test-challenge-id/publish',
      requestId: 'req-1',
    },
    'validation',
  );

  getValidatedActiveStudentIds(cohortId: string): Observable<string[]> {
    this.getStudentIdsCalls += 1;
    this.lastCohortIdForStudents = cohortId;
    this.callOrder.push('roster');
    if (this.shouldFailGetStudentIds) {
      return throwError(() => this.getStudentIdsError);
    }
    return of(this.studentIdsToReturn);
  }

  publish(desafioId: string, request: PublishDesafioRequest): Observable<PublishDesafioResponse> {
    this.publishCalls += 1;
    this.lastPublishDesafioId = desafioId;
    this.lastPublishRequest = request;
    this.callOrder.push('notify');
    if (this.shouldFailPublish) {
      return throwError(() => this.publishError);
    }
    return of(this.publishResponse);
  }
}

class AuthServiceStub {
  readonly currentUser = signal<{
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
  } | null>({
    id: 'docente-1',
    email: 'docente@test.com',
    firstName: 'Doc',
    lastName: 'Ente',
    role: 'teacher',
  });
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
  let coursesServiceStub: CoursesServiceStub;
  let desafioPublishServiceStub: DesafioPublishServiceStub;
  let authServiceStub: AuthServiceStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    routerStub = new RouterStub();
    coursesServiceStub = new CoursesServiceStub();
    desafioPublishServiceStub = new DesafioPublishServiceStub();
    authServiceStub = new AuthServiceStub();

    const callOrder: string[] = [];
    serviceStub.callOrder = callOrder;
    desafioPublishServiceStub.callOrder = callOrder;

    await TestBed.configureTestingModule({
      imports: [ChallengeDetailPageComponent],
      providers: [
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: routerStub },
        { provide: CoursesService, useValue: coursesServiceStub },
        { provide: DesafioPublishService, useValue: desafioPublishServiceStub },
        { provide: AuthService, useValue: authServiceStub },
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
    expect(component.mandatory()).toBe(true);
    expect(component.retries()).toBe('2');
    expect(component.approvalThreshold()).toBe('70');
    expect(component.baseVersion()).toBe(1);
    expect(component.isFormInitialized()).toBe(true);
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
    component.deadline.set('2026-11-01T09:00');
    component.onSubmit();

    expect(serviceStub.lastUpdatePayload?.dueDate).toBe('2026-11-01T09:00');
  });

  it('navigates back to /challenges when clicking goBack()', () => {
    component.goBack();
    expect(routerStub.lastNavigatedCommands).toEqual(['/challenges']);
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
      'Los reintentos deben ser un número entero mayor o igual a 0.',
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
    component.mandatory.set(true);
    component.retries.set('3');
    component.approvalThreshold.set('80');

    component.onSubmit();

    expect(serviceStub.updateCalls).toBe(1);
    expect(serviceStub.lastUpdateId).toBe('test-challenge-id');
    expect(serviceStub.lastUpdatePayload).toEqual({
      title: 'Introducción a Algoritmos v2',
      description: 'Resolver ejercicios de ordenamiento actualizados',
      difficulty: 'ADVANCED',
      mandatory: true,
      retries: 3,
      approvalThreshold: 80,
      dueDate: null,
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS },
      baseVersion: 1,
    });

    expect(component.isSubmitting()).toBe(false);
    expect(component.successMessage()).toBe('Los cambios se guardaron exitosamente.');
    expect(component.errorMessage()).toBeNull();
    expect(component.baseVersion()).toBe(2);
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
    expect(component.errorMessage()).toContain('Recargá la página y volvé a intentar');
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

  describe('Publicar desafío', () => {
    function setValidPublishInputs(): void {
      component.selectedCohortId.set('cohort-1');
      component.dueDate.set('2026-10-05T10:00');
    }

    it('renders the publish section only when the challenge status is DRAFT', () => {
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('section[data-form-view="publish"]')).not.toBeNull();

      serviceStub.catalogValue.set({
        id: 'test-challenge-id',
        status: 'PUBLISHED',
        currentVersion: 1,
        type: 'PRACTICAL',
      });
      fixture.detectChanges();

      expect(root.querySelector('section[data-form-view="publish"]')).toBeNull();
    });

    it('gates canPublish() on cohort selection and due date', () => {
      expect(component.canPublish()).toBe(false);

      component.selectedCohortId.set('cohort-1');
      expect(component.canPublish()).toBe(false);

      component.dueDate.set('2026-10-05T10:00');
      expect(component.canPublish()).toBe(true);
    });

    it('blocks publish and shows an inline message when the cohort has zero validated students, without calling publish', () => {
      setValidPublishInputs();
      desafioPublishServiceStub.studentIdsToReturn = [];

      component.onPublishChallenge();

      expect(desafioPublishServiceStub.getStudentIdsCalls).toBe(1);
      expect(desafioPublishServiceStub.publishCalls).toBe(0);
      expect(serviceStub.updateStatusCalls).toBe(0);
      expect(component.publishError()).toBe(
        'La comisión elegida no tiene alumnos validados para notificar.',
      );
      expect(component.publishing()).toBe(false);
    });

    it('publishes successfully: flips the status before notifying and shows notifiedCount', () => {
      setValidPublishInputs();
      desafioPublishServiceStub.publishResponse = { eventId: 'event-9', notifiedCount: 2 };

      component.onPublishChallenge();

      // The notification runs only after the challenge is already published.
      expect(serviceStub.callOrder).toEqual(['roster', 'status', 'notify']);
      expect(desafioPublishServiceStub.publishCalls).toBe(1);
      expect(desafioPublishServiceStub.lastPublishDesafioId).toBe('test-challenge-id');
      expect(desafioPublishServiceStub.lastPublishRequest).toEqual({
        docenteId: 'docente-1',
        comisionId: 'cohort-1',
        title: 'Desafío de Algoritmos',
        dueDate: new Date('2026-10-05T10:00').toISOString(),
        studentUserIds: ['student-1', 'student-2'],
      });

      expect(serviceStub.updateStatusCalls).toBe(1);
      expect(serviceStub.lastUpdateStatusId).toBe('test-challenge-id');
      expect(serviceStub.lastUpdateStatus).toBe('PUBLISHED');

      expect(component.publishSuccessMessage()).toContain('2');
      expect(component.publishing()).toBe(false);
      expect(component.publishError()).toBeNull();
      expect(component.notifyError()).toBeNull();
      expect(component.pendingNotification()).toBeNull();
    });

    it("sends the staged message's sanitizedText, never composedBody, as customNotificationText", () => {
      setValidPublishInputs();
      component.stagedMessage.set({
        title: 'Desafío de Algoritmos',
        dueDate: '2026-10-05T10:00',
        customText: '<b>Dale</b> para adelante',
        sanitizedText: 'Dale para adelante',
        composedBody: 'Desafío de Algoritmos — Dale para adelante (Vence: 05/10/2026 10:00)',
      });

      component.onPublishChallenge();

      expect(desafioPublishServiceStub.lastPublishRequest?.customNotificationText).toBe(
        'Dale para adelante',
      );
    });

    it('surfaces the failing notification without undoing the published status, and the retry only re-notifies', () => {
      setValidPublishInputs();
      desafioPublishServiceStub.shouldFailPublish = true;

      component.onPublishChallenge();

      expect(serviceStub.updateStatusCalls).toBe(1);
      expect(serviceStub.lastUpdateStatus).toBe('PUBLISHED');
      expect(component.publishError()).toBeNull();
      expect(component.notifyError()).toBe('No se pudo publicar el desafío.');
      expect(component.pendingNotification()).not.toBeNull();
      expect(component.publishButtonLabelKey()).toBe('challengeForm.retryNotification');
      expect(component.canTriggerPublish()).toBe(true);
      expect(component.publishing()).toBe(false);

      desafioPublishServiceStub.shouldFailPublish = false;
      component.onPublishChallenge();

      expect(desafioPublishServiceStub.publishCalls).toBe(2);
      expect(serviceStub.updateStatusCalls).toBe(1);
      expect(component.pendingNotification()).toBeNull();
      expect(component.notifyError()).toBeNull();
      expect(component.publishSuccessMessage()).toContain('2');
    });

    it('does not notify the cohort when the status flip fails', () => {
      setValidPublishInputs();
      serviceStub.shouldFailUpdateStatus = true;

      component.onPublishChallenge();

      expect(desafioPublishServiceStub.publishCalls).toBe(0);
      expect(component.publishError()).toBe('No se pudo actualizar el estado.');
      expect(component.notifyError()).toBeNull();
      expect(component.pendingNotification()).toBeNull();
      expect(component.publishing()).toBe(false);
    });

    it('keeps the publish section and the retry button when the notification fails after the status flipped', () => {
      setValidPublishInputs();
      desafioPublishServiceStub.shouldFailPublish = true;
      component.onPublishChallenge();

      serviceStub.catalogValue.set({
        id: 'test-challenge-id',
        status: 'PUBLISHED',
        currentVersion: 1,
        type: 'PRACTICAL',
      });
      fixture.detectChanges();

      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('section[data-form-view="publish"]')).not.toBeNull();
      expect(root.textContent).toContain('Reintentar notificación');
      expect(root.textContent).toContain('Desafío publicado, pero no se notificó a los alumnos');
    });
  });
});
