import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  AttendanceMyHistory,
  AttendanceStatus,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { AttendanceStudentPageComponent } from './attendance-student-page.component';

const statuses: AttendanceStatus[] = [
  {
    id: 'present',
    code: 'PRESENT',
    name: 'Presente',
    letter: 'P',
    color: 'GREEN',
    value: 1,
    systemDefined: true,
    active: true,
    sortOrder: 0,
  },
  {
    id: 'absent',
    code: 'ABSENT',
    name: 'Ausente',
    letter: 'A',
    color: 'RED',
    value: 0,
    systemDefined: true,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'late',
    code: 'LATE',
    name: 'Llegó tarde',
    letter: 'T',
    color: 'AMBER',
    value: 1,
    systemDefined: false,
    active: true,
    sortOrder: 2,
  },
];

const history: AttendanceMyHistory = {
  classes: [
    {
      id: 'c1',
      courseCohortId: 'cohort-1',
      classDate: '2026-10-13',
      method: 'MANUAL',
      status: 'CLOSED',
    },
    {
      id: 'c2',
      courseCohortId: 'cohort-1',
      classDate: '2026-10-14',
      label: 'Tarde',
      method: 'MANUAL',
      status: 'CLOSED',
    },
  ],
  statuses,
  statusByClass: { c1: 'present' },
  tagsByClass: { c1: ['late'] },
  observationByClass: { c1: 'Avisó que llegaba tarde' },
  classesGiven: 2,
  absences: 1,
  attendancePercent: 50,
  flagged: false,
  observation: 'Justificó dos faltas por salud',
};

describe('AttendanceStudentPageComponent', () => {
  let fixture: ComponentFixture<AttendanceStudentPageComponent>;
  let value: ReturnType<typeof signal<AttendanceMyHistory | undefined>>;
  let error: ReturnType<typeof signal<unknown>>;
  const reload = vi.fn();

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    value = signal<AttendanceMyHistory | undefined>(history);
    error = signal<unknown>(undefined);
    reload.mockReset();
    await TestBed.configureTestingModule({
      imports: [AttendanceStudentPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AttendanceService,
          useValue: {
            myHistory: (): unknown => ({ value, isLoading: signal(false), error, reload }),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AttendanceStudentPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
  });

  it('shows the totals of the student', () => {
    expect(host().textContent).toContain('Clases');
    expect(host().textContent).toContain('50%');
    expect(host().textContent).toContain('Mis faltas');
  });

  it('draws one column per class with present or absent, and the tags of the class', () => {
    expect(host().textContent).toContain('13/10');
    expect(host().textContent).toContain('14/10 · Tarde');
    const cells = host().querySelectorAll('tbody .cell');
    expect(cells.length).toBe(2);
    expect(cells[0].textContent).toContain('P');
    expect(cells[0].textContent).toContain('T');
    // A class without a saved mark is absent, never "unmarked".
    expect(cells[1].textContent).toContain('A');
    expect(cells[1].textContent).not.toContain('–');
  });

  it('lists present, absent and the tags in the legend, without an unmarked state', () => {
    const legend = host().querySelector('ul.legend')!;

    expect(legend.textContent).toContain('Presente');
    expect(legend.textContent).toContain('Ausente');
    expect(legend.textContent).toContain('Llegó tarde');
    expect(host().textContent).not.toContain('Sin marcar');
  });

  it('opens the note of a class in a read only window, from the icon of that class', () => {
    const windows = host().querySelectorAll('tbody app-attendance-observation');

    expect(windows.length).toBe(1);
    expect(windows[0].closest('td')?.textContent).toContain('P');
    expect(host().querySelector('.observations')).toBeNull();
  });

  it('shows no note window in the classes without a note', () => {
    value.set({ ...history, observationByClass: {} });
    fixture.detectChanges();

    expect(host().querySelectorAll('app-attendance-observation').length).toBe(0);
  });

  it('shows an empty state when there are no classes', () => {
    value.set({ ...history, classes: [], statusByClass: {}, classesGiven: 0 });
    fixture.detectChanges();

    expect(host().textContent).toContain('Todavía no hay clases registradas.');
  });

  it('shows no alert while the student is under the absence limit', () => {
    expect(host().querySelectorAll('.alert-mark').length).toBe(0);
  });

  it('marks the absences and the percentage with an alert icon once the limit is reached', () => {
    value.set({ ...history, flagged: true });
    fixture.detectChanges();
    const marks = host().querySelectorAll('.stat .alert-mark');

    expect(marks.length).toBe(2);
    expect(marks[0].querySelector('generic-icon')).not.toBeNull();
    expect(marks[0].querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Estás en alerta por faltas',
    );
  });

  it('shows the general note about the absences under the alert icon once the limit is reached', () => {
    value.set({ ...history, flagged: true });
    fixture.detectChanges();
    const stack = host().querySelector('.stat .alert-mark')!;

    expect(stack.querySelector('generic-icon')).not.toBeNull();
    const notes = stack.querySelector('app-attendance-observation');
    expect(notes).not.toBeNull();
    // The alert comes first and the notes below it.
    expect(
      stack.querySelector('generic-tooltip')!.compareDocumentPosition(notes!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows no notes icon under the alert without a general note, even with notes in the classes', () => {
    value.set({ ...history, flagged: true, observation: null });
    fixture.detectChanges();

    expect(host().querySelector('.stat .alert-mark app-attendance-observation')).toBeNull();
  });

  it('shows the faults before the percentage', () => {
    const labels = Array.from(host().querySelectorAll('.stats generic-stat')).map(stat =>
      stat.textContent?.trim(),
    );

    expect(labels[1]).toContain('Mis faltas');
    expect(labels[2]).toContain('Mi asistencia');
  });

  it('offers a retry when the history cannot be loaded', () => {
    value.set(undefined);
    error.set(new Error('boom'));
    fixture.detectChanges();

    expect(host().textContent).toContain('No pudimos cargar tus asistencias.');
    const retry = Array.from(host().querySelectorAll<HTMLElement>('button')).find(button =>
      button.textContent?.includes('Reintentar'),
    );
    retry?.click();
    expect(reload).toHaveBeenCalled();
  });
});
