import { signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '../../../../core/services/toast.service';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { ExportService } from '../../../../core/services/export.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { SubmissionTrackingService } from '../../../challenges/data-access/submission-tracking.service';
import {
  CourseGradeBreakdown,
  GradeBreakdownContext,
  GradebookPage,
  GradebookPageQuery,
  GradebookRow,
} from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { CohortGradeBreakdownComponent } from '../../ui/cohort-grade-breakdown/cohort-grade-breakdown.component';
import { CohortGradesPageComponent } from './cohort-grades-page.component';

const makePage = (overrides: Partial<GradebookPage> = {}): GradebookPage => ({
  columns: [
    {
      challengeId: 'c1',
      title: 'Loops TP',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: true,
      approvalThreshold: 60,
    },
    {
      challengeId: 'c2',
      title: 'Extra TP',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: false,
      approvalThreshold: 60,
    },
  ],
  students: [
    { userId: 'u1', fullName: 'Pérez, Ana', studentNumber: '41200', groupIds: ['g1'] },
    { userId: 'u2', fullName: 'Gómez, Luis', studentNumber: null, groupIds: ['g2'] },
  ],
  matrix: {
    courseId: 'cohort-1',
    calculatedAt: '2026-10-17T10:00:00',
    rule: 'AVERAGE_MANDATORY',
    approvalThreshold: 60,
    challenges: [],
    rows: [
      {
        studentId: 'u1',
        finalScore: 80,
        status: 'APPROVED',
        cells: [
          {
            challengeId: 'c1',
            countedScore: 80,
            countedAttemptId: 'a1',
            verdict: 'PASSED',
            status: 'COMPLETED',
            attemptsUsed: 1,
            pendingCorrection: false,
          },
        ],
      },
    ],
  },
  pagination: {
    page: 0,
    size: 10,
    totalElements: 2,
    totalPages: 1,
  },
  ...overrides,
});

describe('CohortGradesPageComponent', () => {
  let fixture: ComponentFixture<CohortGradesPageComponent>;
  let loadPage: (query: GradebookPageQuery) => Observable<GradebookPage>;
  let queryHistory: GradebookPageQuery[];
  let breakdownRequests: GradeBreakdownContext[];
  let prefetchedQueries: GradebookPageQuery[];
  let cacheClearedCount: number;
  let cacheResetCount: number;
  const saveBlob = vi.fn<(blob: Blob, filename: string) => void>();
  const showToast = vi.fn();
<<<<<<< HEAD
=======
  const toastSuccess = vi.fn();
  const toastError = vi.fn();
>>>>>>> origin/develop
  const annulAttempt = vi.fn(() => of(void 0));
  let isProfessor = true;
  let mayCorrectTheory = true;

  const breakdown: CourseGradeBreakdown = {
    studentId: 'u1',
    finalScore: 80,
    status: 'APPROVED',
    rule: 'AVERAGE_MANDATORY',
    approvalThreshold: 60,
    calculatedAt: null,
    challenges: [],
  };

  const render = async (settle = true): Promise<HTMLElement> => {
    await TestBed.configureTestingModule({
      imports: [CohortGradesPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: Capability): boolean =>
              isProfessor && (capability !== 'correctTheoreticalAnswers' || mayCorrectTheory),
          },
        },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'cohort-1' }) } },
        {
          provide: CohortGradesService,
          useValue: {
            gradebookPage: (queryFn: () => GradebookPageQuery | undefined) =>
              rxResource({
                params: () => ({ query: queryFn() }),
                stream: ({ params }) => {
                  if (params.query) {
                    queryHistory.push(params.query);
                    return loadPage(params.query);
                  }
                  return of(undefined);
                },
              }),
            breakdown: (context: () => GradeBreakdownContext | undefined) =>
              rxResource({
                params: () => ({ context: context() }),
                stream: ({ params }) => {
                  if (params.context) {
                    breakdownRequests.push(params.context);
                  }
                  return of(params.context ? breakdown : undefined);
                },
              }),
            prefetchGradebookPage: (query: GradebookPageQuery) => {
              prefetchedQueries.push(query);
              return of(null);
            },
            clearGradebookCache: () => {
              cacheClearedCount++;
            },
            resetGradebookCaches: () => {
              cacheResetCount++;
            },
            loadGradebookBatch: (query: GradebookPageQuery) =>
              of({
                rows: [
                  {
                    student: {
                      userId: 'u1',
                      fullName: 'Pérez, Ana',
                      studentNumber: '41200',
                      groupIds: [],
                    },
                    finalScore: 80,
                    status: 'APPROVED' as const,
                    cells: [{ challengeId: 'c1', score: 80, state: 'passed' as const }],
                    passedChallenges: 1,
                    pendingCorrections: 0,
                  },
                ],
                page: query.page,
                size: query.size,
                totalElements: 1,
                totalPages: 1,
              }),
          },
        },
        { provide: SubmissionTrackingService, useValue: { annul: annulAttempt } },
        { provide: ExportService, useValue: { saveBlob } },
        {
          provide: ToastService,
          useValue: {
            show: showToast,
            success: toastSuccess,
            error: toastError,
            toasts: signal([]),
          },
        },
