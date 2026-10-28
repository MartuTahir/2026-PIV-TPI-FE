import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { GenericItemIcon } from '@2026-p4-fe/ui';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { GoalStudentView } from '../../data-access/course-goals-student.models';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GoalSummary } from '../../data-access/course-goals-student.models';
import { GoalStudentCardComponent } from './goal-student-card.component';

describe('GoalStudentCardComponent', () => {
  let fixture: ComponentFixture<GoalStudentCardComponent>;
  const detail = signal<Pick<GoalStudentView, 'goalId' | 'rewardItem'> | undefined>(undefined);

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
    detail.set(undefined);
    await TestBed.configureTestingModule({
      imports: [GoalStudentCardComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: CourseGoalsStudentService,
          useValue: { get: () => ({ value: detail, hasValue: () => detail() !== undefined }) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalStudentCardComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.componentRef.setInput('goal', goal);
    fixture.detectChanges();
  });

  it('shows the confirmed progress and time left, not the contributors', () => {
    const text = native().textContent ?? '';
    expect(text).toContain('Escudo para el parcial');
    expect(text).toContain('400 / 1.000 monedas');
    expect(text).toContain('Faltan 600 monedas');
    expect(text).toContain('40 %');
    expect(text).not.toContain('aportantes');
    expect(text).toContain('quedan 3 días');
  });

  it('uses the local chest without inventing a reward when summary data is absent', () => {
    expect(native().querySelector('.reward-name')?.textContent).toContain('Recompensa de la meta');
    expect(native().querySelector('.reward-description')).toBeNull();
    expect(fixture.componentInstance.rewardKind()).toBe('chest');
  });

  it('uses the supplied item name, description and Marketplace sprite', () => {
    fixture.componentRef.setInput('goal', {
      ...goal,
      rewardItem: {
        itemType: 'SHIELD',
        customName: 'Escudo del Estudiante',
        customDescription: 'Una recompensa del curso.',
      },
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.rewardKind()).toBe('shield');
    expect(native().querySelector('.reward-name')?.textContent).toContain('Escudo del Estudiante');
    expect(native().querySelector('.reward-description')?.textContent).toContain(
      'Una recompensa del curso.',
    );
  });

  it('renders only the benefit matching the goal type', () => {
    fixture.componentRef.setInput('goal', {
      ...goal,
      benefitType: 'EXTERNAL',
      externalBenefit: { title: 'Taller del curso', description: 'Actividad grupal' },
      rewardItem: { customName: 'No mostrar' },
    });
    fixture.detectChanges();
    expect(native().querySelector('.reward-name')?.textContent).toContain('Taller del curso');
    expect(native().querySelector('.reward-description')?.textContent).toContain(
      'Actividad grupal',
    );
    expect(native().textContent).not.toContain('No mostrar');
  });

  it('never shows a negative amount remaining when the goal is exceeded', () => {
    fixture.componentRef.setInput('goal', { ...goal, confirmedAmount: 1200, progressPercent: 120 });
    fixture.detectChanges();
    expect(native().querySelector('.remaining-coins')?.textContent?.trim()).toBe(
      'Faltan 0 monedas',
    );
  });
  it('loads the reward omitted by the list and uses the exact source offer from the shop', () => {
    detail.set({
      goalId: 42,
      rewardItem: { sourceOfferId: 17, itemType: 'BOOST_XP', customName: 'Nombre anterior' },
    });
    fixture.componentRef.setInput('offers', [
      {
        id: 17,
        courseId: 'COURSE_PROG4_2026',
        templateId: 'xp',
        itemType: 'BOOST_XP',
        name: 'Pócima XP de la tienda',
        description: 'El mismo ítem.',
        coinPrice: 100,
        limitedStock: false,
        iconShape: 3,
        iconVariant: 'default',
      },
      { id: 18, name: 'Otro ítem con el mismo tipo', itemType: 'BOOST_XP' },
    ]);
    fixture.detectChanges();
    expect(native().querySelector('.reward-name')?.textContent).toContain('Pócima XP de la tienda');
    const icon = fixture.debugElement.query(By.directive(GenericItemIcon))
      .componentInstance as GenericItemIcon;
    expect(icon.kind()).toBe('xp-boost');
    expect(icon.tier()).toBe(3);
    expect(icon.variant()).toBe('default');
  });

  it('keeps the reward snapshot if the source offer is no longer in the shop', () => {
    detail.set({
      goalId: 42,
      rewardItem: {
        sourceOfferId: 17,
        itemType: 'LIFE',
        customName: 'Vida del curso',
        iconShape: 2,
        iconVariant: 'default',
      },
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.rewardKind()).toBe('heart');
    expect(fixture.componentInstance.rewardIcon().shape).toBe(2);
    expect(native().querySelector('.reward-name')?.textContent).toContain('Vida del curso');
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
    expect(links[0].getAttribute('href')).toBe('/courses/COURSE_PROG4_2026/market/goals/42');
    expect(links[0].getAttribute('aria-label')).toBe('Ver la meta Escudo para el parcial');
  });

  describe('a goal that is not open (Task-11815)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // Before `goal` closes (2026-12-01).
      vi.setSystemTime(new Date(Date.UTC(2026, 10, 15, 12, 0, 0)));
    });

    afterEach(() => vi.useRealTimers());

    function show(patch: Partial<GoalSummary>): string {
      fixture.componentRef.setInput('goal', { ...goal, remainingSeconds: 0, ...patch });
      fixture.detectChanges();
      return native().textContent ?? '';
    }

    it('shows the closing date without time left once that date has passed', () => {
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 5, 12, 0, 0)));
      const text = show({ status: 'FUNDED' });
      expect(text).toContain('Cerró el');
      expect(text).toContain('Cumplida');
      expect(text).not.toContain('quedan');
    });

    it('does not invent a closing date for a cancelled goal whose date has not come', () => {
      const text = show({ status: 'CANCELLED' });
      expect(text).toContain('Se canceló antes del cierre');
      expect(text).not.toContain('Cerró el');
    });

    it('does not invent a closing date for a funded goal that ended before its date', () => {
      const text = show({ status: 'FUNDED' });
      expect(text).toContain('Terminó antes del cierre');
      expect(text).not.toContain('Cerró el');
    });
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

  it('keeps the full title available for long names', () => {
    const longTitle = 'Escudo para el parcial '.repeat(12).trim();
    fixture.componentRef.setInput('goal', { ...goal, title: longTitle });
    fixture.detectChanges();

    expect(native().querySelector('.goal-title')?.textContent.trim()).toBe(longTitle);
    expect(native().querySelector('[role="tooltip"]')).toBeNull();
  });
});
