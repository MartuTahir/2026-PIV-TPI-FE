import { signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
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
  let isProfessor = true;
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
            can: (capability: string) => isProfessor && capability === 'correctAttempts',
          },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'cohort-1', courseBaseName: 'Programación IV' }) },
        },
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
        { provide: BLOB_SAVER, useValue: saveBlob },
        { provide: ToastService, useValue: { show: showToast } },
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
    breakdownRequests = [];
    saveBlob.mockClear();
    showToast.mockClear();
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

  it('opens as a list with the grading policy and the grid, without a pager for one page', async () => {
    const host = await render();

    expect(text(host.querySelector('.tab-header-description'))).toBe(
      'Consultá resultados, entregas y estado de los alumnos del curso.',
    );
    // The grading policy moved to the ⓘ next to the title.
    expect(fixture.componentInstance.policy()).toBe(
      'Nota final: promedio de los desafíos obligatorios; aprueba con más de 60.',
    );
    expect(host.querySelector('app-cohort-grades-table')).not.toBeNull();
    expect(host.querySelector('app-cohort-grades-cards')).toBeNull();
    expect(host.querySelector('generic-pagination')).toBeNull();
    expect(text(host.querySelector('[aria-live="polite"]'))).toBe('Se muestran 2 alumnos.');
  });

  it('switches to cards and remembers the choice', async () => {
    const host = await render();

    fixture.componentInstance.viewMode.set('cards');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(host.querySelector('app-cohort-grades-cards')).not.toBeNull();
    expect(host.querySelector('app-cohort-grades-table')).toBeNull();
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
  });

  it('shows only the challenges of the chosen section, keeping each cell under its column', async () => {
    const base = snapshot();
    load = () =>
      of({
        ...base,
        columns: [
          ...base.columns,
          {
            challengeId: 'c2',
            title: 'Arrays TP',
            sectionId: 's2',
            sectionName: 'Unit 2',
            mandatory: true,
            approvalThreshold: 60,
          },
        ],
      });
    await render();
    const page = fixture.componentInstance;

    expect(page.sectionOptions().map(option => option.label)).toEqual([
      'Todas las secciones',
      'Unit 1',
      'Unit 2',
    ]);
    page.sectionId.set('s2');

    expect(page.shownColumns().map(column => column.challengeId)).toEqual(['c2']);
    expect(page.shownPageRows()[0].cells.map(cell => cell.challengeId)).toEqual(['c2']);
    expect(page.columns()).toHaveLength(2);
  });

  it('goes back to the first page when a filter changes', async () => {
    await render();
    const page = fixture.componentInstance;

    page.page.set(1);
    page.status.set('APPROVED');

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

  it('opens the breakdown of the picked student under their row and closes it', async () => {
    const host = await render();
    const page = fixture.componentInstance;

    host
      .querySelector<HTMLButtonElement>('app-cohort-grades-table button[data-student="u1"]')
      ?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.selectedStudentId()).toBe('u1');
    expect(breakdownRequests).toHaveLength(1);
    expect(breakdownRequests[0]).toMatchObject({ cohortId: 'cohort-1', studentId: 'u1' });
    expect(breakdownRequests[0].columns.map(column => column.challengeId)).toEqual(['c1']);
    expect(page.breakdownState()).toBe('ready');
    expect(host.querySelector('generic-drawer')).toBeNull();
    expect(host.querySelector('app-cohort-grades-table app-cohort-grade-breakdown')).not.toBeNull();

    page.selectStudent(null);
    fixture.detectChanges();
    expect(page.selectedStudentId()).toBeNull();
    expect(host.querySelector('app-cohort-grade-breakdown')).toBeNull();
  });

  it('closes the open breakdown when a filter changes', async () => {
    await render();
    const page = fixture.componentInstance;

    page.selectStudent('u1');
    page.status.set('APPROVED');

    expect(page.selectedStudentId()).toBeNull();
  });

  it('lets a professor reach the correction queue and the submissions of each challenge', async () => {
    await render();
    const page = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(page.correctionsLink()).toBe('/courses/cohort-1/grades/corrections');
    expect(page.submissionItems()).toEqual([{ id: 'c1', label: 'Loops TP' }]);
    page.openSubmissions('c1');

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c1', 'tracking'], {
      queryParams: { cohortId: 'cohort-1' },
    });
  });

  it('hides the correction shortcuts from a course manager', async () => {
    isProfessor = false;
    await render();

    expect(fixture.componentInstance.correctionsLink()).toBeNull();
    expect(fixture.componentInstance.submissionItems()).toEqual([]);
  });

  it('exports the filtered students, every page, as a CSV file', async () => {
    await render();
    const page = fixture.componentInstance;

    page.groupId.set('g1');
    page.exportCsv();

    expect(saveBlob).toHaveBeenCalledTimes(1);
    const [blob, filename] = saveBlob.mock.calls[0];
    expect(filename).toMatch(/^calificaciones-programacion-iv-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(filename).not.toContain('cohort-1');
    const csv = await blob.text();
    expect(csv).toContain('Alumno;Legajo;Loops TP;Nota final;Estado');
    expect(csv).toContain('Pérez, Ana');
    expect(csv).not.toContain('Gómez, Luis');
    expect(showToast).toHaveBeenCalledWith('Se descargó el CSV con 1 alumnos.', { tone: 'green' });
  });
});
