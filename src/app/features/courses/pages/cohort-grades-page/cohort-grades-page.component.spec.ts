import { signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { ExportService } from '../../../../core/services/export.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { SubmissionTrackingService } from '../../../challenges/data-access/submission-tracking.service';
import {
  CourseGradeBreakdown,
  GradeBreakdownContext,
  GradebookSnapshot,
} from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { CohortGradesPageComponent } from './cohort-grades-page.component';

const snapshot = (overrides: Partial<GradebookSnapshot> = {}): GradebookSnapshot => ({
  columns: [
    {
      challengeId: 'c1',
      title: 'Loops TP',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: true,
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
  ...overrides,
});

describe('CohortGradesPageComponent', () => {
  let fixture: ComponentFixture<CohortGradesPageComponent>;
  let load: () => Observable<GradebookSnapshot>;
  let loads: number;
  let breakdownRequests: GradeBreakdownContext[];
  const saveBlob = vi.fn<(blob: Blob, filename: string) => void>();
  const showToast = vi.fn();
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

  /** Renders the page; `settle` waits for the gradebook load, which a pending load never ends. */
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
            gradebook: () =>
              rxResource({
                stream: () => {
                  loads++;
                  return load();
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
          },
        },
        { provide: SubmissionTrackingService, useValue: { annul: annulAttempt } },
        { provide: ExportService, useValue: { saveBlob: saveBlob } },
        { provide: ToastService, useValue: { show: showToast, toasts: signal([]) } },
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
    loads = 0;
    isProfessor = true;
    mayCorrectTheory = true;
    breakdownRequests = [];
    saveBlob.mockClear();
    showToast.mockClear();
    annulAttempt.mockClear();
    load = () => of(snapshot());
    try {
      localStorage.removeItem('tpi.view.courses.grades');
    } catch {
      // Storage may be unavailable in the test environment.
    }
  });
  afterEach(() => TestBed.resetTestingModule());

  it('shows a busy skeleton and announces the load while the gradebook loads', async () => {
    const pending = new Subject<GradebookSnapshot>();
    load = () => pending;
    const host = await render(false);

    expect(host.querySelector('[aria-busy="true"] generic-skeleton')).not.toBeNull();
    expect(text(host.querySelector('[aria-live="polite"]'))).toBe('Cargando calificaciones…');
  });

  it('opens as a list with the grading policy tooltip and the grid, without a pager for one page', async () => {
    const host = await render();

    expect(fixture.componentInstance.helpText()).toBe(
      'Calculadas por el Motor de Desafíos. Nota final: promedio de los desafíos obligatorios; aprueba con más de 60.',
    );
    expect(host.querySelector('.title-row .help-trigger')?.getAttribute('aria-label')).toBe(
      'Cómo se calculan las calificaciones',
    );
    // Both views stay rendered (phones always get the cards); the selected one is shown.
    expect(host.querySelector('.is-selected app-cohort-grades-table')).not.toBeNull();
    expect(host.querySelector('.is-selected app-cohort-grades-cards')).toBeNull();
    expect(host.querySelector('generic-pagination')).toBeNull();
    expect(text(host.querySelector('[aria-live="polite"]'))).toBe('Se muestran 2 alumnos.');
  });

  it('switches to cards and remembers the choice', async () => {
    const host = await render();

    fixture.componentInstance.viewMode.set('cards');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host.querySelector('.is-selected app-cohort-grades-cards')).not.toBeNull();
    expect(host.querySelector('.is-selected app-cohort-grades-table')).toBeNull();
    expect(localStorage.getItem('tpi.view.courses.grades')).toBe('cards');
  });

  it('narrows locally by group and explains when nothing matches, offering to clear filters', async () => {
    const host = await render();
    const page = fixture.componentInstance;

    page.groupId.set('g2');
    fixture.detectChanges();
    expect(page.visibleRows().map(row => row.student.userId)).toEqual(['u2']);
    expect(loads).toBe(1);

    page.search.set('nobody');
    fixture.detectChanges();
    expect(text(host.querySelector('.results'))).toContain(
      'Ningún alumno coincide con los filtros',
    );

    page.clearFilters();
    fixture.detectChanges();
    expect(page.visibleRows()).toHaveLength(2);
  });

  it('pages a cohort of more than 10 students with the kit pager', async () => {
    const students = Array.from({ length: 25 }, (_, index) => ({
      userId: 'u' + index,
      fullName: 'Alumno ' + index,
      studentNumber: null,
      groupIds: [],
    }));
    load = () => of(snapshot({ students }));
    const host = await render();

    expect(host.querySelector('.pagination generic-pagination')).not.toBeNull();
    expect(fixture.componentInstance.pageRows()).toHaveLength(10);
  });

  it('restores the student and roster page when returning from attempt telemetry', async () => {
    const students = Array.from({ length: 25 }, (_, index) => ({
      userId: 'u' + index,
      fullName: 'Alumno ' + String(index).padStart(2, '0'),
      studentNumber: null,
      groupIds: [],
    }));
    load = () => of(snapshot({ students }));
    await render();
    fixture.componentRef.setInput('studentId', 'u24');
    fixture.componentRef.setInput('challengeId', 'c1');
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(2);
    expect(fixture.componentInstance.selectedStudentId()).toBe('u24');
    expect(fixture.componentInstance.challengeId()).toBe('c1');
    expect(fixture.componentInstance.challengeFilter()).toBe('c1');
  });

  it('narrows the displayed grade details to the selected challenge without dropping students', async () => {
    const base = snapshot();
    load = () =>
      of({
        ...base,
        columns: [
          { ...base.columns[0], contentType: 'PRACTICAL' },
          {
            challengeId: 'c2',
            title: 'Quiz Teórico 1',
            sectionId: 's2',
            sectionName: 'Unit 2',
            mandatory: true,
            approvalThreshold: 60,
            contentType: 'THEORETICAL',
          },
        ],
      });
    await render();
    const page = fixture.componentInstance;

    expect(page.shownColumns().map(column => column.challengeId)).toEqual(['c1', 'c2']);
    expect(page.shownPageRows()[0].cells.map(cell => cell.challengeId)).toEqual(['c1', 'c2']);
    expect(page.shownPageRows()[0].passedChallenges).toBe(1);
    expect(page.columns()).toHaveLength(2);

    page.challengeFilter.set('c2');
    fixture.detectChanges();
    expect(page.visibleRows()).toHaveLength(2);
    expect(page.shownColumns().map(column => column.challengeId)).toEqual(['c2']);
    expect(page.shownPageRows()[0].cells.map(cell => cell.challengeId)).toEqual(['c2']);
    expect(page.shownPageRows()[0].passedChallenges).toBe(0);
  });

  it('goes back to the first page when a filter changes', async () => {
    await render();
    const page = fixture.componentInstance;

    page.page.set(1);
    page.groupId.set('g2');

    expect(page.page()).toBe(0);
  });

  it('shows a retryable error without throwing from the failed resource', async () => {
    load = () => throwError(() => new Error('down'));
    const host = await render();

    expect(text(host)).toContain('No pudimos cargar las calificaciones');
    load = () => of(snapshot());
    fixture.componentInstance.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(loads).toBe(2);
    expect(host.querySelector('app-cohort-grades-table')).not.toBeNull();
  });

  it('shows the failure as an announced error state with its retry inside', async () => {
    load = () => throwError(() => new Error('down'));
    const host = await render();

    const state = host.querySelector('app-error-state');
    expect(state?.querySelector('[role="alert"]')).not.toBeNull();
    const retry = Array.from(state?.querySelectorAll('button') ?? []).find(button =>
      button.textContent?.includes('Reintentar'),
    );
    expect(retry).toBeDefined();

    load = () => of(snapshot());
    retry!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(loads).toBe(2);
    expect(host.querySelector('app-error-state')).toBeNull();
  });

  it('explains an empty course: no challenges to grade', async () => {
    load = () => of(snapshot({ columns: [], matrix: null }));
    const host = await render();

    expect(text(host)).toContain('Todavía no hay desafíos para calificar');
    expect(host.querySelector('app-cohort-grades-toolbar')).toBeNull();
  });

  it('explains a course without validated students', async () => {
    load = () => of(snapshot({ students: [] }));
    const host = await render();

    expect(text(host)).toContain('Todavía no hay alumnos en el curso');
  });

  it('opens the breakdown of the picked student in a drawer, keeps the grid under it and closes it', async () => {
    const host = await render();
    const page = fixture.componentInstance;

    host
      .querySelector<HTMLButtonElement>('app-cohort-grades-table button[data-student="u1"]')
      ?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.selectedStudentId()).toBe('u1');
    expect(page.selectedStudent()?.student.fullName).toBe('Pérez, Ana');
    expect(breakdownRequests).toHaveLength(1);
    expect(breakdownRequests[0]).toMatchObject({ cohortId: 'cohort-1', studentId: 'u1' });
    expect(breakdownRequests[0].columns.map(column => column.challengeId)).toEqual(['c1']);
    expect(page.breakdownState()).toBe('ready');

    const drawer = host.querySelector<HTMLElement>('generic-drawer');
    expect(drawer).not.toBeNull();
    expect(drawer?.querySelector('.tpi-drawer-head h2')?.textContent?.trim()).toBe('Pérez, Ana');
    expect(drawer?.querySelector('.tpi-drawer-head p')?.textContent?.trim()).toBe('Legajo 41200');
    expect(drawer?.querySelector('app-cohort-grade-breakdown')).not.toBeNull();
    // The page behind the drawer keeps its context: the grid is still mounted.
    expect(host.querySelector('app-cohort-grades-table')).not.toBeNull();
    expect(host.querySelector('app-cohort-grades-table app-cohort-grade-breakdown')).toBeNull();

    // Every way out of the drawer (✕, backdrop, Escape) emits `closed`, resetting the selection.
    drawer?.querySelector<HTMLButtonElement>('.tpi-drawer-head .tpi-icon-btn')?.click();
    fixture.detectChanges();
    expect(page.selectedStudentId()).toBeNull();
    expect(host.querySelector('generic-drawer .overlay')).toBeNull();
    expect(host.querySelector('app-cohort-grade-breakdown')).toBeNull();
  });

  it('closes the open breakdown when a filter changes', async () => {
    await render();
    const page = fixture.componentInstance;

    page.selectStudent('u1');
    page.groupId.set('g2');

    expect(page.selectedStudentId()).toBeNull();
  });

  it('walks the roster from the drawer navigation bar, which knows the position and the ends', async () => {
    const host = await render();
    const page = fixture.componentInstance;

    page.selectStudent('u1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const nav = (): HTMLElement | null =>
      host.querySelector<HTMLElement>('generic-drawer .drawer-nav');
    const button = (label: string): HTMLButtonElement | undefined =>
      Array.from(nav()?.querySelectorAll<HTMLButtonElement>('generic-button button') ?? []).find(
        element => element.getAttribute('aria-label') === label,
      );

    expect(text(nav()?.querySelector('.drawer-counter') ?? null)).toBe('Estudiante 1 de 2');
    expect(button('Estudiante anterior')?.disabled).toBe(true);
    expect(button('Estudiante siguiente')?.disabled).toBe(false);

    button('Estudiante siguiente')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.selectedStudentId()).toBe('u2');
    expect(page.selectedStudent()?.student.fullName).toBe('Gómez, Luis');
    expect(text(nav()?.querySelector('.drawer-counter') ?? null)).toBe('Estudiante 2 de 2');
    expect(button('Estudiante siguiente')?.disabled).toBe(true);

    button('Estudiante anterior')?.click();
    fixture.detectChanges();

    expect(page.selectedStudentId()).toBe('u1');
  });

  it('moves between students with the arrow keys only while the drawer is open', async () => {
    const students = Array.from({ length: 12 }, (_, index) => ({
      userId: 'u' + index,
      fullName: 'Alumno ' + String(index).padStart(2, '0'),
      studentNumber: null,
      groupIds: [],
    }));
    load = () => of(snapshot({ students }));
    await render();
    const page = fixture.componentInstance;
    const arrow = (key: string, target: EventTarget = document): void => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    };

    // With the drawer closed the keys belong to the grid.
    arrow('ArrowRight');
    expect(page.selectedStudentId()).toBeNull();

    page.selectStudent('u9');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    arrow('ArrowRight');
    expect(page.selectedStudentId()).toBe('u10');
    // Following the student also turns the page behind the drawer.
    expect(page.page()).toBe(1);

    arrow('ArrowLeft');
    expect(page.selectedStudentId()).toBe('u9');
    expect(page.page()).toBe(0);

    // A field keeps its own arrow keys.
    const input = document.createElement('input');
    document.body.appendChild(input);
    arrow('ArrowRight', input);
    input.remove();
    expect(page.selectedStudentId()).toBe('u9');
  });

  it('lets a professor reach the submissions of each challenge and the ones to review', async () => {
    await render();
    const page = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(page.reviewQueueLink()).toBe('/courses/cohort-1/review-queue');
    expect(page.submissionItems()).toEqual([{ id: 'c1', label: 'Loops TP' }]);
    page.openSubmissions('c1');

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c1', 'tracking'], {
      queryParams: { cohortId: 'cohort-1' },
    });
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
    expect(fixture.componentInstance.submissionItems()).toEqual([{ id: 'c1', label: 'Loops TP' }]);
  });

  it('hides the submissions menu from a course manager', async () => {
    isProfessor = false;
    await render();

    expect(fixture.componentInstance.submissionItems()).toEqual([]);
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
});
