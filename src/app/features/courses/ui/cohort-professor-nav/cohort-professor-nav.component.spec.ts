import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CohortProfessorNavComponent } from './cohort-professor-nav.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('CohortProfessorNavComponent', () => {
  let fixture: ComponentFixture<CohortProfessorNavComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortProfessorNavComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortProfessorNavComponent);
    fixture.componentRef.setInput('cohortId', 'test-cohort-123');
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
  });

  it('renders navigation bar with accessible role and label', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const nav = compiled.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Navegación de la cohorte');
  });

  it('renders all main cohort navigation links', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('.nav-link');
    expect(links.length).toBe(9);

    const textContent = compiled.textContent;
    expect(textContent).toContain('General');
    expect(textContent).toContain('Chat');
    expect(textContent).not.toContain('Secciones');
    expect(textContent).toContain('Padrón de Alumnos');
    expect(textContent).toContain('Invitaciones');
    expect(textContent).toContain('Solicitudes Pendientes');
    expect(textContent).toContain('Asistencias');
    expect(textContent).toContain('Calificaciones');
    expect(textContent).toContain('Grupos');
    expect(textContent).toContain('Configuración');
  });

  it('constructs correct routerLinks with cohortId', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const links = compiled.querySelectorAll('a.nav-link');
    const firstHref = links[0].getAttribute('href');
    expect(firstHref).toContain('test-cohort-123/general');
  });
});