<<<<<<< HEAD
        { provide: SubmissionTrackingService, useValue: { annul: annulAttempt } },
        { provide: ExportService, useValue: { saveBlob: saveBlob } },
        { provide: ToastService, useValue: { show: showToast, toasts: signal([]) } },
=======
>>>>>>> origin/develop
        {
          provide: CohortGroupsService,
          useValue: {
            listGroups: () => ({
              hasValue: () => true,
              value: () => [
                { id: 'g1', courseCohortId: 'cohort-1', name: 'Grupo A' },
                { id: 'g2', courseCohortId: 'cohort-1', name: 'Grupo B' },
              ],
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortGradesPageComponent);
    fixture.detectChanges();
    if (settle) {
      await fixture.whenStable();
      fixture.detectChanges();
    }
    return fixture.nativeElement as HTMLElement;
  };

  const text = (element: Element | null): string =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

  beforeEach(() => {
    queryHistory = [];
    breakdownRequests = [];
    prefetchedQueries = [];
    cacheClearedCount = 0;
    cacheResetCount = 0;
    isProfessor = true;
    mayCorrectTheory = true;
    saveBlob.mockClear();
    showToast.mockClear();
<<<<<<< HEAD
    annulAttempt.mockClear();
    load = () => of(snapshot());
=======
    toastSuccess.mockClear();
    toastError.mockClear();
    annulAttempt.mockClear();
    loadPage = () => of(makePage());
>>>>>>> origin/develop
    try {
      localStorage.removeItem('tpi.view.courses.grades');
    } catch {
      // storage unavailable in tests
    }
  });

  afterEach(() => TestBed.resetTestingModule());

  it('shows a busy skeleton and announces the load while the gradebook loads', async () => {
    const pending = new Subject<GradebookPage>();
    loadPage = () => pending;
    const host = await render(false);

    expect(host.querySelector('[aria-busy="true"] generic-skeleton')).not.toBeNull();
    expect(text(host.querySelector('[aria-live="polite"]'))).toBe('Cargando calificaciones…');
  });

  it('shows error state when the first load fails, and retrying reloads', async () => {
    loadPage = () => throwError(() => new Error('First load fail'));
    const host = await render();

    expect(host.querySelector('app-error-state')).not.toBeNull();
    expect(text(host.querySelector('app-error-state'))).toContain(
      'No pudimos cargar las calificaciones',
    );

    loadPage = () => of(makePage());
    fixture.componentInstance.retry();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('app-error-state')).toBeNull();
    expect(host.querySelector('.results')).not.toBeNull();
  });

  it('renders toolbar, table view and policy when ready, without pagination for a single page', async () => {
    const host = await render();

    expect(fixture.componentInstance.helpText()).toBe(
      'Calculadas por el Motor de Desafíos. Nota final: promedio de los desafíos obligatorios; aprueba con más de 60.',
    );
    expect(host.querySelector('.is-selected app-cohort-grades-table')).not.toBeNull();
    expect(host.querySelector('generic-pagination')).toBeNull();
    expect(text(host.querySelector('[aria-live="polite"]'))).toBe('Se muestran 2 alumnos.');
  });

  it('distinguishes noStudents (empty cohort without filters) from filtered (zero results with search or group)', async () => {
    loadPage = () =>
      of(
        makePage({
          students: [],
          matrix: null,
          pagination: { page: 0, size: 10, totalElements: 0, totalPages: 0 },
        }),
      );

    const host = await render();
    expect(text(host)).toContain('Todavía no hay alumnos en el curso');

    fixture.componentInstance.debouncedSearch.set('alguien');
    fixture.detectChanges();
    expect(text(host)).toContain('Ningún alumno coincide con los filtros');
  });

  it('keeps toolbar mounted and results visible with aria-busy while a subsequent page loads', async () => {
    const host = await render();
    expect(host.querySelector('app-cohort-grades-toolbar')).not.toBeNull();

    const pending = new Subject<GradebookPage>();
    loadPage = () => pending;
    fixture.componentInstance.page.set(1);
    fixture.detectChanges();

    // Toolbar stays mounted; results remain visible with aria-busy
    expect(host.querySelector('app-cohort-grades-toolbar')).not.toBeNull();
    expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('.grade-table-view')).not.toBeNull();
  });

  it('subsequent page failure keeps current rows and displays danger callout with retry', async () => {
    const host = await render();
    expect(host.querySelector('generic-callout')).toBeNull();

    loadPage = () => throwError(() => new Error('Subsequent page failure'));
    fixture.componentInstance.page.set(1);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // Toolbar and rows stay visible, callout is displayed
    expect(host.querySelector('app-cohort-grades-toolbar')).not.toBeNull();
    expect(host.querySelector('.results')).not.toBeNull();
    expect(host.querySelector('generic-callout')).not.toBeNull();
    expect(text(host.querySelector('generic-callout'))).toContain(
      'No pudimos cargar esta página de calificaciones',
    );
  });

  it('jumps to last valid page when requested page is out of range', async () => {
    await render();
    expect(fixture.componentInstance.page()).toBe(0);

    // Backend reports totalElements: 15, totalPages: 2, but current page 5 returned empty content
    fixture.componentInstance.page.set(5);
    loadPage = () =>
      of(
        makePage({
          students: [],
          matrix: null,
          pagination: { page: 5, size: 10, totalElements: 15, totalPages: 2 },
        }),
      );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // Vanished page effect jumps back to page 1 (totalPages - 1)
    expect(fixture.componentInstance.page()).toBe(1);
  });

  it('debounces search input and clears page cache', async () => {
    vi.useFakeTimers();
    await render();
    cacheClearedCount = 0;

    fixture.componentInstance.search.set('perez');
    fixture.detectChanges();
    expect(cacheClearedCount).toBe(1);
    expect(fixture.componentInstance.debouncedSearch()).toBe('');

    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(fixture.componentInstance.debouncedSearch()).toBe('perez');
    expect(fixture.componentInstance.page()).toBe(0);
    vi.useRealTimers();
  });

  it('resets page to 0, closes drawer and clears cache when groupId changes', async () => {
    await render();
    fixture.componentInstance.page.set(2);
    fixture.componentInstance.selectedStudentId.set('u1');
    cacheClearedCount = 0;

    // Change group only through the signal or toolbar output (no clearFilters)
    fixture.componentInstance.groupId.set('g1');
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.selectedStudentId()).toBeNull();
    expect(cacheClearedCount).toBeGreaterThan(0);
    const lastQuery = queryHistory[queryHistory.length - 1];
    expect(lastQuery.page).toBe(0);
    expect(lastQuery.groupId).toBe('g1');
  });

  it('clears cache on creation, on destruction, and when retrying', async () => {
    cacheClearedCount = 0;
    cacheResetCount = 0;
    await render();
    // Entering the screen starts from fresh reads: pages and roadmap
    expect(cacheResetCount).toBe(1);

    // Retry clears the pages before reload, and keeps the roadmap
    fixture.componentInstance.retry();
    expect(cacheClearedCount).toBe(1);
    expect(cacheResetCount).toBe(1);

    // Leaving the screen resets both caches again
    fixture.destroy();
    expect(cacheResetCount).toBe(2);
  });

  it('keeps the drawer counter showing the visible student while a new page loads, and restores page on error', async () => {
    const page1$ = new Subject<GradebookPage>();
    loadPage = query => {
      if (query.page === 1) {
        return page1$;
      }
      return of(
        makePage({
          pagination: { page: 0, size: 10, totalElements: 25, totalPages: 3 },
          students: Array.from({ length: 10 }, (_, i) => ({
            userId: 'u' + i,
            fullName: 'Student ' + i,
            studentNumber: null,
            groupIds: [],
          })),
        }),
      );
    };

    await render();
    // Select last student on page 0 (index 9)
    fixture.componentInstance.selectStudent('u9');
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedStudentPosition()).toBe('Estudiante 10 de 25');

    // Step next into page 1
    fixture.componentInstance.selectNextStudent();
    fixture.detectChanges();

    // Page signal has moved to 1, but page 1 has NOT resolved yet
    expect(fixture.componentInstance.page()).toBe(1);
    expect(fixture.componentInstance.pendingDrawerSelection()).toBe('first');
    // The counter MUST still show the visible student's real position (10 de 25), NOT 20!
    expect(fixture.componentInstance.selectedStudentPosition()).toBe('Estudiante 10 de 25');

    // Now simulate failure of page 1
    page1$.error(new Error('Network error'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // Page must be restored back to 0, pending state cleared, arrows not stuck disabled
    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.pendingDrawerSelection()).toBeNull();
    expect(fixture.componentInstance.hasPreviousStudent()).toBe(true);
  });

