import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { GradebookSnapshot } from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { CohortSubmissionsPageComponent } from './cohort-submissions-page.component';

const snapshot = (): GradebookSnapshot => ({
  columns: [
    {
      challengeId: 'c1',
      title: 'Loops TP',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: true,
      approvalThreshold: null,
      contentType: 'PRACTICAL',
    },
    {
      challengeId: 'c2',
      title: 'Theory quiz',
      sectionId: 's1',
      sectionName: 'Unit 1',
      mandatory: true,
      approvalThreshold: null,
      contentType: 'THEORETICAL',
    },
  ],
  students: [
    { userId: 'a', fullName: 'Ana', studentNumber: null, groupIds: [] },
    { userId: 'b', fullName: 'Beto', studentNumber: null, groupIds: [] },
  ],
  matrix: {
    courseId: 'cohort-1',
    calculatedAt: null,
    rule: 'AVERAGE_MANDATORY',
    approvalThreshold: 60,
    challenges: [],
    rows: [
      {
        studentId: 'a',
        status: 'IN_PROGRESS',
        finalScore: null,
        cells: [
          {
            challengeId: 'c2',
            countedScore: null,
            countedAttemptId: null,
            verdict: null,
            status: 'IN_PROGRESS',
            attemptsUsed: 1,
            pendingCorrection: true,
          },
        ],
      },
    ],
  },
});

describe('CohortSubmissionsPageComponent', () => {
  let fixture: ComponentFixture<CohortSubmissionsPageComponent>;
  const value = signal<GradebookSnapshot | undefined>(undefined);
  const status = signal<'loading' | 'resolved' | 'error'>('loading');
  const reload = vi.fn();

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    value.set(undefined);
    status.set('loading');
    reload.mockReset();
    await TestBed.configureTestingModule({
      imports: [CohortSubmissionsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'cohort-1' }) } },
        {
          provide: CohortGradesService,
          useValue: {
            gradebook: (): object => ({
              hasValue: (): boolean => value() !== undefined,
              value,
              status,
              reload,
            }),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortSubmissionsPageComponent);
  });

  it('lists every challenge with its counts, the one with pending corrections first', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const rows = fixture.componentInstance.tableRows();
    expect(rows.map(row => row['id'])).toEqual(['c2', 'c1']);
    expect(rows).toEqual([
      { id: 'c2', challenge: 'Theory quiz', type: 'Teórico', submitted: 1, passed: 0, pending: 1 },
      { id: 'c1', challenge: 'Loops TP', type: 'Práctico', submitted: 0, passed: 0, pending: 0 },
    ]);
    expect(text()).toContain('Entregas');
    expect(text()).toContain('Loops TP');
  });

  it('goes back to the grades of the course', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const back = (fixture.nativeElement as HTMLElement).querySelector(
      'a[href="/courses/cohort-1/grades"]',
    );
    expect(back?.textContent).toContain('Calificaciones');
  });

  it('renders the table in the page body, not in the header actions slot', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    // app-page projects anything matching [actions] into its header; the table binds [actions].
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-table')).not.toBeNull();
    expect(host.querySelector('header generic-table')).toBeNull();
  });

  it('opens the tracking of a challenge in this course', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.open({ id: 'c1' });

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c1', 'tracking'], {
      queryParams: { cohortId: 'cohort-1' },
    });
  });

  it('opens the tracking when a row is clicked, and names the button "Ver seguimiento"', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(fixture.componentInstance.actions()[0].label).toBe('Ver seguimiento');
    const firstCell = (fixture.nativeElement as HTMLElement).querySelector('tbody tr td');
    (firstCell as HTMLElement).click();

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'c2', 'tracking'], {
      queryParams: { cohortId: 'cohort-1' },
    });
  });

  it('shows the counts as badges, the pending ones highlighted only when there are any', () => {
    value.set(snapshot());
    status.set('resolved');
    fixture.detectChanges();

    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    const badges = (row: Element): string[] =>
      Array.from(row.querySelectorAll('generic-badge'), badge => badge.textContent?.trim() ?? '');
    // The cell template receives the whole row: each badge shows its own count, never the row object.
    expect(badges(rows[0])).toEqual(['1', '0', '1']);
    expect(badges(rows[1])).toEqual(['0', '0', '0']);
    expect(fixture.componentInstance.pendingTone({ pending: 1 })).toBe('gold');
    expect(fixture.componentInstance.pendingTone({ pending: 0 })).toBe('neutral');
  });

  it('pages the challenges ten at a time', () => {
    const base = snapshot();
    const columns = Array.from({ length: 12 }, (_, i) => ({
      ...base.columns[0],
      challengeId: 'c' + i,
      title: 'Challenge ' + i,
    }));
    value.set({ ...base, columns, matrix: null });
    status.set('resolved');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(10);
  });

  it('says so when the course has no challenges', () => {
    value.set({ ...snapshot(), columns: [] });
    status.set('resolved');
    fixture.detectChanges();

    expect(text()).toContain('Este curso todavía no tiene desafíos');
  });

  it('offers a retry when the gradebook cannot be read', () => {
    status.set('error');
    fixture.detectChanges();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('No se pudieron cargar las entregas');
  });
});
