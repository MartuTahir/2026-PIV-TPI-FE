import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortProfessorNavComponent } from './cohort-professor-nav.component';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

describe('CohortProfessorNavComponent', () => {
  let fixture: ComponentFixture<CohortProfessorNavComponent>;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortProfessorNavComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([
          { path: 'courses/:cohortId/ai-consumption/calibration', component: DummyRouteComponent },
          { path: 'courses/:cohortId/ai-consumption/providers', component: DummyRouteComponent },
          { path: 'courses/:cohortId/ai-consumption/models', component: DummyRouteComponent },
          {
            path: 'o/:org/courses/:cohortId/ai-consumption/models',
            component: DummyRouteComponent,
          },
          {
            path: 'courses/:cohortId/ai-consumption/calibration/runs/:runId',
            component: DummyRouteComponent,
          },
          { path: 'courses/:cohortId/general', component: DummyRouteComponent },
          { path: 'courses/:cohortId/ranking', component: DummyRouteComponent },
          { path: 'courses/:cohortId/grades', component: DummyRouteComponent },
          { path: 'courses/:cohortId/attendance', component: DummyRouteComponent },
          { path: 'courses/:cohortId/participants', component: DummyRouteComponent },
          { path: 'courses/:cohortId/community', component: DummyRouteComponent },
          { path: 'courses/:cohortId/settings', component: DummyRouteComponent },
          { path: 'courses/:cohortId/parameters', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CohortProfessorNavComponent);
    fixture.componentRef.setInput('cohortId', 'test-cohort-123');
    fixture.componentRef.setInput('aiEnabled', true);
    fixture.detectChanges();
  });

  it('shows the integrity tab only to a user who may read attempt evidence', () => {
    const hrefs = (): (string | null)[] =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a.nav-link')).map(link =>
        link.getAttribute('href'),
      );
    expect(hrefs()).not.toContain('/courses/test-cohort-123/integrity');

    fixture.componentRef.setInput('canViewIntegrity', true);
    fixture.detectChanges();
    expect(hrefs()).toContain('/courses/test-cohort-123/integrity');

    fixture.componentRef.setInput('isStudent', true);
    fixture.detectChanges();
    expect(hrefs()).not.toContain('/courses/test-cohort-123/integrity');
  });

  it('gives the professor Curso, Calificaciones, Asistencias, Ranking and Comunidad', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('a.nav-link');
    const hrefs = Array.from(links).map(link => link.getAttribute('href'));

    expect(hrefs).toEqual([
      '/courses/test-cohort-123/general',
      '/courses/test-cohort-123/grades',
      '/courses/test-cohort-123/attendance',
      '/courses/test-cohort-123/ranking',
      '/courses/test-cohort-123/community',
    ]);
    // The summary is gone; the store, participants, bank and settings are in "Administrar curso".
    for (const path of ['dashboard', 'market', 'participants', 'question-bank', 'settings']) {
      expect(hrefs).not.toContain(`/courses/test-cohort-123/${path}`);
    }
    expect(compiled.textContent).not.toContain('Resumen');
  });

  it('keeps the navigation accessible', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('nav')?.getAttribute('aria-label')).toBe('Navegación del curso');
    compiled.querySelectorAll<HTMLAnchorElement>('a.nav-link').forEach(link => {
      expect(link.getAttribute('role')).toBe('menuitem');
      expect(link.getAttribute('aria-label')).toBeTruthy();
      expect(link.tabIndex).toBeGreaterThanOrEqual(0);
    });
  });

  it('hides the tabs the member cannot open', () => {
    fixture.componentRef.setInput('hiddenTabs', ['general', 'attendance', 'question-bank']);
    fixture.detectChanges();

    const hrefs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('a.nav-link'),
    ).map(link => link.getAttribute('href'));

    expect(hrefs).not.toContain('/courses/test-cohort-123/general');
    expect(hrefs).not.toContain('/courses/test-cohort-123/attendance');
    expect(hrefs).not.toContain('/courses/test-cohort-123/question-bank');
    expect(hrefs).toContain('/courses/test-cohort-123/ranking');
    expect(hrefs).toContain('/courses/test-cohort-123/community');
  });

  it('shows student navigation with progress, ranking, market and community', () => {
    fixture.componentRef.setInput('isStudent', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const hrefs = Array.from(compiled.querySelectorAll<HTMLAnchorElement>('a.nav-link')).map(link =>
      link.getAttribute('href'),
    );

    expect(hrefs).toEqual([
      '/courses/test-cohort-123/general',
      '/courses/test-cohort-123/progress',
      '/courses/test-cohort-123/ranking',
      '/courses/test-cohort-123/market',
      '/courses/test-cohort-123/community',
    ]);
    expect(compiled.textContent).toContain('Mi progreso');
    expect(compiled.textContent).toContain('Comunidad');
    expect(hrefs.some(href => href?.endsWith('/ai-consumption'))).toBe(false);
  });

  it('highlights only the current remaining tab', async () => {
    await router.navigateByUrl('/courses/test-cohort-123/ranking');
    fixture.detectChanges();

    const activeLinks = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'a.nav-link.active',
    );
    expect(activeLinks.length).toBe(1);
    expect(activeLinks[0].textContent).toContain('Ranking');
  });

  it('marks Curso as the only active tab on the course content page', async () => {
    await router.navigateByUrl('/courses/test-cohort-123/general');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const activeLinks = compiled.querySelectorAll('a.nav-link.active');
    expect(activeLinks.length).toBe(1);
    expect(activeLinks[0].textContent).toContain('Curso');
  });

  it('marks Calificaciones as the only active tab on a page under the grades', async () => {
    await router.navigateByUrl('/courses/test-cohort-123/grades');
    fixture.detectChanges();

    const activeLinks = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'a.nav-link.active',
    );
    expect(activeLinks.length).toBe(1);
    expect(activeLinks[0].textContent).toContain('Calificaciones');
  });

  it('marks Community as the only active tab on the community page', async () => {
    await router.navigateByUrl('/courses/test-cohort-123/community');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const activeLinks = compiled.querySelectorAll('a.nav-link.active');
    expect(activeLinks.length).toBe(1);
    expect(activeLinks[0].textContent).toContain('Comunidad');
  });
});
