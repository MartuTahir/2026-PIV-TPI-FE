import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortProfessorHeaderComponent } from './cohort-professor-header.component';

describe('CohortProfessorHeaderComponent', () => {
  let component: CohortProfessorHeaderComponent;
  let fixture: ComponentFixture<CohortProfessorHeaderComponent>;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Algoritmos y Estructuras de Datos',
    status: 'ACTIVE',
    startDate: '2026-03-15',
    endDate: '2026-07-20',
    invitationCode: 'ALGO-2026',
    professorRole: 'PROFESSOR',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideRouter([])],
      imports: [CohortProfessorHeaderComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortProfessorHeaderComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cohort', mockCohort);
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
  });

  function compiled(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the course title', () => {
    expect(compiled().querySelector('.course-title')?.textContent).toContain(
      'Algoritmos y Estructuras de Datos',
    );
  });

  it('offers the practical environment only with a GitHub organization', () => {
    const button = (): Element | null =>
      compiled().querySelector('.top-nav-bar app-practical-environment-button');

    expect(button()).toBeNull();

    fixture.componentRef.setInput('hasGitOrganization', true);
    fixture.detectChanges();
    expect(button()).not.toBeNull();

    // The header is the only place left for it: students see the same download.
    fixture.componentRef.setInput('isStudent', true);
    fixture.detectChanges();
    expect(button()).not.toBeNull();
  });

  it('explains the course status next to the course name, not inside it', () => {
    const labels = [...compiled().querySelectorAll('.titles-row app-help-hint button')].map(
      button => button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Estado del curso']);
    expect(compiled().querySelector('h1 app-help-hint')).toBeNull();
  });

  it('shows a student the name, one line and the level pill, without the staff actions', () => {
    fixture.componentRef.setInput('isStudent', true);
    fixture.componentRef.setInput('studentState', {
      level: { level: 2, currentXp: 50, levelXp: 100, percent: 50, xpToNextLevel: 50 },
      account: { lives: 2, maxLives: 3, coins: 300 },
      roadmap: { currentStreak: 5, maxStreak: 9 },
    });
    fixture.detectChanges();

    expect(compiled().querySelector('.course-subtitle')?.textContent).toContain('2026');
    expect(compiled().querySelector('app-course-level-pill')?.textContent).toContain('Nivel 2');
    expect(compiled().querySelector('generic-button[variant="gold"]')).toBeNull();
    expect(compiled().querySelector('.meta-row')).toBeNull();
    expect(compiled().querySelector('app-help-hint')).toBeNull();
  });

  it('renders the course status badge without a role badge', () => {
    expect(compiled().textContent).toContain('Activo');
    expect(compiled().querySelector('.badges-row')?.textContent).not.toContain('Profesor');
  });

  it('renders formatted period dates', () => {
    expect(compiled().textContent).toContain('15/03/2026 — 20/07/2026');
  });

  it('no longer renders the invitation code in the header', () => {
    expect(compiled().querySelector('.invitation-code')).toBeNull();
    expect(compiled().querySelector('app-invitation-code-modal')).toBeNull();
  });

  it('offers the Adventure Mode button inside the course and emits openRoadmap', () => {
    let opened = 0;
    component.openRoadmap.subscribe(() => opened++);

    const button = compiled().querySelector<HTMLElement>('generic-button[variant="gold"]');
    expect(button?.textContent).toContain('Modo Aventura');
    button!.click();

    expect(opened).toBe(1);
  });

  it('has no back button: the breadcrumb goes up to Cursos', () => {
    expect(compiled().textContent).not.toContain('Volver a Mis Cursos');
    expect(
      compiled().querySelector('generic-button[aria-label="Volver al listado de Mis Cursos"]'),
    ).toBeNull();
  });

  it('shows the configured display name and the color mark', () => {
    fixture.componentRef.setInput('cohort', {
      ...mockCohort,
      settings: { displayName: 'Comisión 1 - Mañana', color: '#3A86FF' },
    });
    fixture.detectChanges();

    expect(compiled().querySelector('.course-title')?.textContent).toContain('Comisión 1 - Mañana');
    expect(compiled().querySelector<HTMLElement>('.color-mark')?.style.background).toBeTruthy();
  });

  it('keeps the course base name as title when no display name is configured', () => {
    expect(compiled().querySelector('.course-title')?.textContent).toContain(
      mockCohort.courseBaseName,
    );
    expect(compiled().querySelector('.course-base-name')).toBeNull();
    expect(compiled().querySelector('.color-mark')).toBeNull();
  });

  it('does not show the badges link to the teaching staff', () => {
    expect(compiled().textContent).not.toContain('Mis insignias');
  });

  describe('teaching team summary', () => {
    function withTutors(): void {
      fixture.componentRef.setInput('cohort', {
        ...mockCohort,
        settings: {
          professors: [
            { name: 'Gestor Demo', role: 'GESTOR' },
            { name: 'Profesor Dos', role: 'PROFESSOR' },
          ],
        },
      });
      fixture.detectChanges();
    }

    it('collapses the team into a single summary line with the extra count', () => {
      withTutors();

      expect(compiled().querySelector('.team-summary-text')?.textContent).toContain('Gestor Demo');
      expect(compiled().querySelector('.team-summary-text')?.textContent).toContain('1 profesores');
      expect(compiled().querySelector('app-course-team-chips')).toBeNull();
    });

    it('reveals the full team list only after expanding', () => {
      withTutors();

      compiled().querySelector<HTMLElement>('.team-summary generic-button')!.click();
      fixture.detectChanges();

      expect(compiled().querySelector('app-course-team-chips')).not.toBeNull();
    });
  });

  describe('admin menu', () => {
    it('groups the write actions for a professor who can write, in the order of the mock', () => {
      expect(component.adminItems().map(item => item.label)).toEqual([
        'Habilitar edición',
        'Participantes',
        'Tienda',
        'Banco de preguntas',
        'Configuración',
      ]);
      expect(compiled().textContent).toContain('Administrar curso');
    });

    it('turns the content editing on and off from the menu (NAV-23)', () => {
      let toggled = 0;
      component.toggleEditing.subscribe(() => toggled++);
      expect(component.adminItems()[0].label).toBe('Habilitar edición');

      component.onAdminAction({ id: 'edit', label: '' });
      fixture.componentRef.setInput('editing', true);
      fixture.detectChanges();

      expect(toggled).toBe(1);
      expect(component.adminItems()[0].label).toBe('Terminar edición');
    });

    it('includes the professor assignment entry for a gestor', () => {
      fixture.componentRef.setInput('isGestor', true);
      fixture.detectChanges();

      expect(component.adminItems().map(item => item.id)).toEqual([
        'edit',
        'participants',
        'market',
        'question-bank',
        'settings',
        'assign-professors',
      ]);
    });

    it('leaves the store out of an archived course', () => {
      fixture.componentRef.setInput('isArchived', true);
      fixture.detectChanges();

      expect(component.adminItems().map(item => item.id)).not.toContain('market');
    });

    it('opens the course store as a menu section', () => {
      const opened: string[] = [];
      component.openSection.subscribe(section => opened.push(section));

      component.onAdminAction({ id: 'market', label: '' });

      expect(opened).toEqual(['market']);
    });

    it('keeps course navigation available to a read-only professor', () => {
      fixture.componentRef.setInput('canWrite', false);
      fixture.detectChanges();

      // No editing and no store: a read-only professor changes neither.
      expect(component.adminItems().map(item => item.id)).toEqual([
        'participants',
        'question-bank',
        'settings',
      ]);
      expect(compiled().textContent).toContain('Administrar curso');
    });

    it('emits the matching output when an entry is picked', () => {
      let assigned = false;
      let settings = false;
      let groups = false;
      let parameters = false;
      let questionBank = false;
      component.assignProfessors.subscribe(() => (assigned = true));
      component.openSettings.subscribe(() => (settings = true));
      component.openGroups.subscribe(() => (groups = true));
      component.openParameters.subscribe(() => (parameters = true));
      component.openQuestionBank.subscribe(() => (questionBank = true));

      component.onAdminAction({ id: 'assign-professors', label: '' });
      component.onAdminAction({ id: 'settings', label: '' });
      component.onAdminAction({ id: 'groups', label: '' });
      component.onAdminAction({ id: 'parameters', label: '' });
      component.onAdminAction({ id: 'question-bank', label: '' });

      expect(assigned).toBe(true);
      expect(settings).toBe(true);
      expect(groups).toBe(true);
      expect(parameters).toBe(true);
      expect(questionBank).toBe(true);
    });
  });
});
