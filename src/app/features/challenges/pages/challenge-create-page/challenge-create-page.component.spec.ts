import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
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

describe('ChallengeCreatePageComponent', () => {
  let component: ChallengeCreatePageComponent;
  let fixture: ComponentFixture<ChallengeCreatePageComponent>;
  const navigate = vi.fn<(commands: string[]) => Promise<boolean>>().mockResolvedValue(true);
  let serviceStub: ChallengesServiceStub;

  beforeEach(async () => {
    serviceStub = new ChallengesServiceStub();
    navigate.mockClear();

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

  it('initializes on basic information with defaults and no overlay', () => {
    expect(component.activeTab()).toBe('basic');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-modal, generic-drawer'),
    ).toBeNull();
    expect(component.type()).toBe('PRACTICAL');
    expect(component.difficulty()).toBe('MEDIUM');
    expect(component.mandatory()).toBe(true);
    expect(component.retries()).toBe('2');
    expect(component.approvalThreshold()).toBe('70');
  });

  it('has a tab per settings group and preserves values across tabs', async () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('[role="tab"]').length).toBe(8);
    expect(root.querySelector<HTMLElement>('[data-form-view="details"]')?.hidden).toBe(true);
    expect(root.querySelector('generic-disclosure')).toBeNull();
    component.title.set('Algoritmos');
    component.setTab('details');
    await fixture.whenStable();
    component.description.set('A description');
    component.deadline.set('2030-01-01T12:00');
    component.setTab('rewards');
    await fixture.whenStable();
    expect(root.querySelector<HTMLElement>('[data-settings-section="rewards"]')?.hidden).toBe(
      false,
    );
    expect(root.querySelector<HTMLElement>('[data-settings-section="items"]')?.hidden).toBe(true);
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, coins: 250 });
    component.setTab('basic');
    await fixture.whenStable();
    expect(component.title()).toBe('Algoritmos');
    expect(component.description()).toBe('A description');
    expect(component.settings().coins).toBe(250);
    component.onSubmit();
    expect(serviceStub.lastPayload?.dueDate).toBe('2030-01-01T12:00');
    expect(serviceStub.lastPayload?.settings?.coins).toBe(250);
  });

  it('opens the details tab and focuses an invalid description', async () => {
    component.title.set('Algoritmos');
    component.description.set('B'.repeat(101));
    component.onSubmit();
    await fixture.whenStable();
    expect(component.activeTab()).toBe('details');
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
      'textarea',
    );
    expect(document.activeElement).toBe(field);
    expect(serviceStub.callCount).toBe(0);
  });

  it('opens theoretical authoring for a theoretical challenge', () => {
    serviceStub.result = { ...mockCreatedChallenge, type: 'THEORETICAL' };
    component.title.set('Algoritmos');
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

  it('validates description max length of 100 characters', () => {
    component.title.set('Algoritmos');
    component.description.set('B'.repeat(101));
    component.onSubmit();

    expect(component.descriptionError()).toBe(
      'La descripción no puede superar los 100 caracteres.',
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
    component.title.set('Algoritmos');
    component.retries.set('5');
    component.onSubmit();

    expect(component.retriesError()).toBe('');
    expect(serviceStub.callCount).toBe(1);
    expect(serviceStub.lastPayload?.retries).toBe(5);
  });

  it('takes the threshold cap from the configured score scale', () => {
    component.title.set('Algoritmos');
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
    component.title.set('Algoritmos');
    component.settings.set({ ...CHALLENGE_SETTINGS_DEFAULTS, timeLimitMinutes: 99999 });
    await fixture.whenStable();

    component.onSubmit();
    await fixture.whenStable();
    expect(component.activeTab()).toBe('window');
    expect(serviceStub.callCount).toBe(0);
  });

  it('submits valid payload and opens the authoring page', () => {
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
      dueDate: null,
      settings: { ...CHALLENGE_SETTINGS_DEFAULTS },
    });
    expect(navigate).toHaveBeenCalledWith([
      '/challenges',
      'practical',
      'authoring',
      mockCreatedChallenge.id,
    ]);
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
});
