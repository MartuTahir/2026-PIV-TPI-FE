import { signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { GradebookSnapshot } from '../../data-access/cohort-grades.models';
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

  /** Renders the page; `settle` waits for the gradebook load, which a pending load never ends. */
  const render = async (settle = true): Promise<HTMLElement> => {
    await TestBed.configureTestingModule({
      imports: [CohortGradesPageComponent],
      providers: [
        provideSpanishI18n(),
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
          },
        },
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

  it('opens as a list with the grading policy, the grid and a centered pager', async () => {
    const host = await render();

    expect(text(host.querySelector('.policy'))).toContain(
      'Nota final: promedio de los desafíos obligatorios. Umbral de aprobación: 60.',
    );
    expect(host.querySelector('app-cohort-grades-table')).not.toBeNull();
    expect(host.querySelector('app-cohort-grades-cards')).toBeNull();
    expect(host.querySelector('.pagination generic-pagination')).not.toBeNull();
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

  it('goes back to the first page when a filter changes', async () => {
    await render();
    const page = fixture.componentInstance;

    page.pageSize.set(10);
    page.page.set(1);
    page.onlyPending.set(true);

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
});
