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
          { path: 'courses/:cohortId/general', component: DummyRouteComponent },
          { path: 'courses/:cohortId/community', component: DummyRouteComponent },
          { path: 'courses/:cohortId/participants', component: DummyRouteComponent },
          { path: 'courses/:cohortId/roster', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CohortProfessorNavComponent);
    fixture.componentRef.setInput('cohortId', 'test-cohort-123');
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
  });

  it('renders navigation bar with accessible role and label', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const nav = compiled.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Navegación del curso');

    const menubar = compiled.querySelector('ul.nav-list');
    expect(menubar?.getAttribute('role')).toBe('menubar');
  });

  it('renders all main cohort navigation links with correct labels and user icon for participants', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('.nav-link');
    expect(links.length).toBe(7);

    const textContent = compiled.textContent;
    expect(textContent).toContain('General');
    expect(textContent).toContain('Comunidad');
    expect(textContent).not.toContain('Chat');
    expect(textContent).toContain('Participantes');
    expect(textContent).not.toContain('Invitaciones');
    expect(textContent).not.toContain('Secciones');
    expect(textContent).not.toContain('Padrón de Alumnos');
    expect(textContent).not.toContain('Solicitudes Pendientes');
    expect(textContent).toContain('Asistencias');
    expect(textContent).toContain('Calificaciones');
    expect(textContent).toContain('Grupos');
    expect(textContent).toContain('Configuración');

    const participantsLink = Array.from(links).find(l =>
      l.textContent?.includes('Participantes'),
    ) as HTMLElement;
    expect(participantsLink).toBeTruthy();
    expect(participantsLink.getAttribute('role')).toBe('menuitem');
    expect(participantsLink.getAttribute('aria-label')).toBe('Participantes');
  });

  it('constructs correct routerLinks with cohortId including participants and community', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('a.nav-link');
    const hrefs = Array.from(links).map(l => l.getAttribute('href'));

    expect(hrefs.some(href => href?.includes('/courses/test-cohort-123/general'))).toBe(true);
    expect(hrefs.some(href => href?.includes('/courses/test-cohort-123/community'))).toBe(true);
    expect(hrefs.some(href => href?.includes('/courses/test-cohort-123/participants'))).toBe(true);
  });

  it('highlights the participants tab with active class when navigating to /courses/:cohortId/participants (CA-1)', async () => {
    await router.navigateByUrl('/courses/test-cohort-123/participants');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('a.nav-link');
    const participantsLink = Array.from(links).find(l =>
      l.textContent?.includes('Participantes'),
    ) as HTMLElement;
    const generalLink = Array.from(links).find(l =>
      l.textContent?.includes('General'),
    ) as HTMLElement;

    expect(participantsLink.classList.contains('active')).toBe(true);
    expect(generalLink.classList.contains('active')).toBe(false);
  });

  it('shows a student content, community, their own attempts and their own attendance', () => {
    fixture.componentRef.setInput('isStudent', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const hrefs = Array.from(compiled.querySelectorAll('a.nav-link')).map(l =>
      l.getAttribute('href'),
    );

    expect(hrefs).toEqual([
      '/courses/test-cohort-123/general',
      '/courses/test-cohort-123/community',
      '/courses/test-cohort-123/my-attempts',
      '/courses/test-cohort-123/my-attendance',
    ]);
    expect(compiled.textContent).toContain('Comunidad');
    expect(compiled.textContent).toContain('Asistencias');
    expect(compiled.textContent).toContain('Mis intentos');
  });

  it('supports accessible keyboard navigation attributes (CA-2)', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll<HTMLAnchorElement>('a.nav-link');

    links.forEach(link => {
      expect(link.getAttribute('role')).toBe('menuitem');
      expect(link.getAttribute('aria-label')).toBeTruthy();
      expect(link.tabIndex).toBeGreaterThanOrEqual(0);
    });
  });

  it('does not render course name when not sticky even if courseName is provided', () => {
    fixture.componentRef.setInput('courseName', 'Arquitectura de Sistemas Operativos');
    fixture.componentRef.setInput('isSticky', false);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.nav-course-identity')).toBeNull();
  });

  it('renders the course name and separator in the navigation bar when sticky and courseName is provided', () => {
    fixture.componentRef.setInput('courseName', 'Arquitectura de Sistemas Operativos');
    fixture.componentRef.setInput('isSticky', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const nameEl = compiled.querySelector('.nav-course-name');
    expect(nameEl?.textContent?.trim()).toBe('Arquitectura de Sistemas Operativos');
    expect(compiled.querySelector('.nav-separator')?.textContent?.trim()).toBe('|');
  });
});