<<<<<<< HEAD
  it('links a professor to the submissions page of the course', async () => {
    await render();

    expect(fixture.componentInstance.submissionsLink()).toBe(
      '/courses/cohort-1/grades/submissions',
    );
  });

  it('offers the recalculation of the filtered practical challenge, never of a theoretical one', async () => {
    const base = snapshot();
    load = () =>
      of({
        ...base,
        columns: [
          { ...base.columns[0], contentType: 'PRACTICAL' },
          { ...base.columns[0], challengeId: 'c2', title: 'Quiz', contentType: 'THEORETICAL' },
        ],
      });
    await render();
    const page = fixture.componentInstance;

    expect(page.recalculationLink()).toBeNull();
    page.setChallengeFilter('c1');
    expect(page.recalculationLink()).toBe('/challenges/practical/recalculation/c1');
    page.setChallengeFilter('c2');
    expect(page.recalculationLink()).toBeNull();
  });

  it('keeps the challenge filter and the challengeId query param in step', async () => {
    await render();
    const page = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    page.setChallengeFilter('c1');
    expect(page.challengeFilter()).toBe('c1');
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({
        queryParams: { challengeId: 'c1' },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );

    page.clearFilters();
    expect(page.challengeFilter()).toBe('');
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { challengeId: null } }),
    );
  });

  it('keeps the submissions of each challenge for whoever may not correct theory', async () => {
    mayCorrectTheory = false;
    await render();

    expect(fixture.componentInstance.canCorrectTheory()).toBe(false);
    expect(fixture.componentInstance.submissionsLink()).toBe(
      '/courses/cohort-1/grades/submissions',
    );
  });

  it('hides the submissions link from a course manager', async () => {
    isProfessor = false;
    await render();

    expect(fixture.componentInstance.submissionsLink()).toBeNull();
  });

  it('cancels an open attempt with its reason and closes the dialog', async () => {
    const host = await render();
    const page = fixture.componentInstance;
    const target = {
      challengeId: 'c1',
      challengeTitle: 'Loops TP',
      attemptId: 'a1',
      attemptTitle: 'Intento 1',
    };

    page.openAnnulAttempt(target);
    fixture.detectChanges();
    expect(host.querySelector('app-attempt-annulment-modal')).not.toBeNull();

    page.confirmAnnulAttempt('El intento quedó trabado');

    expect(annulAttempt).toHaveBeenCalledWith(
      { challengeId: 'c1', cohortId: 'cohort-1' },
      'a1',
      'El intento quedó trabado',
    );
    expect(page.annulTarget()).toBeNull();
  });

  it('keeps the annulment dialog open with the reason when the request fails', async () => {
    await render();
    const page = fixture.componentInstance;
    annulAttempt.mockReturnValueOnce(throwError(() => new Error('Motor down')));
    page.openAnnulAttempt({
      challengeId: 'c1',
      challengeTitle: 'Loops TP',
      attemptId: 'a1',
      attemptTitle: 'Intento 1',
    });

    page.confirmAnnulAttempt('El intento quedó trabado');

    expect(page.annulTarget()).not.toBeNull();
    expect(page.annulError()).not.toBe('');
    expect(page.annulSaving()).toBe(false);
  });

  it('exports the filtered students, every page, as a CSV file', async () => {
    await render();
    const page = fixture.componentInstance;

    page.groupId.set('g1');
    page.exportCsv();

    expect(saveBlob).toHaveBeenCalledTimes(1);
    const [blob, filename] = saveBlob.mock.calls[0];
    expect(filename).toBe('calificaciones-curso-cohort-1.csv');
    const csv = await blob.text();
    expect(csv).toContain('Alumno;Legajo;Loops TP;Nota actual;Estado');
    expect(csv).toContain('Pérez, Ana');
    expect(csv).not.toContain('Gómez, Luis');
    expect(showToast).toHaveBeenCalledWith(
      'Se descargó el CSV con 1 alumnos.',
      expect.objectContaining({ tone: 'success' }),
    );
  });
