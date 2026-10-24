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
          { path: 'courses/:cohortId/participants', component: DummyRouteComponent },
          { path: 'courses/:cohortId/roster', component: DummyRouteComponent },
          { path: 'courses/:cohortId/settings', component: DummyRouteComponent },
          { path: 'courses/:cohortId/settings/ai', component: DummyRouteComponent },
          { path: 'courses/:cohortId/parameters', component: DummyRouteComponent },
          {
            path: 'courses/:cohortId/general/sections/:sectionId/settings',
            component: DummyRouteComponent,
          },
        ]),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CohortProfessorNavComponent);
    fixture.componentRef.setInput('cohortId', 'test-cohort-123');
    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('aiEnabled', true);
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
    expect(links.length).toBe(9);

    const textContent = compiled.textContent;
    expect(textContent).toContain('General');
    expect(textContent).not.toContain('Chat');
    expect(textContent).toContain('Participantes');
    expect(textContent).not.toContain('Invitaciones');
    expect(textContent).not.toContain('Secciones');
    expect(textContent).not.toContain('Padrón de Alumnos');
    expect(textContent).not.toContain('Solicitudes Pendientes');
    expect(textContent).toContain('Asistencias');
    expect(textContent).toContain('Calificaciones');
    expect(textContent).toContain('Grupos');
    // HU111: the professor's question bank of the course.
    expect(textContent).toContain('Banco de preguntas');
    expect(textContent).toContain('Configuración');
    expect(textContent).toContain('IA');
    expect(textContent).toContain('Parámetros');

    const participantsLink = Array.from(links).find(l =>
      l.textContent?.includes('Participantes'),
    ) as HTMLElement;
    expect(participantsLink).toBeTruthy();
    expect(participantsLink.getAttribute('role')).toBe('menuitem');
    expect(participantsLink.getAttribute('aria-label')).toBe('Participantes');
  });

  it('hides the AI tab when cohort AI is disabled', () => {
    fixture.componentRef.setInput('aiEnabled', false);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('a[href$="/ai-consumption"]'),
    ).toBeNull();
  });

  it('hides the tabs the member cannot open', () => {
    fixture.componentRef.setInput('hiddenTabs', ['general', 'attendance', 'parameters']);
    fixture.detectChanges();

    const hrefs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('a.nav-link'),
    ).map(link => link.getAttribute('href'));

    expect(hrefs).not.toContain('/courses/test-cohort-123/general');
    expect(hrefs).not.toContain('/courses/test-cohort-123/attendance');
    expect(hrefs).not.toContain('/courses/test-cohort-123/parameters');
    expect(hrefs).toContain('/courses/test-cohort-123/participants');
    expect(hrefs).toContain('/courses/test-cohort-123/settings');
  });

  it('constructs correct routerLinks with cohortId including participants', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('a.nav-link');
    const hrefs = Array.from(links).map(l => l.getAttribute('href'));

    expect(hrefs.some(href => href?.includes('/courses/test-cohort-123/general'))).toBe(true);
    expect(hrefs.some(href => href?.includes('/courses/test-cohort-123/participants'))).toBe(true);
    expect(hrefs.some(href => href?.includes('/courses/test-cohort-123/question-bank'))).toBe(true);
    expect(hrefs).toContain('/courses/test-cohort-123/ai-consumption');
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

  it('shows a student content, their own attempts and their own attendance', () => {
    fixture.componentRef.setInput('isStudent', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const hrefs = Array.from(compiled.querySelectorAll('a.nav-link')).map(l =>
      l.getAttribute('href'),
    );

    expect(hrefs).toEqual([
      '/courses/test-cohort-123/general',
      '/courses/test-cohort-123/progress',
      '/courses/test-cohort-123/my-attempts',
      '/courses/test-cohort-123/my-attendance',
    ]);
    expect(compiled.textContent).toContain('Asistencias');
    expect(compiled.textContent).toContain('Mi progreso');
    expect(compiled.textContent).toContain('Mis intentos');
    expect(hrefs.some(href => href?.endsWith('/ai-consumption'))).toBe(false);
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

  describe('settings tab', () => {
    function link(label: string): HTMLAnchorElement {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.nav-link'),
      ).find(l => l.textContent?.includes(label))!;
    }

    function activeLinks(): string[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(
          'a.nav-link.active',
        ),
      ).map(l => l.textContent?.trim() ?? '');
    }

    it('shows a gear instead of a lock', () => {
      const settings = link('Configuración');

      expect(settings.querySelector('svg.gear-icon')).toBeTruthy();
      expect(settings.querySelector('svg.gear-icon')?.getAttribute('aria-hidden')).toBe('true');
      expect(settings.querySelector('generic-icon')).toBeNull();
    });

    it('keeps the label as the accessible name of the gear tab', () => {
      expect(link('Configuración').getAttribute('aria-label')).toBe('Configuración');
    });

    it('draws the gear only on the settings tab', () => {
      const gears = (fixture.nativeElement as HTMLElement).querySelectorAll('svg.gear-icon');

      expect(gears.length).toBe(1);
    });

    it('marks settings as the only active tab on the settings page', async () => {
      await router.navigateByUrl('/courses/test-cohort-123/settings');
      fixture.detectChanges();

      expect(activeLinks()).toEqual(['Configuración']);
      expect(link('Configuración').getAttribute('aria-current')).toBe('page');
      expect(link('General').classList.contains('active')).toBe(false);
      expect(link('General').hasAttribute('aria-current')).toBe(false);
    });

    it('keeps settings active on its inner screens', async () => {
      await router.navigateByUrl('/courses/test-cohort-123/settings/ai');
      fixture.detectChanges();

      expect(activeLinks()).toEqual(['Configuración']);
    });

    it('keeps General inactive on the settings of a content section', async () => {
      await router.navigateByUrl('/courses/test-cohort-123/general/sections/s-1/settings');
      fixture.detectChanges();

      expect(link('General').classList.contains('active')).toBe(false);
      expect(link('Configuración').classList.contains('active')).toBe(false);
    });

    it('marks only General on the general page', async () => {
      await router.navigateByUrl('/courses/test-cohort-123/general');
      fixture.detectChanges();

      expect(activeLinks()).toEqual(['General']);
      expect(link('Configuración').hasAttribute('aria-current')).toBe(false);
    });

    it('hides the settings tab and its gear from a student', () => {
      fixture.componentRef.setInput('isStudent', true);
      fixture.detectChanges();
      const compiled = fixture.nativeElement as HTMLElement;

      expect(compiled.querySelector('svg.gear-icon')).toBeNull();
      expect(compiled.textContent).not.toContain('Configuración');
    });
  });

  describe('parameters tab', () => {
    function links(): HTMLAnchorElement[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.nav-link'),
      );
    }

    function link(label: string): HTMLAnchorElement {
      return links().find(l => l.textContent?.includes(label))!;
    }

    function activeLinks(): string[] {
      return links()
        .filter(l => l.classList.contains('active'))
        .map(l => l.textContent?.trim() ?? '');
    }

    it('keeps AI and parameters after the settings tab', () => {
      const labels = links().map(l => l.textContent?.trim());

      expect(labels.slice(-3)).toEqual(['Configuración', 'IA', 'Parámetros']);
    });

    it('links to the parameters page of the cohort with its own icon', () => {
      const parameters = link('Parámetros');

      expect(parameters.getAttribute('href')).toBe('/courses/test-cohort-123/parameters');
      expect(parameters.getAttribute('aria-label')).toBe('Parámetros');
      expect(parameters.querySelector('generic-icon')).toBeTruthy();
      expect(parameters.querySelector('svg.gear-icon')).toBeNull();
    });

    it('marks parameters as the only active tab on the parameters page', async () => {
      await router.navigateByUrl('/courses/test-cohort-123/parameters');
      fixture.detectChanges();

      expect(activeLinks()).toEqual(['Parámetros']);
      expect(link('Parámetros').getAttribute('aria-current')).toBe('page');
      expect(link('Configuración').hasAttribute('aria-current')).toBe(false);
    });

    it('leaves parameters inactive on the settings page and its inner screens', async () => {
      await router.navigateByUrl('/courses/test-cohort-123/settings');
      fixture.detectChanges();
      expect(link('Parámetros').classList.contains('active')).toBe(false);

      await router.navigateByUrl('/courses/test-cohort-123/settings/ai');
      fixture.detectChanges();
      expect(activeLinks()).toEqual(['Configuración']);
    });

    it('hides the parameters tab from a student', () => {
      fixture.componentRef.setInput('isStudent', true);
      fixture.detectChanges();

      expect(link('Parámetros')).toBeUndefined();
    });
  });
});
