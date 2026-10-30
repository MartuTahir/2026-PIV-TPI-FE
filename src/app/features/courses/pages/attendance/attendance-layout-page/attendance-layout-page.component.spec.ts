import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceLayoutPageComponent } from './attendance-layout-page.component';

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

  it('shows every view as a tab, taking attendance first, with no header action', () => {
    const tabs = Array.from(host().querySelectorAll('generic-nav-tabs a')).map(link =>
      link.textContent?.trim(),
    );

    expect(host().textContent).toContain('Asistencias');
    expect(host().querySelector('.tab-header-actions a')).toBeNull();
    expect(tabs).toEqual([
      'Tomar asistencia',
      'Historial y alertas',
      'Ranking de asistencia',
      'Reglas de asistencia',
    ]);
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
