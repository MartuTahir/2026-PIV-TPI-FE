import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GoalStudentView } from '../../data-access/course-goals-student.models';
import { GoalContributionConfirmComponent } from './goal-contribution-confirm.component';

const goal: GoalStudentView = {
  goalId: 7,
  title: 'Escudo para el parcial',
  status: 'OPEN',
  benefitType: 'ITEM',
  contributionMode: 'FREE',
  onFailure: 'REFUND',
  targetAmount: 1000,
  confirmedAmount: 400,
  progressPercent: 40,
  contributorsCount: 3,
  closesAt: '2026-11-20T12:00:00',
  remainingSeconds: 7200,
  myContribution: { confirmedAmount: 0, pendingAmount: 0, status: null, remainingAllowance: 200 },
};

describe('GoalContributionConfirmComponent', () => {
  let fixture: ComponentFixture<GoalContributionConfirmComponent>;
  let confirmed: Mock<(value: number) => void>;
  let cancelled: Mock<() => void>;

  const dialog = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]');
  const buttons = (): HTMLButtonElement[] =>
    Array.from(dialog()?.querySelectorAll<HTMLButtonElement>('generic-button button') ?? []);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalContributionConfirmComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalContributionConfirmComponent);
    confirmed = vi.fn<(value: number) => void>();
    cancelled = vi.fn<() => void>();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentRef.setInput('goal', goal);
    fixture.componentRef.setInput('amount', 120);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('is an alert dialog named after the action', () => {
    expect(dialog()).not.toBeNull();
    expect(dialog()?.getAttribute('aria-modal')).toBe('true');
    expect(dialog()?.textContent).toContain('Confirmar aporte');
  });

  it('states the amount, that it may cost less and that it cannot be withdrawn', () => {
    const text = dialog()?.textContent ?? '';
    expect(text).toContain(
      'Vas a aportar 120 monedas. Podés terminar pagando menos si otro alumno completa la meta antes.',
    );
    expect(text).toContain('Los aportes no se pueden retirar.');
    expect(text).not.toContain('perdés estas monedas');
  });

  it('warns about the loss with the closing date on a forfeit goal (BDD 1)', () => {
    fixture.componentRef.setInput('goal', { ...goal, onFailure: 'FORFEIT' });
    fixture.detectChanges();
    const text = dialog()?.textContent ?? '';
    expect(text).toContain('Si la meta no se completa antes del');
    expect(text).toContain('2026');
    expect(text).toContain('perdés estas monedas.');
  });

  it('emits the amount only when the student confirms', () => {
    const [cancel, accept] = buttons();
    expect(accept.textContent).toContain('Aportar 120 monedas');
    accept.click();
    fixture.detectChanges();
    expect(confirmed).toHaveBeenCalledExactlyOnceWith(120);
    expect(cancel).toBeDefined();
    expect(dialog()).toBeNull();
  });

  it('cancels without confirming', () => {
    buttons()[0].click();
    fixture.detectChanges();
    expect(cancelled).toHaveBeenCalledOnce();
    expect(confirmed).not.toHaveBeenCalled();
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
