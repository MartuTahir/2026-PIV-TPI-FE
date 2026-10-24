import { Signal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import { GoalPageResponse } from '../../data-access/course-goals-manage.models';
import { GoalStatus, GoalSummary } from '../../data-access/course-goals-student.models';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseGoalsStudentPageComponent } from './course-goals-student-page.component';

function goal(goalId: number, status: GoalStatus, title = `Meta ${goalId}`): GoalSummary {
  return {
    goalId,
    title,
    status,
    benefitType: 'ITEM',
    contributionMode: 'FREE',
    targetAmount: 1000,
    confirmedAmount: 500,
    progressPercent: 50,
    contributorsCount: 5,
    closesAt: '2026-12-01T23:59:59',
    remainingSeconds: status === 'OPEN' ? 3600 : 0,
  };
}

function page(content: GoalSummary[]): GoalPageResponse {
  return {
    content,
    page: { size: 100, number: 0, totalElements: content.length, totalPages: 1 },
  };
}

describe('CourseGoalsStudentPageComponent', () => {
  let fixture: ComponentFixture<CourseGoalsStudentPageComponent>;
  let router: Router;

  const value = signal<GoalPageResponse | undefined>(undefined);
  const loading = signal(false);
  const hasValue = signal(true);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  const list = vi.fn();

  const native = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    value.set(
      page([
        goal(1, 'OPEN', 'Meta abierta'),
        goal(2, 'SETTLING', 'Meta cobrándose'),
        goal(3, 'FORFEITING', 'Meta cerrándose'),
        goal(4, 'FUNDED', 'Meta cumplida'),
        goal(5, 'FAILED', 'Meta fallida'),
        goal(6, 'CANCELLED', 'Meta cancelada'),
      ]),
    );
    loading.set(false);
    hasValue.set(true);
    error.set(undefined);
    reload.mockClear();
    list.mockReset().mockReturnValue({ value, isLoading: loading, hasValue, error, reload });
    try {
      localStorage.removeItem('tpi.view.marketplace.studentGoals');
    } catch {
      // Storage unavailable in this environment.
    }

    await TestBed.configureTestingModule({
      imports: [CourseGoalsStudentPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideMarketHeaderTesting(signal(undefined), vi.fn()),
        { provide: CourseGoalsStudentService, useValue: { list } },
        {
          provide: CourseMarketContextService,
          useValue: {
            courseName: (): Signal<string> => signal('Programación IV'),
            canSeeOwnInventory: signal(true),
            courseClosed: (): Signal<boolean> => signal(false),
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(CourseGoalsStudentPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_PROG4_2026');
    fixture.detectChanges();
  });

  it('asks the service for the goals of the course', () => {
    const courseId = list.mock.calls[0][0] as () => string;
    expect(courseId()).toBe('COURSE_PROG4_2026');
  });

  it('keeps open, settling and forfeiting goals under "Abierta"', () => {
    const text = native().textContent ?? '';
    expect(text).toContain('Metas del curso');
    expect(text).toContain('Meta abierta');
    expect(text).toContain('Meta cobrándose');
    expect(text).toContain('Meta cerrándose');
    expect(text).not.toContain('Meta cumplida');
    expect(native().querySelectorAll('app-goal-student-card')).toHaveLength(3);
  });

  it('shows funded, failed and cancelled goals under "Terminadas"', () => {
    fixture.componentInstance.setStatus('finished');
    fixture.detectChanges();

    const text = native().textContent ?? '';
    expect(text).toContain('Meta cumplida');
    expect(text).toContain('Meta fallida');
    expect(text).toContain('Meta cancelada');
    expect(text).not.toContain('Meta abierta');
  });

  it('shows every goal under "Todas"', () => {
    fixture.componentInstance.setStatus('all');
    fixture.detectChanges();

    expect(native().textContent).toContain('6 metas');
  });

  it('ignores unknown status ids', () => {
    fixture.componentInstance.setStatus('ALL');
    expect(fixture.componentInstance.statusFilter()).toBe('inProgress');
  });

  it('clears the status filter and enables the clear action for non-default statuses', () => {
    fixture.componentInstance.setStatus('all');
    expect(fixture.componentInstance.hasFilters()).toBe(true);

    fixture.componentInstance.clearFilters();

    expect(fixture.componentInstance.statusFilter()).toBe('inProgress');
    expect(fixture.componentInstance.hasFilters()).toBe(false);
  });

  it('explains the empty open status', () => {
    value.set(page([goal(4, 'FUNDED')]));
    fixture.detectChanges();
    expect(native().textContent).toContain('No hay metas abiertas');
  });

  it('explains the empty finished status', () => {
    value.set(page([goal(1, 'OPEN')]));
    fixture.componentInstance.setStatus('finished');
    fixture.detectChanges();
    expect(native().textContent).toContain('Todavía no hay metas terminadas');
  });

  it('explains the empty list under "Todas"', () => {
    value.set(page([]));
    fixture.componentInstance.setStatus('all');
    fixture.detectChanges();
    expect(native().textContent).toContain('No hay metas todavía');
  });

  it('shows skeletons while the first load is in flight', () => {
    loading.set(true);
    hasValue.set(false);
    value.set(undefined);
    fixture.detectChanges();
    expect(native().querySelector('generic-skeleton')).not.toBeNull();
    expect(native().textContent).toContain('Cargando las metas...');
  });

  it('shows the error with a retry button', () => {
    error.set(new Error('boom'));
    fixture.detectChanges();

    expect(native().textContent).toContain('No pudimos cargar las metas');
    native().querySelector<HTMLButtonElement>('generic-callout generic-button button')?.click();
    expect(reload).toHaveBeenCalled();
  });

  it('paginates each status on the client', () => {
    value.set(page(Array.from({ length: 14 }, (_, i) => goal(i + 1, 'OPEN'))));
    fixture.detectChanges();

    expect(native().querySelectorAll('app-goal-student-card')).toHaveLength(3);
    expect(native().querySelector('generic-pagination')).not.toBeNull();

    fixture.componentInstance.onPageChange(1);
    fixture.detectChanges();
    expect(native().querySelectorAll('app-goal-student-card')).toHaveLength(3);
    expect(native().textContent).toContain('Mostrando 4–6 de 14 metas');
  });

  it('goes back to the last page when the list shrinks', () => {
    value.set(page(Array.from({ length: 14 }, (_, i) => goal(i + 1, 'OPEN'))));
    fixture.detectChanges();
    fixture.componentInstance.onPageChange(1);
    fixture.detectChanges();

    value.set(page([goal(1, 'OPEN')]));
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(0);
  });

  it('shows the same goals as a table and navigates to the detail', () => {
    fixture.componentInstance.onViewModeChange('list');
    fixture.detectChanges();

    expect(native().querySelector('generic-table')).not.toBeNull();
    expect(fixture.componentInstance.tableRows()).toHaveLength(3);

    fixture.componentInstance.goToDetail(2);
    expect(router.navigate).toHaveBeenCalledWith([
      '/marketplace/course',
      'COURSE_PROG4_2026',
      'goals',
      2,
    ]);
  });

  it('opens a goal from the table row action', () => {
    fixture.componentInstance.onViewModeChange('list');
    fixture.detectChanges();

    const action = Array.from(
      native().querySelectorAll<HTMLButtonElement>('generic-table button'),
    ).find(button => button.textContent?.trim() === 'Ver meta');
    action?.click();
    expect(router.navigate).toHaveBeenCalledWith([
      '/marketplace/course',
      'COURSE_PROG4_2026',
      'goals',
      1,
    ]);
  });

  it('keeps the full title of a long goal in the table tooltip', () => {
    const longTitle = 'Escudo para el parcial integrador '.repeat(4).trim();
    value.set(page([goal(1, 'OPEN', longTitle)]));
    fixture.componentInstance.onViewModeChange('list');
    fixture.detectChanges();

    expect(native().querySelector('generic-table .table-title')?.textContent.trim()).toBe(
      longTitle,
    );

    native()
      .querySelector('generic-table generic-tooltip')
      ?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    fixture.detectChanges();
    expect(native().querySelector('[role="tooltip"]')?.textContent.trim()).toBe(longTitle);
  });

  it('has no back link of its own: the breadcrumb goes up to the course market', () => {
    expect(native().querySelector('generic-back-link')).toBeNull();
  });
});
