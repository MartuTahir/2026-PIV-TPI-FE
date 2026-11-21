import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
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
): AttendanceClass {
  return {
    id,
    courseCohortId: 'cohort-1',
    classDate: '2026-10-15',
    method,
    status: 'OPEN',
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
    TestBed.inject(CohortContextFacade).setCohort({
      id: 'cohort-1',
      courseBaseId: 'base-1',
      courseBaseName: 'Course',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-01',
    });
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

  it('opens an exit QR class on its own page', () => {
    buttonWithText('Iniciar clase con QR de salida').click();
    fixture.detectChanges();

    expect(createClass).toHaveBeenCalledWith('cohort-1', { method: 'QR_EXIT' });
    expect(router.navigate).toHaveBeenCalledWith([
      '/courses',
      'cohort-1',
      'attendance',
      'exit',
      'new-class',
    ]);
  });

  it('only offers to continue an exit class of the same kind', () => {
    existing = [attendanceClass('today-qr', 'QR')];

    buttonWithText('Iniciar clase con QR de salida').click();
    fixture.detectChanges();

    expect(document.body.textContent).not.toContain('Ya hay una clase hoy');
    expect(createClass).toHaveBeenCalledWith('cohort-1', { method: 'QR_EXIT' });
  });
});
