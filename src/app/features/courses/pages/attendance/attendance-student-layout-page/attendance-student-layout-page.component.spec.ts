import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceStudentLayoutPageComponent } from './attendance-student-layout-page.component';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

describe('AttendanceStudentLayoutPageComponent', () => {
  let fixture: ComponentFixture<AttendanceStudentLayoutPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceStudentLayoutPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([
          { path: 'courses/:cohortId/my-attendance', component: DummyRouteComponent },
          { path: 'courses/:cohortId/my-attendance/ranking', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AttendanceStudentLayoutPageComponent);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
  });

  it('shows the title and the two sections a student can open', () => {
    const host = fixture.nativeElement as HTMLElement;
    const links = Array.from(host.querySelectorAll('nav.tabs a'));

    expect(host.textContent).toContain('Mis asistencias');
    expect(links.map(link => link.textContent?.trim())).toEqual(['Mi asistencia', 'Ranking']);
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/courses/cohort-1/my-attendance',
      '/courses/cohort-1/my-attendance/ranking',
    ]);
  });
});
