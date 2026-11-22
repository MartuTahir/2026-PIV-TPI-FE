import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';

import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { OrganizationScopedStorageService } from '../../../../core/organization/organization-scoped-storage.service';
import { StudentTourService } from '../../../student-tour/student-tour.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import { AttemptLifeOutcomeService } from '../../../challenges/data-access/attempt-life-outcome.service';
import { AttemptLifeOutcomeState } from '../../../challenges/data-access/attempt-life-outcome.models';
import { MyAttempt, MyAttemptsQuery } from '../../../challenges/data-access/my-attempts.models';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CourseStudentStatsService } from '../../../courses/data-access/course-student-stats.service';
import { StudentCourseStats } from '../../../courses/data-access/student-courses.models';
import { PendingSurvey } from '../../../courses/data-access/survey.models';
import { SurveysService } from '../../../courses/data-access/surveys.service';
import { StudentHomeComponent } from './student-home.component';

const cohort = (id: string, name: string): CourseCohortItem =>
  ({
    id,
    courseBaseName: name,
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
  }) as CourseCohortItem;

const stat = (
  level: number,
  currentXp: number,
  levelXp: number,
  lives = 3,
): StudentCourseStats => ({
  lives,
  maxLives: 3,
  coins: 100,
  xp: currentXp,
  level,
  currentXp,
  levelXp,
});

const graded = (attemptId: string, title: string, score: number): MyAttempt =>
  ({
    challengeId: `challenge-${attemptId}`,
    courseId: 'cohort-1',
    title,
    type: 'THEORETICAL',
    detail: { attemptId, status: 'COMPLETED', score, effectiveScore: score, completedAt: null },
  }) as MyAttempt;

function resourceOf<T>(value: T): object {
  return {
    hasValue: (): boolean => true,
    value: (): T => value,
    isLoading: (): boolean => false,
    error: (): null => null,
  };
}

