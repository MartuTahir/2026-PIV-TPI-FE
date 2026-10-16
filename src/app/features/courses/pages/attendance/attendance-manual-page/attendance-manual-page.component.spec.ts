import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceClassDetail,
  AttendanceRecordInput,
  AttendanceSettings,
  AttendanceStatus,
  DEFAULT_ALERT_RULES,
  UpdateAttendanceSettingsRequest,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceManualPageComponent } from './attendance-manual-page.component';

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
  alertHighVisible: true,
  alertMediumVisible: true,
  alertLowVisible: true,
  absenceThresholdType: 'COUNT',
  absenceThresholdCount: 3,
  absenceThresholdPercent: 25,
  qrStepSeconds: 4,
  alertRules: [...DEFAULT_ALERT_RULES],
  statuses,
};

function detail(marks: Record<string, string | null>): AttendanceClassDetail {
  return {
    id: 'class-1',
    courseCohortId: 'cohort-1',
    classDate: '2026-10-15',
    method: 'MANUAL',
    status: 'OPEN',
    students: [
      { studentId: 's1', fullName: 'Ana Lopez', statusId: marks['s1'] ?? null },
      { studentId: 's2', fullName: 'Bruno Diaz', statusId: marks['s2'] ?? null },
    ],
  };
}

describe('AttendanceManualPageComponent', () => {
  let fixture: ComponentFixture<AttendanceManualPageComponent>;
  const saveRecords =
    vi.fn<
      (classId: string, records: AttendanceRecordInput[]) => Observable<AttendanceClassDetail>
    >();
  const saveSettings = vi.fn<
    (request: UpdateAttendanceSettingsRequest) => Observable<AttendanceSettings>
  >(request => of({ ...request, statuses }));

  function press(key: string): void {
    const zone = (fixture.nativeElement as HTMLElement).querySelector('.focus-zone')!;
    zone.dispatchEvent(new Event('focusin', { bubbles: true }));
    zone.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  function saveButton(): HTMLButtonElement {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'generic-button button',
      ),
    ).find(button => button.textContent?.includes('Guardar asistencia'))!;
  }

  beforeEach(async () => {
    saveRecords.mockReset();
    saveSettings.mockClear();
    await TestBed.configureTestingModule({
      imports: [AttendanceManualPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AttendanceSettingsStore,
          useValue: {
            settings: signal(settings),
            statuses: signal(statuses),
            activeStatuses: signal(statuses),
            saveSettings,
          },
        },
        {
          provide: AttendanceService,
          useValue: {
            classDetail: () => ({
              value: signal(detail({ s2: 'absent' })),
              isLoading: signal(false),
              error: signal(undefined),
              reload: vi.fn(),
              set: vi.fn(),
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
    fixture = TestBed.createComponent(AttendanceManualPageComponent);
    fixture.componentRef.setInput('classId', 'class-1');
    fixture.detectChanges();
  });

  it('starts from the saved marks with nothing to save', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1 de 2 alumnos marcados');
    expect(saveButton().disabled).toBe(true);
  });

  it('keeps marks as a draft and sends only the ones that changed', () => {
    saveRecords.mockReturnValue(of(detail({ s1: 'present', s2: 'absent' })));

    press('p');
    expect(saveRecords).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('2 de 2 alumnos marcados');

    saveButton().click();
    fixture.detectChanges();

    expect(saveRecords).toHaveBeenCalledWith('class-1', [{ studentId: 's1', statusId: 'present' }]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Asistencia guardada.');
  });

  it('persists the entry mode in the cohort settings', () => {
    const checks = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        'generic-segmented button',
      ),
    ).find(button => button.textContent?.includes('Casillas'))!;

    checks.click();
    fixture.detectChanges();

    expect(saveSettings.mock.calls[0][0].entryMode).toBe('CHECKS');
  });

  it('shows the chosen mode at once, even before the settings come back', () => {
    const host = fixture.nativeElement as HTMLElement;
    Array.from(host.querySelectorAll<HTMLElement>('generic-segmented button'))
      .find(button => button.textContent?.includes('Casillas'))!
      .click();
    fixture.detectChanges();

    expect(host.querySelectorAll('generic-checkbox').length).toBeGreaterThan(0);
    const pressed = Array.from(host.querySelectorAll('generic-segmented button')).find(
      button => button.getAttribute('aria-pressed') === 'true',
    );
    expect(pressed?.textContent).toContain('Casillas');
  });

  it('discards the draft and goes back to the start', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    press('p');

    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'generic-button button',
      ),
    )
      .find(button => button.textContent?.includes('Descartar y volver'))!
      .click();

    expect(saveRecords).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'attendance']);
  });
});
