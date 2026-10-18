import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { GradebookColumn, GradebookRow } from '../../data-access/cohort-grades.models';
import { CohortGradesTableComponent } from './cohort-grades-table.component';

const columns: GradebookColumn[] = [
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
    title: 'Extra quiz',
    sectionId: 's1',
    sectionName: 'Unit 1',
    mandatory: false,
    approvalThreshold: 60,
  },
];

const rows: GradebookRow[] = [
  {
    student: { userId: 'u1', fullName: 'Pérez, Ana', studentNumber: '41200', groupIds: [] },
    finalScore: 75.5,
    status: 'APPROVED',
    cells: [
      { challengeId: 'c1', score: 75.5, state: 'passed' },
      { challengeId: 'c2', score: null, state: 'pendingCorrection' },
    ],
    passedChallenges: 1,
    pendingCorrections: 1,
  },
  {
    student: { userId: 'u2', fullName: 'Gómez, Luis', studentNumber: null, groupIds: [] },
    finalScore: null,
    status: 'NOT_STARTED',
    cells: [
      { challengeId: 'c1', score: null, state: 'notStarted' },
      { challengeId: 'c2', score: null, state: 'notStarted' },
    ],
    passedChallenges: 0,
    pendingCorrections: 0,
  },
];

describe('CohortGradesTableComponent', () => {
  let fixture: ComponentFixture<CohortGradesTableComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGradesTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortGradesTableComponent);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;
  });

  const text = (element: Element | null | undefined): string =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('renders a captioned table with a column per challenge, marking the mandatory ones', () => {
    expect(text(host.querySelector('caption'))).toBe('Calificaciones de los alumnos por desafío');
    const headers = Array.from(host.querySelectorAll('th')).map(text);
    expect(headers).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Alumno'),
        expect.stringContaining('Loops TP (obligatorio)'),
        expect.stringContaining('Extra quiz'),
        expect.stringContaining('Nota final'),
        expect.stringContaining('Estado'),
      ]),
    );
    expect(headers.some(header => header.includes('Extra quiz (obligatorio)'))).toBe(false);
  });

  it('shows the score in the active locale and spells the state for screen readers', () => {
    const firstRow = host.querySelectorAll('tbody tr')[0];
    expect(text(firstRow)).toContain('Pérez, Ana');
    expect(text(firstRow)).toContain('Legajo 41200');
    expect(text(firstRow)).toContain('75,5');
    const spoken = Array.from(firstRow.querySelectorAll('.visually-hidden')).map(text);
    expect(spoken).toEqual(['Loops TP: 75,5, Aprobado', 'Extra quiz: Pendiente de corrección']);
    expect(text(firstRow)).toContain('Aprobado');
  });

  it('shows short states and a missing grade for a student without attempts', () => {
    const secondRow = host.querySelectorAll('tbody tr')[1];
    expect(text(secondRow)).toContain('Sin legajo');
    expect(text(secondRow)).toContain('Sin nota');
    expect(text(secondRow)).toContain('Sin empezar');
    expect(Array.from(secondRow.querySelectorAll('.visually-hidden')).map(text)).toEqual([
      'Loops TP: Sin empezar',
      'Extra quiz: Sin empezar',
    ]);
  });

  it('never paginates inside the table: the page owns pagination', () => {
    expect(host.querySelector('generic-pagination')).toBeNull();
  });
});