describe('StudentHomeComponent', () => {
  let fixture: ComponentFixture<StudentHomeComponent>;
  let stats: Map<string, StudentCourseStats>;
  let saved: Map<string, string>;
  let attempts: MyAttempt[];
  let attemptQueries: (MyAttemptsQuery | undefined)[];
  let pendingSurveys: PendingSurvey[];
  const scope = signal('org-a');
  const currentUser = signal<{ firstName: string } | null>({ firstName: 'Gabriel' });
  const statsLoading = signal(false);
  const pendingCourseIds = signal<ReadonlySet<string> | undefined>(new Set());
  const getMyHistory = vi.fn(
    (_id: string): Observable<{ classesGiven: number; absences: number }> =>
      of({ classesGiven: 0, absences: 0 }),
  );
  const getMyItems = vi.fn((_id: string): Observable<{ items: never[] }> => of({ items: [] }));
  /** What the route says about `?tour=`, and the tour the home starts. */
  let tourParam: string | null = null;
  const startIfPending = vi.fn((_hasCourses: boolean): boolean => false);
  const startTour = vi.fn();
  let navigateSpy: ReturnType<typeof vi.spyOn>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => element().textContent ?? '';

  function render(cohorts: CourseCohortItem[]): void {
    TestBed.configureTestingModule({
      imports: [StudentHomeComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AuthService,
          useValue: { currentUser },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(tourParam ? { tour: tourParam } : {}) },
          },
        },
        { provide: StudentTourService, useValue: { startIfPending, start: startTour } },
        {
          provide: OrganizationScopedStorageService,
          useValue: {
            scope,
            getItem: (_feature: string, key: string): string | null => saved.get(key) ?? null,
            setItem: (_feature: string, key: string, value: string): void => {
              saved.set(key, value);
            },
          },
        },
        {
          provide: CourseStudentStatsService,
          useValue: { statsByCourse: signal(stats), isLoading: statsLoading, pendingCourseIds },
        },
        {
          provide: MyAttemptsService,
          useValue: {
            resource: (query: () => MyAttemptsQuery | undefined): object => {
              const current = query();
              attemptQueries.push(current);
              return resourceOf(current ? { data: attempts } : undefined);
            },
          },
        },
        {
          provide: AttemptLifeOutcomeService,
          useValue: {
            resolve: (attemptId: string): Observable<AttemptLifeOutcomeState> =>
              of({ kind: 'confirmed', attemptId } as AttemptLifeOutcomeState),
          },
        },
        {
          provide: SurveysService,
          useValue: { pendingSurveysResource: (): object => resourceOf(pendingSurveys) },
        },
        {
          provide: AttendanceService,
          useValue: { getMyHistory },
        },
        {
          provide: AccountingApiService,
          useValue: { getMyItems },
        },
      ],
    });
    // Before the first render: the tour hook runs right after it.
    navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(StudentHomeComponent);
    fixture.componentRef.setInput('cohorts', cohorts);
    fixture.detectChanges();
  }

  beforeEach(() => {
    stats = new Map();
    saved = new Map();
    attempts = [];
    attemptQueries = [];
    pendingSurveys = [];
    statsLoading.set(false);
    pendingCourseIds.set(new Set());
    getMyHistory.mockClear();
    getMyItems.mockClear();
    tourParam = null;
    startIfPending.mockReset();
    startIfPending.mockReturnValue(false);
    startTour.mockClear();
  });

  describe('the student tour', () => {
    const courses = [cohort('cohort-1', 'Programación 5')];

    it('starts when the wizard queued it, and not twice', async () => {
      startIfPending.mockReturnValue(true);
      render(courses);
      await fixture.whenStable();

      expect(startIfPending).toHaveBeenCalledWith(true);
      expect(startTour).not.toHaveBeenCalled();
    });

    it('starts with ?tour=1, read from the route, and leaves the URL clean', async () => {
      tourParam = '1';
      render(courses);
      await fixture.whenStable();

      expect(startTour).toHaveBeenCalledWith(true);
      expect(navigateSpy).toHaveBeenCalledWith([], {
        queryParams: { tour: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    it('tells the tour whether the student has courses', async () => {
      tourParam = '1';
      render([]);
      await fixture.whenStable();

      expect(startTour).toHaveBeenCalledWith(false);
    });

    it('stays quiet without the queue and without ?tour=1', async () => {
      render(courses);
      await fixture.whenStable();

      expect(startTour).not.toHaveBeenCalled();
    });
  });

  describe('with an enrollment still pending', () => {
    const cohorts = [cohort('cohort-1', 'Programación 5'), cohort('cohort-2', 'Base de Datos I')];
    const widgets = JSON.stringify([
      { id: 'attendance', size: 'medium' },
      { id: 'backpack', size: 'medium' },
    ]);

    it('reads the attendance and the items of the validated courses only', async () => {
      saved.set('widgets', widgets);
      pendingCourseIds.set(new Set(['cohort-2']));
      render(cohorts);
      await fixture.whenStable();

      expect(getMyHistory.mock.calls).toEqual([['cohort-1']]);
      expect(getMyItems.mock.calls).toEqual([['cohort-1']]);
    });

    it('reads no course until it is known which ones are pending', async () => {
      saved.set('widgets', widgets);
      pendingCourseIds.set(undefined);
      render(cohorts);
      await fixture.whenStable();

      expect(getMyHistory).not.toHaveBeenCalled();
      expect(getMyItems).not.toHaveBeenCalled();

      pendingCourseIds.set(new Set(['cohort-2']));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(getMyHistory.mock.calls).toEqual([['cohort-1']]);
      expect(getMyItems.mock.calls).toEqual([['cohort-1']]);
    });

    it('keeps the card of the pending course and says its enrollment waits for approval', () => {
      pendingCourseIds.set(new Set(['cohort-2']));
      render(cohorts);

      const cards = [...element().querySelectorAll('generic-course-card')];
      expect(cards).toHaveLength(2);
      expect(cards[0].textContent).not.toContain('Inscripción pendiente de aprobación');
      expect(cards[1].textContent).toContain('Base de Datos I');
      expect(cards[1].textContent).toContain('Inscripción pendiente de aprobación');
    });

    it('does not link the pending course nor show a level or progress it has not got (#2708)', () => {
      pendingCourseIds.set(new Set(['cohort-2']));
      render(cohorts);

      const [validated, pending] = [...element().querySelectorAll('generic-course-card')];
      expect(validated.querySelector('a[href="/courses/cohort-1"]')).not.toBeNull();
      expect(validated.querySelector('[role="progressbar"]')).not.toBeNull();
      expect(pending.querySelector('a')).toBeNull();
      expect(pending.querySelector('[role="progressbar"]')).toBeNull();
      expect(pending.textContent).not.toContain('Nivel');
    });
  });

  describe('reminder of a pending survey', () => {
    const survey = (name: string, archivedAt?: string | null): PendingSurvey => ({
      surveyId: `s-${name}`,
      cohortId: `c-${name}`,
      subjectName: name,
      title: 'Encuesta',
      description: '',
      archivedAt,
    });
    const daysAgo = (days: number): string =>
      new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    it('names the oldest pending survey, the same one the courses list picks', () => {
      pendingSurveys = [survey('Reciente', daysAgo(1)), survey('Antigua', daysAgo(3))];
      render([]);

      const notice = element().querySelector('app-pending-survey-notice');
      expect(notice?.textContent).toContain('Antigua');
      expect(notice?.textContent).not.toContain('Reciente');
    });

    it('does not break the home when a pending survey has no archive date', () => {
      pendingSurveys = [survey('Sin fecha'), survey('Con fecha', daysAgo(1)), survey('Nula', null)];
      render([]);

      expect(element().querySelector('app-pending-survey-notice')?.textContent).toContain(
        'Con fecha',
      );
    });
  });

  it('shows one course card per cohort with its level, lives and XP left', () => {
    stats.set('cohort-1', stat(5, 450, 1000, 2));
    render([cohort('cohort-1', 'Programación 5'), cohort('cohort-2', 'Base de Datos I')]);

    const cards = element().querySelectorAll('generic-course-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Programación 5');
    expect(cards[0].textContent).toContain('45% · Faltan 550 XP');
    expect(cards[0].textContent).toContain('2/3');
    expect(cards[0].querySelector('a')?.getAttribute('href')).toBe('/courses/cohort-1');
  });

  it('keeps a loaded course card while the stats reload and skeletons only the unloaded ones', () => {
    stats.set('cohort-1', stat(5, 450, 1000, 2));
    statsLoading.set(true);
    render([cohort('cohort-1', 'Programación 5'), cohort('cohort-2', 'Base de Datos I')]);

    expect(element().querySelectorAll('generic-course-card')).toHaveLength(1);
    expect(element().querySelectorAll('generic-skeleton')).toHaveLength(1);
  });

  it('opens the course inside the app on a plain click', () => {
    render([cohort('cohort-1', 'Programación 5')]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    element().querySelector<HTMLAnchorElement>('generic-course-card a')?.click();

    expect(navigate).toHaveBeenCalledWith(['/courses', 'cohort-1']);
  });

  it('tells a student without courses that they will show up here', () => {
    render([]);

    expect(element().querySelector('generic-course-card')).toBeNull();
    expect(text()).toContain('Todavía no tenés cursos');
  });

  it('shows the courses as cards, with no view picker', () => {
    render([cohort('cohort-1', 'Programación 5')]);

    expect(element().querySelector('generic-course-card')).not.toBeNull();
    expect(element().querySelector('.head generic-segmented')).toBeNull();
  });

  it('starts with the empty widget box and reads no widget data', () => {
    render([cohort('cohort-1', 'Programación 5')]);

    expect(text()).toContain('Hacé clic acá para agregar widgets');
    expect(attemptQueries.every(query => query === undefined)).toBe(true);
  });

  it('shows the saved widgets with their data and saves a removal', () => {
    saved.set('widgets', JSON.stringify([{ id: 'grades', size: 'medium' }]));
    attempts = [graded('attempt-1', 'Parcial de normalización', 95)];
    render([cohort('cohort-1', 'Base de Datos I')]);
    fixture.detectChanges();

    const widget = element().querySelector('generic-graded-work-widget');
    expect(widget?.textContent).toContain('Calificaciones');
    expect(widget?.textContent).toContain('Parcial de normalización');
    expect(widget?.textContent).toContain('95');

    fixture.debugElement
      .query(debug => debug.name === 'generic-graded-work-widget')
      .triggerEventHandler('removed');
    fixture.detectChanges();

    expect(saved.get('widgets')).toBe('[]');
    expect(element().querySelector('generic-graded-work-widget')).toBeNull();
  });

  it('adds a widget from the picker and keeps it for the next visit', () => {
    render([cohort('cohort-1', 'Programación 5')]);
    element().querySelector<HTMLButtonElement>('generic-widget-grid button')?.click();
    fixture.detectChanges();

    fixture.debugElement
      .query(debug => debug.name === 'generic-widget-picker')
      .triggerEventHandler('add', { id: 'surveys', size: 'large' });
    fixture.detectChanges();

    expect(saved.get('widgets')).toBe('[{"id":"surveys","size":"large"}]');
    expect(element().querySelector('generic-pending-surveys-widget')).not.toBeNull();
  });

  it('previews the widget at the chosen size before adding it', () => {
    render([cohort('cohort-1', 'Programación 5')]);
    element().querySelector<HTMLButtonElement>('generic-widget-grid button')?.click();
    fixture.detectChanges();

    const row = [
      ...element().querySelectorAll<HTMLButtonElement>('generic-widget-picker button'),
    ].find(button => button.textContent?.includes('Calificaciones'));
    row?.click();
    fixture.detectChanges();

    const preview = element().querySelector('generic-widget-picker generic-graded-work-widget');
    expect(preview?.textContent).toContain('Parcial de normalización');
    expect(preview?.textContent).toContain('Programación 5');
  });

  it('saves the new order when a widget is dropped elsewhere', () => {
    saved.set(
      'widgets',
      JSON.stringify([
        { id: 'surveys', size: 'mini' },
        { id: 'grades', size: 'medium' },
      ]),
    );
    render([cohort('cohort-1', 'Programación 5')]);

    fixture.debugElement
      .query(debug => debug.name === 'generic-widget-grid')
      .triggerEventHandler('cdkDropListDropped', { previousIndex: 0, currentIndex: 1 });
    fixture.detectChanges();

    expect(saved.get('widgets')).toBe(
      '[{"id":"grades","size":"medium"},{"id":"surveys","size":"mini"}]',
    );
  });

  it('reads the saved layout again when the organization scope changes', () => {
    render([cohort('cohort-1', 'Programación 5')]);
    expect(element().querySelector('[data-widget]')).toBeNull();

    saved.set('widgets', JSON.stringify([{ id: 'surveys', size: 'mini' }]));
    scope.set('org-b');
    fixture.detectChanges();

    expect(element().querySelector('[data-widget="surveys"]')).not.toBeNull();
  });

  it('moves a widget with the arrow keys on its grip', () => {
    saved.set(
      'widgets',
      JSON.stringify([
        { id: 'surveys', size: 'mini' },
        { id: 'grades', size: 'medium' },
      ]),
    );
    render([cohort('cohort-1', 'Programación 5')]);
    const grip = element().querySelector<HTMLButtonElement>('[data-widget="surveys"] .grip');
    expect(grip?.getAttribute('aria-label')).toContain('posición 1 de 2');

    grip?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();

    expect(saved.get('widgets')).toBe(
      '[{"id":"grades","size":"medium"},{"id":"surveys","size":"mini"}]',
    );
  });

  it('applies the exact size chosen in the widget menu', () => {
    saved.set('widgets', JSON.stringify([{ id: 'surveys', size: 'mini' }]));
    render([cohort('cohort-1', 'Programación 5')]);

    fixture.debugElement
      .query(debug => debug.name === 'generic-pending-surveys-widget')
      .triggerEventHandler('sizeChange', 'large');

    expect(saved.get('widgets')).toBe('[{"id":"surveys","size":"large"}]');
  });

  it('does not reload widget data when reordering or resizing widgets', () => {
    saved.set(
      'widgets',
      JSON.stringify([
        { id: 'grades', size: 'mini' },
        { id: 'attendance', size: 'medium' },
        { id: 'backpack', size: 'medium' },
      ]),
    );
    render([cohort('cohort-1', 'Base de Datos I')]);
    fixture.detectChanges();

    expect(getMyHistory).toHaveBeenCalledTimes(1);
    expect(getMyItems).toHaveBeenCalledTimes(1);

    fixture.debugElement
      .query(debug => debug.name === 'generic-widget-grid')
      .triggerEventHandler('cdkDropListDropped', { previousIndex: 0, currentIndex: 2 });
    fixture.debugElement
      .query(debug => debug.name === 'generic-attendance-widget')
      .triggerEventHandler('sizeChange', 'large');
    fixture.detectChanges();

    expect(getMyHistory).toHaveBeenCalledTimes(1);
    expect(getMyItems).toHaveBeenCalledTimes(1);
  });

  it('hides the header action button on attendance since there is no attendance page', () => {
    saved.set('widgets', JSON.stringify([{ id: 'attendance', size: 'medium' }]));
    render([cohort('cohort-1', 'Programación 5')]);

    const widget = element().querySelector('generic-attendance-widget');
    expect(widget).not.toBeNull();
    expect(widget?.textContent).not.toContain('Ver asistencia');
  });

  it('accumulates target scroll on rapid carousel arrow clicks', () => {
    render([
      cohort('c1', 'Curso 1'),
      cohort('c2', 'Curso 2'),
      cohort('c3', 'Curso 3'),
      cohort('c4', 'Curso 4'),
    ]);
    const track = element().querySelector<HTMLElement>('ul.track');
    const card = track?.querySelector<HTMLElement>('li');
    expect(track).not.toBeNull();
    expect(card).not.toBeNull();
    if (!track || !card) return;

    Object.defineProperty(track, 'scrollWidth', { value: 1400, configurable: true });
    Object.defineProperty(track, 'clientWidth', { value: 600, configurable: true });
    Object.defineProperty(track, 'scrollLeft', { value: 0, writable: true, configurable: true });
    const rectSpy = vi
      .spyOn(card, 'getBoundingClientRect')
      .mockReturnValue({ width: 320 } as DOMRect);
    const computedSpy = vi
      .spyOn(globalThis, 'getComputedStyle')
      .mockReturnValue({ columnGap: '20px' } as CSSStyleDeclaration);
    const scrollToSpy = vi.fn();
    track.scrollTo = scrollToSpy;

    try {
      track.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();
      const nextArrow = element().querySelector<HTMLButtonElement>('button.arrow.next');
      expect(nextArrow).not.toBeNull();

      nextArrow?.click();
      track.scrollLeft = 100;
      nextArrow?.click();

      expect(scrollToSpy).toHaveBeenNthCalledWith(1, { left: 340, behavior: 'smooth' });
      expect(scrollToSpy).toHaveBeenNthCalledWith(2, { left: 680, behavior: 'smooth' });
    } finally {
      rectSpy.mockRestore();
      computedSpy.mockRestore();
    }
  });

  it('shows a welcome greeting as h1 and both section titles as h2', () => {
    render([cohort('cohort-1', 'Programación 5')]);

    const h1 = element().querySelector('[role="heading"][aria-level="1"]');
    const h2s = Array.from(element().querySelectorAll('[role="heading"][aria-level="2"]')).map(el =>
      el.textContent?.trim(),
    );

    expect(h1?.textContent?.trim()).toBe('¡Bienvenido, Gabriel!');
    expect(h2s).toEqual(['Mis cursos', 'Mi resumen']);
  });
});
