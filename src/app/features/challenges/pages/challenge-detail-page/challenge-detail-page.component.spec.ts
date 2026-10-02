import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ChallengesService } from '../../data-access/challenges.service';
import {
  Challenge,
  ChallengeResponse,
  ChallengeVersion,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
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

  readonly items = {
    value: signal<ChallengeResponse | undefined>(undefined),
    isLoading: signal(false),
    error: signal<unknown>(null),
    reload: () => {
      this.reloadCalls += 1;
    },
  } as unknown as HttpResourceRef<ChallengeResponse | undefined>;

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

    await TestBed.configureTestingModule({
      imports: [ChallengeDetailPageComponent],
      providers: [
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: routerStub },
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
    const headerParagraph = root.querySelector('header p');
    expect(headerParagraph?.textContent).toContain('Desafío: Desafío de Algoritmos');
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

  it('navigates back to /challenges when clicking goBack()', () => {
    component.goBack();
    expect(routerStub.lastNavigatedCommands).toEqual(['/challenges']);
  });

  it('validates empty title before submitting changes', () => {
    component.title.set('');
    component.onSubmit();

    expect(component.titleError()).toBe('El título es requerido y no puede estar vacío.');
    expect(serviceStub.updateCalls).toBe(0);
  });

  it('validates retries outside valid range [0, 3]', () => {
    component.retries.set('9');
    component.onSubmit();

    expect(component.retriesError()).toBe(
      'Los reintentos deben ser un número entero entre 0 y 3 inclusive.',
    );
    expect(serviceStub.updateCalls).toBe(0);
  });

  it('validates approval threshold outside valid range [0, 100]', () => {
    component.approvalThreshold.set('120');
    component.onSubmit();

    expect(component.approvalThresholdError()).toBe(
      'El puntaje debe ser un número entero entre 0 y 100 inclusive.',
    );
    expect(serviceStub.updateCalls).toBe(0);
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
      baseVersion: 1,
    });

    expect(component.isSubmitting()).toBe(false);
    expect(component.successMessage()).toBe('Los cambios se guardaron exitosamente.');
    expect(component.errorMessage()).toBeNull();
    expect(component.baseVersion()).toBe(2);
  });

  it('handles 409 conflict error properly', () => {
    serviceStub.shouldFailUpdate = true;
    serviceStub.updateError = {
      status: 409,
      error: { detail: 'The request conflicts with the current resource state.' },
    };

    component.onSubmit();

    expect(serviceStub.updateCalls).toBe(1);
    expect(component.isSubmitting()).toBe(false);
    expect(component.errorMessage()).toContain(
      'Conflicto de edición: la versión base no coincide con la versión vigente',
    );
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
});