=======
  it('keeps challenge options and policy when a search returns zero matches', async () => {
    vi.useFakeTimers();
    const initialPage = makePage({
      columns: [
        {
          challengeId: 'c1',
          title: 'Loops Graded',
          sectionId: 's1',
          sectionName: 'Unit 1',
          mandatory: true,
          approvalThreshold: 75,
        },
      ],
      students: [{ userId: 'u1', fullName: 'Ana', studentNumber: null, groupIds: [] }],
      matrix: {
        courseId: 'cohort-1',
        calculatedAt: null,
        rule: 'AVERAGE_MANDATORY',
        approvalThreshold: 75,
        challenges: [],
        rows: [],
      },
      pagination: { page: 0, size: 10, totalElements: 1, totalPages: 1 },
    });

    loadPage = query => {
      if (query.search === 'nonexistent') {
        // Raw roadmap columns without Motor matrix
        return of(
          makePage({
            columns: [
              {
                challengeId: 'c1',
                title: 'Loops Raw Draft',
                sectionId: 's1',
                sectionName: 'Unit 1',
                mandatory: false,
                approvalThreshold: 60,
              },
            ],
            students: [],
            matrix: null,
            pagination: { page: 0, size: 10, totalElements: 0, totalPages: 0 },
          }),
        );
      }
      return of(initialPage);
    };

    await render();
    expect(fixture.componentInstance.challengeOptions()).toEqual([
      { value: '', label: 'Todos los desafíos' },
      { value: 'c1', label: 'Loops Graded' },
    ]);
    expect(fixture.componentInstance.approvalThreshold()).toBe(75);

    // Search with zero matches
    fixture.componentInstance.search.set('nonexistent');
    fixture.detectChanges();
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    // Challenge options and threshold MUST retain the last graded values ('Loops Graded', 75)
    expect(fixture.componentInstance.challengeOptions()).toEqual([
      { value: '', label: 'Todos los desafíos' },
      { value: 'c1', label: 'Loops Graded' },
    ]);
    expect(fixture.componentInstance.approvalThreshold()).toBe(75);
    vi.useRealTimers();
  });

  it('does not read the open breakdown again when the page reloads with the same scope', async () => {
    await render();
    fixture.componentInstance.selectStudent('u1');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(breakdownRequests).toHaveLength(1);

    // A reload brings new column objects with the same challenges
    loadPage = () => of(makePage());
    fixture.componentInstance.gradebookPage.reload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(queryHistory.length).toBeGreaterThan(1);
    expect(breakdownRequests).toHaveLength(1);
  });

  it('opts the drawer breakdown into the search and filter bar', async () => {
    await render();
    fixture.componentInstance.selectStudent('u1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const drawerBreakdown = fixture.debugElement.query(By.directive(CohortGradeBreakdownComponent))
      .componentInstance as CohortGradeBreakdownComponent;
    expect(drawerBreakdown.filterable()).toBe(true);
  });

  it('narrows columns with challenge filter, closes drawer and resets page', async () => {
    await render();
    fixture.componentInstance.page.set(1);
    fixture.componentInstance.selectedStudentId.set('u1');

    fixture.componentInstance.setChallengeFilter('c1');
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.selectedStudentId()).toBeNull();
    expect(fixture.componentInstance.shownColumns().map(c => c.challengeId)).toEqual(['c1']);
  });

  it('calculates drawer counter with global position across page boundaries', async () => {
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 1, size: 10, totalElements: 25, totalPages: 3 },
          students: [
            { userId: 'u11', fullName: 'Estudiante 11', studentNumber: null, groupIds: [] },
            { userId: 'u12', fullName: 'Estudiante 12', studentNumber: null, groupIds: [] },
          ],
        }),
      );

    await render();
    fixture.componentInstance.page.set(1);
    fixture.componentInstance.selectStudent('u12');
    fixture.detectChanges();

    // Page 1, index 1 in page => global index 11 => counter "Estudiante 12 de 25"
    expect(fixture.componentInstance.selectedStudentPosition()).toBe('Estudiante 12 de 25');
  });

  it('steps forward across page boundaries in drawer and selects first student of new page', async () => {
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 0, size: 10, totalElements: 20, totalPages: 2 },
          students: Array.from({ length: 10 }, (_, i) => ({
            userId: 'u' + i,
            fullName: 'Student ' + i,
            studentNumber: null,
            groupIds: [],
          })),
        }),
      );

    await render();
    // Select last student on page 0
    fixture.componentInstance.selectStudent('u9');
    fixture.detectChanges();
    expect(fixture.componentInstance.hasNextStudent()).toBe(true);

    // Page 1 data
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 1, size: 10, totalElements: 20, totalPages: 2 },
          students: Array.from({ length: 10 }, (_, i) => ({
            userId: 'u' + (i + 10),
            fullName: 'Student ' + (i + 10),
            studentNumber: null,
            groupIds: [],
          })),
        }),
      );

    fixture.componentInstance.selectNextStudent();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(1);
    expect(fixture.componentInstance.selectedStudentId()).toBe('u10');
  });

  it('steps backward across page boundaries in drawer and selects last student of previous page', async () => {
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 1, size: 10, totalElements: 20, totalPages: 2 },
          students: Array.from({ length: 10 }, (_, i) => ({
            userId: 'u' + (i + 10),
            fullName: 'Student ' + (i + 10),
            studentNumber: null,
            groupIds: [],
          })),
        }),
      );

    await render();
    fixture.componentInstance.page.set(1);
    fixture.componentInstance.selectStudent('u10');
    fixture.detectChanges();
    expect(fixture.componentInstance.hasPreviousStudent()).toBe(true);

    // Page 0 data
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 0, size: 10, totalElements: 20, totalPages: 2 },
          students: Array.from({ length: 10 }, (_, i) => ({
            userId: 'u' + i,
            fullName: 'Student ' + i,
            studentNumber: null,
            groupIds: [],
          })),
        }),
      );

    fixture.componentInstance.selectPreviousStudent();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.selectedStudentId()).toBe('u9');
  });

  it('navigates drawer using keyboard arrow keys while ignoring guarded inputs', async () => {
    await render();
    fixture.componentInstance.selectStudent('u1');
    fixture.detectChanges();

    // ArrowRight steps to u2
    const rightEvent = new KeyboardEvent('keydown', { key: 'ArrowRight' });
    fixture.componentInstance.onDrawerKeydown(rightEvent);
    expect(fixture.componentInstance.selectedStudentId()).toBe('u2');

    // Arrow keys inside an input field are ignored
    const inputEl = document.createElement('input');
    const guardedEvent = new KeyboardEvent('keydown', { key: 'ArrowLeft' });
    Object.defineProperty(guardedEvent, 'target', { value: inputEl });
    fixture.componentInstance.onDrawerKeydown(guardedEvent);
    expect(fixture.componentInstance.selectedStudentId()).toBe('u2');
  });

  it('resolves deep link when found: true by setting page and opening student drawer', async () => {
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 2, size: 10, totalElements: 25, totalPages: 3 },
          focus: { found: true, page: 2, index: 1 },
          students: [
            { userId: 'u20', fullName: 'Student 20', studentNumber: null, groupIds: [] },
            { userId: 'u21', fullName: 'Student 21', studentNumber: null, groupIds: [] },
          ],
        }),
      );

    await render();
    fixture.componentRef.setInput('studentId', 'u21');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(2);
    expect(fixture.componentInstance.selectedStudentId()).toBe('u21');
  });

  it('handles deep link when found: false by showing first page without drawer', async () => {
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 0, size: 10, totalElements: 25, totalPages: 3 },
          focus: { found: false, page: null, index: null },
          students: [{ userId: 'u1', fullName: 'Ana', studentNumber: null, groupIds: [] }],
        }),
      );

    await render();
    fixture.componentRef.setInput('studentId', 'unknown-user');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.selectedStudentId()).toBeNull();
  });

  it('annuls attempt, reloads gradebook and breakdown, and clears prefetch cache', async () => {
    await render();
    fixture.componentInstance.selectedStudentId.set('u1');
    fixture.detectChanges();
    cacheClearedCount = 0;

    fixture.componentInstance.openAnnulAttempt({
      attemptId: 'att-1',
      attemptTitle: 'Intento 1',
      challengeId: 'c1',
      challengeTitle: 'Loops TP',
    });
    fixture.detectChanges();

    fixture.componentInstance.confirmAnnulAttempt('Medical leave');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(annulAttempt).toHaveBeenCalledWith(
      { challengeId: 'c1', cohortId: 'cohort-1' },
      'att-1',
      'Medical leave',
    );
    expect(cacheClearedCount).toBe(1);
    expect(toastSuccess).toHaveBeenCalledWith('Intento cancelado.');
  });

  it('prefetches next page when available and does not crash if prefetch fails', async () => {
    loadPage = () =>
      of(
        makePage({
          pagination: { page: 0, size: 10, totalElements: 20, totalPages: 2 },
        }),
      );

    await render();
    expect(prefetchedQueries.some(q => q.page === 1)).toBe(true);
  });

  it('exports CSV walking batches, narrows with challenge filter, and ignores double-click', async () => {
    await render();
    const gradesService = TestBed.inject(CohortGradesService);
    let batchCalls = 0;
    const page0$ = new Subject<{
      rows: GradebookRow[];
      page: number;
      size: number;
      totalElements: number;
      totalPages: number;
    }>();

    vi.spyOn(gradesService, 'loadGradebookBatch').mockImplementation(
      (query: GradebookPageQuery) => {
        batchCalls++;
        if (query.page === 0) {
          return page0$;
        }
        return of({
          rows: [
            {
              student: { userId: 'u2', fullName: 'Luis Gómez', studentNumber: '413', groupIds: [] },
              finalScore: 70,
              status: 'APPROVED' as const,
              cells: [
                { challengeId: 'c1', score: 70, state: 'passed' as const },
                { challengeId: 'c2', score: 60, state: 'passed' as const },
              ],
              passedChallenges: 2,
              pendingCorrections: 0,
            },
          ],
          page: 1,
          size: 100,
          totalElements: 2,
          totalPages: 2,
        });
      },
    );

    fixture.componentInstance.setChallengeFilter('c1');
    fixture.detectChanges();

    // First click starts export
    fixture.componentInstance.exportCsv();
    expect(fixture.componentInstance.exporting()).toBe(true);
    expect(batchCalls).toBe(1);

    // Immediate second click should be ignored while export is pending
    fixture.componentInstance.exportCsv();
    expect(batchCalls).toBe(1);

    // Complete first batch
    page0$.next({
      rows: [
        {
          student: { userId: 'u1', fullName: 'Ana Pérez', studentNumber: '412', groupIds: [] },
          finalScore: 80,
          status: 'APPROVED' as const,
          cells: [
            { challengeId: 'c1', score: 80, state: 'passed' as const },
            { challengeId: 'c2', score: 90, state: 'passed' as const },
          ],
          passedChallenges: 2,
          pendingCorrections: 0,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 2,
    });
    page0$.complete();

    fixture.detectChanges();
    await fixture.whenStable();

    expect(batchCalls).toBe(2);
    expect(saveBlob).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledWith('Se descargó el CSV con 2 alumnos.');
  });

  it('cancels export and notifies once when a batch fails', async () => {
    await render();
    const gradesService = TestBed.inject(CohortGradesService);
    vi.spyOn(gradesService, 'loadGradebookBatch').mockReturnValue(
      throwError(() => new Error('Batch network error')),
    );

    fixture.componentInstance.exportCsv();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(saveBlob).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      'No pudimos exportar las calificaciones. Probá de nuevo.',
    );
    expect(fixture.componentInstance.exporting()).toBe(false);
  });

  describe('background refresh', () => {
    const REFRESH_MS = 15_000;
    let visibility: DocumentVisibilityState;

    const tick = async (ms = REFRESH_MS): Promise<void> => {
      vi.advanceTimersByTime(ms);
      await fixture.whenStable();
      fixture.detectChanges();
    };

    /** A read that never ends keeps the page unstable, so these tests only let the microtasks run. */
    const flush = async (): Promise<void> => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
      fixture.detectChanges();
    };
    const tickWhileReading = async (ms = REFRESH_MS): Promise<void> => {
      vi.advanceTimersByTime(ms);
      await flush();
    };

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => visibility,
      });
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      vi.useRealTimers();
      Reflect.deleteProperty(document, 'visibilityState');
    });

    it('reads the grades again every 15 seconds, dropping the pages it kept first', async () => {
      await render();
      const reads = queryHistory.length;
      const cleared = cacheClearedCount;

      await tick();

      expect(queryHistory.length).toBe(reads + 1);
      expect(cacheClearedCount).toBe(cleared + 1);
    });

    it('reads nothing while the tab is hidden, and reads at once when it is shown again', async () => {
      const host = await render();
      const reads = queryHistory.length;

      visibility = 'hidden';
      await tick(REFRESH_MS * 2);
      expect(queryHistory.length).toBe(reads);

      visibility = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(queryHistory.length).toBe(reads + 1);
      expect(host.querySelector('.results')).not.toBeNull();
    });

    it('does not pile up reads while one is still running', async () => {
      await render();
      const reads = queryHistory.length;
      loadPage = () => new Subject<GradebookPage>();

      await tickWhileReading();
      await tickWhileReading();
      await tickWhileReading();

      expect(queryHistory.length).toBe(reads + 1);
    });

    it('keeps the rows on screen while it reads, and does not mark the results as busy', async () => {
      const host = await render();
      loadPage = () => new Subject<GradebookPage>();

      await tickWhileReading();

      expect(host.querySelector('generic-skeleton')).toBeNull();
      expect(text(host)).toContain('Pérez, Ana');
      expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('false');
    });

    it('does mark the results as busy when the professor asks for another page of data', async () => {
      const host = await render();
      loadPage = () => new Subject<GradebookPage>();

      fixture.componentInstance.setGroupId('g1');
      await flush();

      expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
    });

    it('does not raise the error callout when a read it made by itself fails, and recovers on the next', async () => {
      const host = await render();
      loadPage = () => throwError(() => new Error('Network blip'));

      await tick();

      expect(host.querySelector('generic-callout')).toBeNull();
      expect(text(host)).toContain('Pérez, Ana');

      loadPage = () => of(makePage());
      await tick();

      expect(host.querySelector('generic-callout')).toBeNull();
      expect(text(host)).toContain('Pérez, Ana');
    });

    it('still raises the error callout when a read the professor asked for fails after a silent failure', async () => {
      const host = await render();
      loadPage = () => throwError(() => new Error('Network blip'));
      await tick();
      expect(host.querySelector('generic-callout')).toBeNull();

      const asked = new Subject<GradebookPage>();
      loadPage = () => asked;
      fixture.componentInstance.page.set(1);
      await flush();
      asked.error(new Error('Network blip'));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(host.querySelector('generic-callout')).not.toBeNull();
    });

    it('reads the open student breakdown again too', async () => {
      await render();
      fixture.componentInstance.selectedStudentId.set('u1');
      fixture.detectChanges();
      await fixture.whenStable();
      const reads = breakdownRequests.length;

      await tick();

      expect(breakdownRequests.length).toBe(reads + 1);
    });

    it('does not read a breakdown when no student is open', async () => {
      await render();
      const reads = breakdownRequests.length;

      await tick();

      expect(breakdownRequests.length).toBe(reads);
    });
  });
>>>>>>> origin/develop
});
