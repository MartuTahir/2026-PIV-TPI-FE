import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceHistory,
  AttendanceSettings,
  AttendanceStatus,
  DEFAULT_ALERT_RULES,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceHistoryPageComponent } from './attendance-history-page.component';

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
];

const settings: AttendanceSettings = {
  entryMode: 'KEYS',
  nextStudentKey: 'ArrowDown',
  absenceThresholdType: 'COUNT',
  absenceThresholdCount: 3,
  absenceThresholdPercent: 25,
  qrStepSeconds: 4,
  alertRules: [...DEFAULT_ALERT_RULES],
  statuses,
};

const history: AttendanceHistory = {
  classes: [
    {
      id: 'c1',
      courseCohortId: 'cohort-1',
      classDate: '2026-10-13',
      method: 'MANUAL',
      status: 'OPEN',
    },
    {
      id: 'c2',
      courseCohortId: 'cohort-1',
      classDate: '2026-10-14',
      label: 'Tarde',
      method: 'MANUAL',
      status: 'OPEN',
    },
  ],
  students: [
    {
      studentId: 's1',
      fullName: 'Ana Lopez',
      statusByClass: { c1: 'present', c2: 'present' },
      absences: 0,
      attendancePercent: 100,
      flagged: false,
    },
    {
      studentId: 's2',
      fullName: 'Bruno Diaz',
      statusByClass: { c1: 'absent' },
      absences: 3,
      attendancePercent: 25,
      flagged: true,
    },
  ],
  summary: { classesGiven: 2, averageAttendancePercent: 62.5, flaggedCount: 1 },
};

const saveRecords = vi.fn<(classId: string, records: unknown[]) => Observable<unknown>>();

describe('AttendanceHistoryPageComponent', () => {
  let fixture: ComponentFixture<AttendanceHistoryPageComponent>;

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  // The matrix opens on the current week and the fixtures are fixed dates (13 and 14 October),
  // so the clock is pinned inside that week. Only Date is faked: timers keep running.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 14, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(async () => {
    saveRecords.mockReset();
    await TestBed.configureTestingModule({
      imports: [AttendanceHistoryPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AttendanceSettingsStore,
          useValue: {
            settings: signal(settings),
            statuses: signal(statuses),
            activeStatuses: signal(statuses),
          },
        },
        {
          provide: AttendanceService,
          useValue: {
            history: () => ({
              value: signal(history),
              isLoading: signal(false),
              error: signal(undefined),
              reload: vi.fn(),
            }),
            saveRecords,
          },
        },
      ],
    }).compileComponents();
    TestBed.inject(CohortContextFacade).setMembership({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture = TestBed.createComponent(AttendanceHistoryPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
  });

  it('shows the totals and the rule of the cohort', () => {
    expect(text()).toContain('Clases dadas');
    expect(text()).toContain('62.5%');
    expect(text()).toContain('Se avisa a partir de 3 faltas.');
  });

  it('keeps the alert list closed until the button is pressed', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('section[aria-labelledby="alerts-title"]')).toBeNull();

    const button = Array.from(host.querySelectorAll<HTMLElement>('generic-button button')).find(
      candidate => candidate.textContent?.includes('Ver alumnos'),
    )!;
    button.click();
    fixture.detectChanges();

    expect(host.querySelector('section[aria-labelledby="alerts-title"]')).not.toBeNull();
    expect(host.textContent).toContain('Ocultar alumnos');
  });

  it('lists only the flagged students in the alerts', () => {
    const host = fixture.nativeElement as HTMLElement;
    Array.from(host.querySelectorAll<HTMLElement>('generic-button button'))
      .find(candidate => candidate.textContent?.includes('Ver alumnos'))!
      .click();
    fixture.detectChanges();

    const alerts = host.querySelector('section[aria-labelledby="alerts-title"]')!;

    expect(alerts.textContent).toContain('Bruno Diaz');
    expect(alerts.textContent).not.toContain('Ana Lopez');
  });

  it('draws one column per class with the status letter of each student', () => {
    const matrix = (fixture.nativeElement as HTMLElement).querySelector(
      'section[aria-labelledby="matrix-title"]',
    )!;

    expect(matrix.textContent).toContain('13/10');
    expect(matrix.textContent).toContain('14/10 · Tarde');
    const cells = matrix.querySelectorAll('tbody button');
    expect(cells.length).toBe(4);
    expect(cells[0].textContent).toContain('P');
    expect(cells[2].textContent).toContain('A');
    expect(cells[3].textContent).toContain('–');
  });

  function cellButtons(): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'section[aria-labelledby="matrix-title"] tbody .cell-btn',
      ),
    );
  }

  function pressKey(key: string): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('tells the letters above the table and does not open an editor', () => {
    expect(text()).toContain('Hacé clic en una celda y apretá la letra del estado');
    expect(text()).toContain('Presente');
    expect(text()).toContain('Ausente');

    cellButtons()[3].click();
    fixture.detectChanges();

    expect(text()).not.toContain('Nuevo estado');
    expect(cellButtons()[3].classList.contains('selected')).toBe(true);
  });

  it('changes the clicked mark with the letter of a status and moves down', () => {
    saveRecords.mockReturnValue(of(undefined));
    cellButtons()[3].click();
    fixture.detectChanges();

    pressKey('p');

    expect(saveRecords).toHaveBeenCalledWith('c2', [{ studentId: 's2', statusId: 'present' }]);
    expect(cellButtons()[3].textContent).toContain('P');
  });

  it('ignores the letters until a cell was clicked', () => {
    pressKey('p');

    expect(saveRecords).not.toHaveBeenCalled();
  });

  it('moves between classes with the left and right arrows', () => {
    saveRecords.mockReturnValue(of(undefined));
    cellButtons()[0].click();
    fixture.detectChanges();

    pressKey('ArrowRight');
    pressKey('a');

    expect(saveRecords).toHaveBeenCalledWith('c2', [{ studentId: 's1', statusId: 'absent' }]);
  });
});
