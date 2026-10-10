import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeStatus } from '../../types/challenge-response';
import { ChallengeDeleteModalComponent } from './challenge-delete-modal.component';

const mockArchivedChallenge: Challenge = {
  id: 'challenge-123',
  authorId: 'author-1',
  type: 'PRACTICAL',
  status: 'ARCHIVED',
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

class ChallengesServiceStub {
  lastId: string | undefined;
  lastStatus: ChallengeStatus | undefined;
  callCount = 0;
  shouldFail = false;
  failureError: unknown = { error: { detail: 'Error al archivar desafío en el servidor.' } };

  updateChallengeStatus(id: string, status: ChallengeStatus): Observable<Challenge> {
    this.callCount += 1;
    this.lastId = id;
    this.lastStatus = status;

    if (this.shouldFail) {
      return throwError(() => this.failureError);
    }
    return of({ ...mockArchivedChallenge, id, status });
  }
}

describe('ChallengeDeleteModalComponent', () => {
  let component: ChallengeDeleteModalComponent;
  let fixture: ComponentFixture<ChallengeDeleteModalComponent>;
  let serviceStub: ChallengesServiceStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();

    await TestBed.configureTestingModule({
      imports: [ChallengeDeleteModalComponent],
      providers: [{ provide: ChallengesService, useValue: serviceStub }, provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeDeleteModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('challengeId', 'challenge-123');
    fixture.componentRef.setInput('challengeTitle', 'Introducción a Algoritmos');
    fixture.detectChanges();
  });

  it('initializes with inputs and default state', () => {
    expect(component.open()).toBe(true);
    expect(component.challengeId()).toBe('challenge-123');
    expect(component.challengeTitle()).toBe('Introducción a Algoritmos');
    expect(component.isDeleting()).toBe(false);
    expect(component.errorMessage()).toBeNull();
  });

  it('emits cancelled and closes on onCancel', () => {
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => {
      cancelledEmitted = true;
    });

    component.onCancel();

    expect(cancelledEmitted).toBe(true);
    expect(component.open()).toBe(false);
    expect(component.errorMessage()).toBeNull();
  });

  it('prevents onCancel while deletion is in progress', () => {
    let cancelledEmitted = false;
    component.cancelled.subscribe(() => {
      cancelledEmitted = true;
    });

    component.isDeleting.set(true);
    component.onCancel();

    expect(cancelledEmitted).toBe(false);
    expect(component.open()).toBe(true);
  });

  it('sets error if challengeId is empty when onConfirm is called', () => {
    fixture.componentRef.setInput('challengeId', '');
    fixture.detectChanges();

    component.onConfirm();

    expect(component.errorMessage()).toBe('Identificador de desafío no válido.');
    expect(serviceStub.callCount).toBe(0);
    expect(component.open()).toBe(true);
  });

  it('calls updateChallengeStatus with ARCHIVED and emits on success', () => {
    let confirmedEmitted = false;
    let deletedResult: Challenge | undefined;

    component.confirmed.subscribe(() => {
      confirmedEmitted = true;
    });
    component.deleted.subscribe(res => {
      deletedResult = res;
    });

    component.onConfirm();

    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastId).toBe('challenge-123');
    expect(serviceStub.lastStatus).toBe('ARCHIVED');
    expect(component.isDeleting()).toBe(false);
    expect(component.errorMessage()).toBeNull();
    expect(component.open()).toBe(false);
    expect(confirmedEmitted).toBe(true);
    expect(deletedResult?.status).toBe('ARCHIVED');
    expect(deletedResult?.id).toBe('challenge-123');
  });

  it('handles error response and sets errorMessage', () => {
    serviceStub.shouldFail = true;
    serviceStub.failureError = {
      error: { detail: 'No se puede archivar un desafío con entregas activas.' },
    };

    let confirmedEmitted = false;
    component.confirmed.subscribe(() => {
      confirmedEmitted = true;
    });

    component.onConfirm();

    expect(serviceStub.callCount).toBe(1);
    expect(component.isDeleting()).toBe(false);
    expect(component.open()).toBe(true);
    expect(confirmedEmitted).toBe(false);
    expect(component.errorMessage()).toBe('No se puede archivar un desafío con entregas activas.');
  });

  it('handles fallback error message when error detail is missing', () => {
    serviceStub.shouldFail = true;
    serviceStub.failureError = {};

    component.onConfirm();

    expect(serviceStub.callCount).toBe(1);
    expect(component.isDeleting()).toBe(false);
    expect(component.errorMessage()).toBe(
      'Ocurrió un error al intentar eliminar el desafío. Por favor, reintentá.',
    );
  });
});
