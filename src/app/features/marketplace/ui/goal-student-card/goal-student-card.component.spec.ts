import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GoalSummary } from '../../data-access/course-goals-student.models';
import { GoalStudentCardComponent } from './goal-student-card.component';

describe('GoalStudentCardComponent', () => {
  let fixture: ComponentFixture<GoalStudentCardComponent>;

  const goal: GoalSummary = {
    goalId: 42,
    title: 'Escudo para el parcial',
    status: 'OPEN',
    benefitType: 'ITEM',
    contributionMode: 'FREE',
    targetAmount: 1000,
    confirmedAmount: 400,
    progressPercent: 40,
    contributorsCount: 4,
    closesAt: '2026-12-01T23:59:59',
    remainingSeconds: 3 * 86400,
  };

  const native = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalStudentCardComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalStudentCardComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.componentRef.setInput('goal', goal);
    fixture.detectChanges();
  });

  it('shows the confirmed progress and time left, not the contributors', () => {
    const text = native().textContent ?? '';
    expect(text).toContain('Escudo para el parcial');
    expect(text).toContain('400 de 1.000 monedas');
    expect(text).toContain('40%');
    expect(text).not.toContain('aportantes');
    expect(text).toContain('quedan 3 días');
  });

  it('labels the status in words, not only by color', () => {
    expect(native().textContent).toContain('Abierta');
  });

  it('hides the own contribution while the list does not send it (H1)', () => {
    const text = native().textContent ?? '';
    expect(text).not.toContain('Tu aporte');
    expect(text).not.toContain('Sin aportes');
  });

  it('shows the own contribution when it is known', () => {
    fixture.componentRef.setInput('myContribution', {
      confirmedAmount: 150,
      pendingAmount: 20,
      status: 'INCREASE_REQUESTED',
      remainingAllowance: 0,
    });
    fixture.detectChanges();
    expect(native().textContent).toContain('Tu aporte: 150 monedas (20 en proceso)');
  });

  it('has a single link to the detail, named after the goal', () => {
    const links = native().querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/marketplace/course/COURSE_PROG4_2026/goals/42');
    expect(links[0].getAttribute('aria-label')).toBe('Ver la meta Escudo para el parcial');
  });

  it('shows the closing date without time left once the goal is not open', () => {
    fixture.componentRef.setInput('goal', { ...goal, status: 'FUNDED', remainingSeconds: 0 });
    fixture.detectChanges();
    const text = native().textContent ?? '';
    expect(text).toContain('Cerró el');
    expect(text).toContain('Cumplida');
    expect(text).not.toContain('quedan');
  });

  it('never renders other students or their amounts (D16)', () => {
    expect(native().querySelector('table, generic-table')).toBeNull();
  });

  it('exposes the progress as a named progressbar with its values (Taiga #9570)', () => {
    const bar = native().querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('40');
    expect(bar?.getAttribute('aria-valuemin')).toBe('0');
    expect(bar?.getAttribute('aria-valuemax')).toBe('100');
    expect(bar?.getAttribute('aria-valuetext')).toBe('400 de 1.000 monedas (40%)');
    expect(bar?.getAttribute('aria-label')).toBe('Progreso de la meta');
  });

  it('keeps the full title reachable when a long one is cut on screen', () => {
    const longTitle = 'Escudo para el parcial '.repeat(12).trim();
    fixture.componentRef.setInput('goal', { ...goal, title: longTitle });
    fixture.detectChanges();

    expect(native().querySelector('.goal-title')?.textContent.trim()).toBe(longTitle);

    native()
      .querySelector('generic-tooltip')
      ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    fixture.detectChanges();
    expect(native().querySelector('[role="tooltip"]')?.textContent.trim()).toBe(longTitle);
  });
});
