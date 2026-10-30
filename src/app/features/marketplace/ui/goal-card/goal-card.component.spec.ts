import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GoalSummary } from '../../data-access/course-goals-manage.models';
import { GoalCardComponent } from './goal-card.component';

/** A month before the mock goal closes: far from any closing warning. */
const NOW = new Date(Date.UTC(2026, 10, 1, 12, 0, 0));

describe('GoalCardComponent', () => {
  let component: GoalCardComponent;
  let fixture: ComponentFixture<GoalCardComponent>;

  const mockGoal: GoalSummary = {
    goalId: 42,
    title: 'Comprar proyector',
    status: 'OPEN',
    benefitType: 'ITEM',
    contributionMode: 'FREE',
    targetAmount: 1000,
    confirmedAmount: 400,
    progressPercent: 40,
    contributorsCount: 4,
    closesAt: '2026-12-01T23:59:59',
    remainingSeconds: 7200,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalCardComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.componentRef.setInput('goal', mockGoal);
    fixture.componentRef.setInput('now', NOW);
    fixture.detectChanges();
  });

  function badgeLabels(): string[] {
    const root = fixture.nativeElement as HTMLElement;
    return Array.from(root.querySelectorAll('generic-badge')).map(
      badge => badge.textContent?.trim() ?? '',
    );
  }

  function render(goal: Partial<GoalSummary>, now: Date = NOW): HTMLElement {
    fixture.componentRef.setInput('goal', { ...mockGoal, ...goal });
    fixture.componentRef.setInput('now', now);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders goal title and progress, with the thousands grouped', () => {
    const native = fixture.nativeElement as HTMLElement;
    expect(native.textContent).toContain('Comprar proyector');
    expect(native.textContent).toContain('40%');
    expect(native.querySelector('.coins-progress')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '400 / 1.000',
    );
  });

  it('clamps a long title to two lines and shows it whole only on the title', () => {
    const title = 'W'.repeat(150);
    const root = render({ title });
    const heading = root.querySelector<HTMLElement>('.goal-title');
    if (!heading) throw new Error('No goal title');

    expect(heading.textContent?.trim()).toBe(title);
    expect(heading.getAttribute('title')).toBe(title);
    expect(root.querySelector('.goal-title-link')?.hasAttribute('title')).toBe(false);
    // An unbroken title wraps first, so the clamp can cut it at the second line.
    const style = getComputedStyle(heading);
    expect(style.overflowWrap).toBe('anywhere');
    expect(style.overflow).toBe('hidden');
    // jsdom resolves the reserved `2lh` height to pixels, so the clamp is checked instead.
    expect(style.display).toBe('-webkit-box');
    expect(style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    expect(style.getPropertyValue('line-clamp')).toBe('2');
  });

  it('groups the thousands of the confirmed and target amounts (G11)', () => {
    fixture.componentRef.setInput('goal', {
      ...mockGoal,
      confirmedAmount: 123456789,
      targetAmount: 987654321,
    });
    fixture.detectChanges();

    const progress = (fixture.nativeElement as HTMLElement).querySelector('.coins-progress');
    expect(progress?.textContent?.replace(/\s+/g, ' ').trim()).toBe('123.456.789 / 987.654.321');
  });

  it('determines status tone correctly', () => {
    expect(component.statusTone()).toBe('primary');
  });

  function actionLabels(): string[] {
    const root = fixture.nativeElement as HTMLElement;
    return Array.from(root.querySelectorAll('button, a[genericButton]')).map(
      action => action.textContent?.trim() ?? '',
    );
  }

  function clickAction(label: string): void {
    const root = fixture.nativeElement as HTMLElement;
    Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === label)
      ?.click();
  }

  it('offers edit and cancel on an OPEN goal, and cancelling emits its id', () => {
    let cancelledId: number | null = null;
    component.cancelGoal.subscribe(id => (cancelledId = id));

    expect(actionLabels()).toEqual(expect.arrayContaining(['Editar', 'Cancelar meta']));
    expect(actionLabels()).not.toContain('Publicar meta');
    expect(actionLabels()).not.toContain('Descartar borrador');

    clickAction('Cancelar meta');
    expect(cancelledId).toBe(42);
  });

  it('offers publish, edit and discard on a DRAFT goal, and each emits its id', () => {
    fixture.componentRef.setInput('goal', { ...mockGoal, status: 'DRAFT' });
    fixture.detectChanges();
    let publishedId: number | null = null;
    let discardedId: number | null = null;
    component.publish.subscribe(id => (publishedId = id));
    component.discard.subscribe(id => (discardedId = id));

    expect(actionLabels()).toEqual(
      expect.arrayContaining(['Publicar meta', 'Editar', 'Descartar borrador']),
    );
    expect(actionLabels()).not.toContain('Cancelar meta');

    clickAction('Publicar meta');
    clickAction('Descartar borrador');
    expect(publishedId).toBe(42);
    expect(discardedId).toBe(42);
  });

  it('turns only the pressed action into its busy text while the card is busy', () => {
    fixture.componentRef.setInput('goal', { ...mockGoal, status: 'DRAFT' });
    fixture.detectChanges();

    clickAction('Publicar meta');
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    expect(actionLabels()).toContain('Publicando…');
    expect(actionLabels()).toContain('Descartar borrador');
    expect(actionLabels()).not.toContain('Publicar meta');

    fixture.componentRef.setInput('busy', false);
    fixture.detectChanges();

    expect(actionLabels()).toContain('Publicar meta');
    expect(actionLabels()).not.toContain('Publicando…');
  });

  it.each(['FUNDED', 'SETTLING', 'FAILED', 'CANCELLED', 'FORFEITING'] as const)(
    'offers no mutation on a %s goal',
    status => {
      fixture.componentRef.setInput('goal', { ...mockGoal, status });
      fixture.detectChanges();

      expect(actionLabels()).not.toContain('Editar');
      expect(actionLabels()).not.toContain('Cancelar meta');
      expect(actionLabels()).not.toContain('Publicar meta');
    },
  );

  function remainingText(): string | undefined {
    const root = fixture.nativeElement as HTMLElement;
    return root.querySelector('.deadline-remaining')?.textContent?.trim();
  }

  it('labels the contributors count with translated copy', () => {
    const root = fixture.nativeElement as HTMLElement;
    const contributors = root.querySelector('.contributors')?.textContent?.replace(/\s+/g, ' ');

    expect(contributors?.trim()).toBe('Aportantes: 4');
  });

  it('shows the closing date read as UTC, next to the time left on the given clock', () => {
    const expectedDate = new Date(Date.UTC(2026, 11, 1, 23, 59, 59)).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const native = fixture.nativeElement as HTMLElement;

    expect(native.textContent).toContain(expectedDate);
    expect(remainingText()).toBe('(quedan 30 días)');
  });

  it('says one day, not hours, between 24 and 48 hours before closing', () => {
    render({}, new Date(Date.UTC(2026, 10, 30, 21, 59, 59)));

    expect(remainingText()).toBe('(queda 1 día)');
  });

  describe('closing state of an OPEN goal (issue #11155)', () => {
    it('shows no closing badge while more than 24 hours remain', () => {
      expect(badgeLabels()).not.toContain('Cierra pronto');
      expect(badgeLabels()).not.toContain('Cierre en proceso');
    });

    it('flags a goal closing within 24 hours and keeps the countdown in hours', () => {
      render({}, new Date(Date.UTC(2026, 11, 1, 18, 0, 0)));

      expect(badgeLabels()).toContain('Cierra pronto');
      expect(remainingText()).toBe('(quedan 5 horas)');
    });

    it('uses the singular for the last full hour and says less than an hour below it', () => {
      render({}, new Date(Date.UTC(2026, 11, 1, 22, 44, 59)));
      expect(remainingText()).toBe('(queda 1 hora)');

      render({}, new Date(Date.UTC(2026, 11, 1, 23, 30, 0)));
      expect(remainingText()).toBe('(queda menos de 1 hora)');
    });

    it('flags an OPEN goal past its deadline as closing, without a countdown', () => {
      const native = render({ remainingSeconds: 0 }, new Date(Date.UTC(2026, 11, 2, 0, 30, 0)));

      expect(badgeLabels()).toContain('Cierre en proceso');
      expect(badgeLabels()).not.toContain('Cierra pronto');
      expect(native.querySelector('.deadline')?.textContent).not.toContain('queda');
      expect(remainingText()).toBeUndefined();
    });

    it('moves to the next state when the clock ticks, without a new goal', () => {
      render({}, new Date(Date.UTC(2026, 11, 1, 23, 0, 0)));
      expect(badgeLabels()).toContain('Cierra pronto');

      fixture.componentRef.setInput('now', new Date(Date.UTC(2026, 11, 2, 0, 0, 0)));
      fixture.detectChanges();
      expect(badgeLabels()).toContain('Cierre en proceso');
    });

    it.each(['DRAFT', 'SETTLING', 'FUNDED', 'FAILED', 'CANCELLED'] as const)(
      'shows no closing badge on a %s goal past its deadline',
      status => {
        render({ status }, new Date(Date.UTC(2026, 11, 2, 0, 30, 0)));

        expect(badgeLabels()).not.toContain('Cierre en proceso');
        expect(badgeLabels()).not.toContain('Cierra pronto');
      },
    );
  });

  describe('goal over its target (issue #11155)', () => {
    it('shows no over-target badge when the target is reached exactly', () => {
      render({ confirmedAmount: 1000, progressPercent: 100 });

      expect(badgeLabels()).not.toContain('Objetivo superado');
    });

    it('flags it and shows the real percentage on the label and the progress bar', () => {
      const native = render({ targetAmount: 200, confirmedAmount: 500, progressPercent: 100 });
      const progress = native.querySelector('[role="progressbar"]');

      expect(badgeLabels()).toContain('Objetivo superado');
      expect(native.querySelector('.percent')?.textContent?.trim()).toBe('250%');
      expect(progress?.getAttribute('aria-valuetext')).toBe('250%');
    });
  });

  it('renders generic-progress with accessible label and valueText (Finding 14)', () => {
    const root = fixture.nativeElement as HTMLElement;
    const progressEl = root.querySelector('[role="progressbar"]');
    expect(progressEl).toBeTruthy();
    expect(progressEl?.getAttribute('aria-label')).toBe('Progreso de la meta');
    expect(progressEl?.getAttribute('aria-valuetext')).toBe('40%');
  });
});
