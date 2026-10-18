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
    fixture.componentRef.setInput('roleLabel', 'Profesor');
    fixture.detectChanges();
  });

  it('renders the course title', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const title = compiled.querySelector('.course-title');
    expect(title?.textContent).toContain('Algoritmos y Estructuras de Datos');
  });

  it('renders status badge and role badge', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Activo');
    expect(compiled.textContent).toContain('Profesor');
  });

  it('renders formatted period dates', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('15/03/2026 — 20/07/2026');
  });

  it('renders the invitation code and copy button', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const codeEl = compiled.querySelector('.invitation-code');
    expect(codeEl?.textContent).toContain('ALGO-2026');
  });

  it('emits back event when clicking return button', () => {
    let backEmitted = false;
    component.back.subscribe(() => {
      backEmitted = true;
    });

    const compiled = fixture.nativeElement as HTMLElement;
    const backBtn = compiled.querySelector<HTMLElement>('generic-button')!;
    backBtn.click();

    expect(backEmitted).toBe(true);
  });

  it('shows the configured display name and the color mark', () => {
    fixture.componentRef.setInput('cohort', {
      ...mockCohort,
      settings: { displayName: 'Comisión 1 - Mañana', color: '#3A86FF' },
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.course-title')?.textContent).toContain('Comisión 1 - Mañana');
    expect(compiled.querySelector<HTMLElement>('.color-mark')?.style.background).toBeTruthy();
  });

  it('keeps the course base name as title when no display name is configured', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.course-title')?.textContent).toContain(
      mockCohort.courseBaseName,
    );
    expect(compiled.querySelector('.course-base-name')).toBeNull();
    expect(compiled.querySelector('.color-mark')).toBeNull();
  });

  it('renders the backpack (mochila) link inside the course for students', () => {
    fixture.componentRef.setInput('isStudent', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const mochilaLink = compiled.querySelector<HTMLAnchorElement>('.hud-inventory-link');
    expect(mochilaLink).not.toBeNull();
    expect(mochilaLink?.textContent).toContain('Mochila');
    expect(mochilaLink?.getAttribute('href')).toContain('/accounting/inventory');
  });

  it('renders student stats when accounting balance is present', () => {
    fixture.componentRef.setInput('isStudent', true);
    fixture.componentRef.setInput('studentStats', {
      lives: 4,
      maxLives: 5,
      coins: 300,
      xp: 50,
      level: 2,
      currentXp: 50,
      levelXp: 100,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('4/5');
    expect(compiled.textContent).toContain('300');
    expect(compiled.textContent).toContain('Nivel 2');
    expect(compiled.textContent).toContain('50/100 XP');
  });

  describe('invitation code actions', () => {
    function compiled(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    function buttonByAria(label: string): HTMLButtonElement | null {
      return (
        compiled().querySelector<HTMLButtonElement>(`[aria-label="${label}"] button`) ??
        compiled().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
      );
    }

    function customizeButton(): HTMLButtonElement | null {
      return buttonByAria('Personalizar código de invitación');
    }

    function regenerateButton(): HTMLButtonElement | null {
      return buttonByAria('Regenerar código de invitación');
    }

    it('shows customize and regenerate to a professor who can write', () => {
      expect(customizeButton()).not.toBeNull();
      expect(regenerateButton()).not.toBeNull();
      expect(compiled().textContent).toContain('Personalizar');
    });

    it('emits editCode when customize is clicked', () => {
      let emitted = false;
      component.editCode.subscribe(() => (emitted = true));

      customizeButton()!.click();

      expect(emitted).toBe(true);
    });

    it('emits regenerate when regenerate is clicked', () => {
      let emitted = false;
      component.regenerate.subscribe(() => (emitted = true));

      regenerateButton()!.click();

      expect(emitted).toBe(true);
    });

    it('hides both actions from a read-only professor', () => {
      fixture.componentRef.setInput('canWrite', false);
      fixture.detectChanges();

      expect(customizeButton()).toBeNull();
      expect(regenerateButton()).toBeNull();
      expect(compiled().querySelector('.invitation-code')?.textContent).toContain('ALGO-2026');
    });

    it('hides the whole invitation card from a student', () => {
      fixture.componentRef.setInput('canWrite', false);
      fixture.componentRef.setInput('isStudent', true);
      fixture.detectChanges();

      expect(customizeButton()).toBeNull();
      expect(compiled().querySelector('.invitation-code')).toBeNull();
    });

    it('disables customize while a regeneration is in flight', () => {
      fixture.componentRef.setInput('regenerating', true);
      fixture.detectChanges();

      expect(customizeButton()!.disabled).toBe(true);
    });

    it('disables both actions while a custom code is being saved', () => {
      fixture.componentRef.setInput('savingCode', true);
      fixture.detectChanges();

      expect(customizeButton()!.disabled).toBe(true);
      expect(regenerateButton()!.disabled).toBe(true);
    });
  });
});
