import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import {
  AttendanceLayoutPageComponent,
  attendanceLayoutMode,
} from './attendance-layout-page.component';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

/** The parts of the settings store the shell reads. */
class StoreStub {
  readonly cohortId = signal<string | undefined>(undefined);
  readonly isLoading = signal(false);
  readonly settings = signal<unknown>(null);
  readonly hasError = signal(false);
}

describe('AttendanceLayoutPageComponent', () => {
  let fixture: ComponentFixture<AttendanceLayoutPageComponent>;
  let store: StoreStub;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    store = new StoreStub();
    await TestBed.configureTestingModule({
      imports: [AttendanceLayoutPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([{ path: 'courses/:cohortId/attendance', component: DummyRouteComponent }]),
        {
          provide: AttendanceService,
          useValue: { classesOfDay: (): Observable<never[]> => of([]) },
        },
      ],
    })
      .overrideComponent(AttendanceLayoutPageComponent, {
        set: { providers: [{ provide: AttendanceSettingsStore, useValue: store }] },
      })
      .compileComponents();
    TestBed.inject(CohortContextFacade).setMembership({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture = TestBed.createComponent(AttendanceLayoutPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
  });

  it("puts today's class above the views and leaves the settings as the header action", () => {
    const action = host().querySelector('.tab-header-actions a');
    const tabs = Array.from(host().querySelectorAll('generic-nav-tabs a')).map(link =>
      link.textContent?.trim(),
    );

    expect(host().textContent).toContain('Asistencias');
    expect(action?.textContent).toContain('Configuración');
    expect(host().querySelector('app-attendance-today-card')).not.toBeNull();
    expect(tabs).toEqual(['Historial y alertas', 'Ranking']);
  });

  it('marks the history as the current view when no other one is open', () => {
    const current = Array.from(host().querySelectorAll('generic-nav-tabs a')).map(link =>
      link.getAttribute('aria-current'),
    );

    expect(current).toEqual(['page', null]);
  });

  it('explains the attendance percentage next to the title, not inside it', () => {
    const labels = [...host().querySelectorAll('.tab-header-title-row app-help-hint button')].map(
      button => button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Porcentaje de asistencia']);
    expect(host().querySelector('generic-title app-help-hint')).toBeNull();
  });

  it('tells the settings store which cohort to load', () => {
    expect(store.cohortId()).toBe('cohort-1');
  });
});

describe('attendanceLayoutMode', () => {
  it("shows the views under today's class on the history, the ranking and the root", () => {
    expect(attendanceLayoutMode('/courses/c1/attendance/history')).toBe('browse');
    expect(attendanceLayoutMode('/courses/c1/attendance/ranking?page=2')).toBe('browse');
    expect(attendanceLayoutMode('/courses/c1/attendance')).toBe('browse');
  });

  it('gives a class being taken the whole width', () => {
    expect(attendanceLayoutMode('/courses/c1/attendance/qr/class-1')).toBe('class');
    expect(attendanceLayoutMode('/courses/c1/attendance/manual?classId=class-1')).toBe('class');
    expect(attendanceLayoutMode('/o/tup/courses/c1/attendance/exit/class-1')).toBe('class');
  });

  it('tells the settings apart', () => {
    expect(attendanceLayoutMode('/courses/c1/attendance/settings')).toBe('settings');
  });
});
