import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, CreateChallengeRequest } from '../../types/challenge-response';
import { ChallengeCreateModalComponent } from './challenge-create-modal.component';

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

class ChallengesServiceStub {
  lastPayload: CreateChallengeRequest | undefined;
  callCount = 0;
  result: Challenge = mockCreatedChallenge;

  createChallenge(payload: CreateChallengeRequest): Observable<Challenge> {
    this.callCount += 1;
    this.lastPayload = payload;
    return of(this.result);
  }
}

class RouterStub {
  readonly navigations: { commands: unknown[]; extras?: unknown }[] = [];

  navigate(commands: unknown[], extras?: unknown): Promise<boolean> {
    this.navigations.push({ commands, extras });
    return Promise.resolve(true);
  }
}

describe('ChallengeCreateModalComponent', () => {
  let component: ChallengeCreateModalComponent;
  let fixture: ComponentFixture<ChallengeCreateModalComponent>;
  let serviceStub: ChallengesServiceStub;
  let routerStub: RouterStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    routerStub = new RouterStub();

    await TestBed.configureTestingModule({
      imports: [ChallengeCreateModalComponent],
      providers: [
        { provide: ChallengesService, useValue: serviceStub },
        { provide: Router, useValue: routerStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeCreateModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('initializes with default values and open true', () => {
    expect(component.open()).toBe(true);
    expect(component.type()).toBe('PRACTICAL');
    expect(component.difficulty()).toBe('MEDIUM');
    expect(component.mandatory()).toBe(true);
    expect(component.retries()).toBe('2');
    expect(component.approvalThreshold()).toBe('70');
  });

  it('validates required title before submitting', () => {
    component.title.set('');
    component.onSubmit();

    expect(component.titleError()).toBe('El título es requerido y no puede estar vacío.');
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates title max length of 100 characters', () => {
    component.title.set('A'.repeat(101));
    component.onSubmit();

    expect(component.titleError()).toBe('El título no puede superar los 100 caracteres.');
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates description max length of 100 characters', () => {
    component.title.set('Algoritmos');
    component.description.set('B'.repeat(101));
    component.onSubmit();

    expect(component.descriptionError()).toBe(
      'La descripción no puede superar los 100 caracteres.',
    );
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates retries range between 0 and 3', () => {
    component.title.set('Algoritmos');
    component.retries.set('5');
    component.onSubmit();

    expect(component.retriesError()).toBe(
      'Los reintentos deben ser un número entero entre 0 y 3 inclusive.',
    );
    expect(serviceStub.callCount).toBe(0);
  });

  it('validates approval threshold range between 0 and 100', () => {
    component.title.set('Algoritmos');
    component.approvalThreshold.set('150');
    component.onSubmit();

    expect(component.approvalThresholdError()).toBe(
      'El porcentaje de aprobación debe ser un número entero entre 0 y 100.',
    );
    expect(serviceStub.callCount).toBe(0);
  });

  it('submits valid payload and emits created challenge', () => {
    let emittedChallenge: Challenge | undefined;
    component.created.subscribe(c => (emittedChallenge = c));

    component.title.set('Introducción a Algoritmos');
    component.description.set('Resolver ejercicios básicos');
    component.type.set('PRACTICAL');
    component.difficulty.set('MEDIUM');
    component.mandatory.set(true);
    component.retries.set('2');
    component.approvalThreshold.set('70');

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
    });
    expect(emittedChallenge).toEqual(mockCreatedChallenge);
    expect(component.open()).toBe(false);
  });

  it('resets and closes on onCancel', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));

    component.title.set('Borrador');
    component.onCancel();

    expect(cancelled).toBe(true);
    expect(component.open()).toBe(false);
    expect(component.title()).toBe('');
  });

  it('hands practical challenges over to the T05 authoring page', () => {
    component.title.set('Algoritmos');
    component.type.set('PRACTICAL');
    component.difficulty.set('MEDIUM');

    component.onSubmit();

    expect(serviceStub.callCount).toBe(1);
    expect(routerStub.navigations.length).toBe(1);
    expect(routerStub.navigations[0].commands).toEqual(['/challenges/practical/authoring']);
    expect(routerStub.navigations[0].extras).toEqual({
      queryParams: { challengeId: 'challenge-123', difficulty: 'MEDIUM' },
    });
  });

  it('keeps the theoretical flow untouched: no authoring hand-off', () => {
    serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
    component.title.set('Cuestionario de repaso');
    component.type.set('THEORETICAL');

    component.onSubmit();

    expect(serviceStub.callCount).toBe(1);
    expect(routerStub.navigations.length).toBe(0);
  });

  it('blocks keydown for keys other than 0, 1, 2, 3 in retries input', () => {
    let prevented = false;
    const event = {
      key: '5',
      ctrlKey: false,
      metaKey: false,
      target: null,
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as KeyboardEvent;

    component.onRetriesKeydown(event);

    expect(prevented).toBe(true);
  });

  it('allows keydown for valid retries digit (0, 1, 2, 3) when empty', () => {
    component.retries.set('');
    let prevented = false;
    const event = {
      key: '2',
      ctrlKey: false,
      metaKey: false,
      target: null,
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as KeyboardEvent;

    component.onRetriesKeydown(event);

    expect(prevented).toBe(false);
  });

  it('clamps retries input in onRetriesInput to maximum of 3', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '9';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onRetriesInput(event);

    expect(inputElement.value).toBe('3');
    expect(component.retries()).toBe('3');
  });

  it('clamps retries input in onRetriesInput to minimum of 0', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '-2';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onRetriesInput(event);

    expect(inputElement.value).toBe('0');
    expect(component.retries()).toBe('0');
  });

  it('prevents pasting invalid retries values in onRetriesPaste', () => {
    let prevented = false;
    const event = {
      clipboardData: {
        getData: () => '99',
      },
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as ClipboardEvent;

    component.onRetriesPaste(event);

    expect(prevented).toBe(true);
  });

  it('clamps approval threshold to 100 on input', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '150';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onApprovalThresholdInput(event);

    expect(inputElement.value).toBe('100');
    expect(component.approvalThreshold()).toBe('100');
  });

  it('clamps approval threshold to 0 on negative input', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '-10';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onApprovalThresholdInput(event);

    expect(inputElement.value).toBe('0');
    expect(component.approvalThreshold()).toBe('0');
  });

  it('clamps approval threshold to 0 when negative value like -1058 is input', () => {
    const inputElement = document.createElement('input');
    inputElement.value = '-1058';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: inputElement });

    component.onApprovalThresholdInput(event);

    expect(inputElement.value).toBe('0');
    expect(component.approvalThreshold()).toBe('0');
  });

  it('blocks keydown in approval threshold for non-digit keys', () => {
    let prevented = false;
    const event = {
      key: '-',
      ctrlKey: false,
      metaKey: false,
      target: null,
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as KeyboardEvent;

    component.onApprovalThresholdKeydown(event);

    expect(prevented).toBe(true);
  });

  it('blocks keydown in approval threshold when resulting number exceeds 100', () => {
    let prevented = false;
    const inputElement = document.createElement('input');
    inputElement.value = '10';
    inputElement.selectionStart = 2;
    inputElement.selectionEnd = 2;

    const event = {
      key: '5',
      ctrlKey: false,
      metaKey: false,
      target: inputElement,
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as KeyboardEvent;

    component.onApprovalThresholdKeydown(event);

    expect(prevented).toBe(true);
  });

  it('allows keydown in approval threshold when resulting number is within [0, 100]', () => {
    let prevented = false;
    const inputElement = document.createElement('input');
    inputElement.value = '7';
    inputElement.selectionStart = 1;
    inputElement.selectionEnd = 1;

    const event = {
      key: '5',
      ctrlKey: false,
      metaKey: false,
      target: inputElement,
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as KeyboardEvent;

    component.onApprovalThresholdKeydown(event);

    expect(prevented).toBe(false);
  });

  it('prevents pasting invalid approval threshold in onApprovalThresholdPaste', () => {
    let prevented = false;
    const event = {
      clipboardData: {
        getData: () => '250',
      },
      preventDefault: () => {
        prevented = true;
      },
    } as unknown as ClipboardEvent;

    component.onApprovalThresholdPaste(event);

    expect(prevented).toBe(true);
  });
});
