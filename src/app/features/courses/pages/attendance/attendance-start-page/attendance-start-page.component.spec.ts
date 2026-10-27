import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceClass,
  CreateAttendanceClassRequest,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceStartPageComponent } from './attendance-start-page.component';

function attendanceClass(
  id: string,
  method: AttendanceClass['method'] = 'MANUAL',
  label?: string,
): AttendanceClass {
  return {
    id,
    courseCohortId: 'cohort-1',
    classDate: '2026-10-15',
    method,
    status: 'OPEN',
    ...(label ? { label } : {}),
  };
}

describe('AttendanceStartPageComponent', () => {
  let fixture: ComponentFixture<AttendanceStartPageComponent>;
  let router: Router;
  let existing: AttendanceClass[];
  const createClass = vi.fn<
    (cohortId: string, request: CreateAttendanceClassRequest) => Observable<AttendanceClass>
  >((_cohortId, request) => of(attendanceClass('new-class', request.method)));

  function buttonWithText(text: string): HTMLElement {
    return Array.from(document.querySelectorAll<HTMLElement>('generic-button button')).find(
      button => button.textContent?.includes(text),
    )!;
  }

  beforeEach(async () => {
    existing = [];
    createClass.mockClear();
    await TestBed.configureTestingModule({
      imports: [AttendanceStartPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AttendanceSettingsStore,
          useValue: { settings: signal(undefined), activeStatuses: signal([]) },
        },
        {
          provide: AttendanceService,
          useValue: { classesOfDay: () => of(existing), createClass },
        },
      ],
    }).compileComponents();
    TestBed.inject(CohortContextFacade).setMembership({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(AttendanceStartPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
  });

  it('explains the QR attendance next to the title of its card only', () => {
    const host = fixture.nativeElement as HTMLElement;
    const labels = [...host.querySelectorAll('.title-row app-help-hint button')].map(button =>
      button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Asistencia con QR']);
    expect(host.querySelector('h2 app-help-hint')).toBeNull();
  });

  it('creates the class and opens the list when there is none today', () => {
    buttonWithText('Abrir lista').click();
    fixture.detectChanges();

    expect(createClass).toHaveBeenCalledWith('cohort-1', { method: 'MANUAL' });
    expect(router.navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'attendance', 'manual'], {
      queryParams: { classId: 'new-class' },
    });
  });

  it('asks before creating a second class for the same date', () => {
    existing = [attendanceClass('today-1')];

    buttonWithText('Abrir lista').click();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Ya hay una clase hoy');
    expect(createClass).not.toHaveBeenCalled();
  });

  it('continues with the existing class', () => {
    existing = [attendanceClass('today-1')];
    buttonWithText('Abrir lista').click();
    fixture.detectChanges();

    buttonWithText('Usar la existente').click();
    fixture.detectChanges();

    expect(createClass).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'attendance', 'manual'], {
      queryParams: { classId: 'today-1' },
    });
  });

  it("lets the professor pick which of today's classes to continue", () => {
    existing = [
      attendanceClass('today-1', 'MANUAL', 'Antes del descanso'),
      attendanceClass('today-2', 'MANUAL', 'Después del descanso'),
    ];
    buttonWithText('Abrir lista').click();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Antes del descanso');
    const first = Array.from(
      document.querySelectorAll<HTMLInputElement>('generic-radio-group input[type="radio"]'),
    )[0];
    first.click();
    fixture.detectChanges();
    buttonWithText('Usar la existente').click();

    expect(router.navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'attendance', 'manual'], {
      queryParams: { classId: 'today-1' },
    });
  });

  it('tells a failed "Crear clase" inside the dialog, not behind it', () => {
    existing = [attendanceClass('today-1')];
    createClass.mockReturnValueOnce(throwError(() => new Error('rejected')));
    buttonWithText('Abrir lista').click();
    fixture.detectChanges();

    buttonWithText('Crear clase').click();
    fixture.detectChanges();

    const dialog = document.querySelector('generic-modal');
    expect(dialog?.querySelector('generic-callout')).not.toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.start > generic-callout'),
    ).toBeNull();
  });

  it('creates another class when asked', () => {
    existing = [attendanceClass('today-1')];
    buttonWithText('Abrir lista').click();
    fixture.detectChanges();

    buttonWithText('Crear clase').click();
    fixture.detectChanges();

    expect(createClass).toHaveBeenCalledWith('cohort-1', { method: 'MANUAL' });
    expect(router.navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'attendance', 'manual'], {
      queryParams: { classId: 'new-class' },
    });
  });

  it('opens a QR class labelled "QR" and goes to its panel', () => {
    buttonWithText('Iniciar clase con QR').click();
    fixture.detectChanges();

    expect(createClass).toHaveBeenCalledWith('cohort-1', { method: 'QR', label: 'QR' });
    expect(router.navigate).toHaveBeenCalledWith([
      '/courses',
      'cohort-1',
      'attendance',
      'qr',
      'new-class',
    ]);
  });

  it('does not count a manual class of today as an existing QR class', () => {
    existing = [attendanceClass('today-manual', 'MANUAL')];

    buttonWithText('Iniciar clase con QR').click();
    fixture.detectChanges();

    expect(document.body.textContent).not.toContain('Ya hay una clase hoy');
    expect(createClass).toHaveBeenCalledWith('cohort-1', { method: 'QR', label: 'QR' });
  });

  it('continues with the existing QR class when there is one', () => {
    existing = [attendanceClass('today-qr', 'QR')];
    buttonWithText('Iniciar clase con QR').click();
    fixture.detectChanges();

    buttonWithText('Usar la existente').click();
    fixture.detectChanges();

    expect(createClass).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith([
      '/courses',
      'cohort-1',
      'attendance',
      'qr',
      'today-qr',
    ]);
  });
});
