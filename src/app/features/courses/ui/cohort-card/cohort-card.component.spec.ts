import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { CourseCohortItem } from '../../data-access/course-cohort.models';
import { CohortCardComponent } from './cohort-card.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('CohortCardComponent', () => {
  let component: CohortCardComponent;
  let fixture: ComponentFixture<CohortCardComponent>;
  let compiled: HTMLElement;

  const mockCohortActive: CourseCohortItem = {
    id: 'c1-1111-2222',
    courseBaseName: 'Programación Web Frontend',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    professorRole: 'PROFESSOR',
    invitationCode: 'FRONT-2026',
  };

  const mockCohortDraft: CourseCohortItem = {
    id: 'c2-3333-4444',
    courseBaseName: 'Arquitectura de Software',
    status: 'DRAFT',
    startDate: '2026-08-01',
    endDate: '2026-12-10',
    professorRole: 'PROFESSOR_READ_ONLY',
  };

  const mockCohortArchived: CourseCohortItem = {
    id: 'c3-5555-6666',
    courseBaseName: 'Base de Datos I',
    status: 'ARCHIVED',
    startDate: '2025-03-01',
    endDate: '2025-07-15',
    professorRole: 'PROFESSOR',
    invitationCode: 'BD-2025',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortCardComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
  });

  it('renders base course name and formatted dates', () => {
    fixture.componentRef.setInput('cohort', mockCohortActive);
    fixture.detectChanges();

    expect(compiled.querySelector('.course-name')?.textContent).toContain(
      'Programación Web Frontend',
    );
    expect(compiled.querySelector('.dates-text')?.textContent).toContain('01/03/2026');
    expect(compiled.querySelector('.dates-text')?.textContent).toContain('15/07/2026');
  });

  describe('Accessibility & Semantic Status Representation (CA1 & CA2)', () => {
    it('has tabindex="0" and role="article" for keyboard navigation (CA1)', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      const card = compiled.querySelector('.cohort-card');
      expect(card?.getAttribute('tabindex')).toBe('0');
      expect(card?.getAttribute('role')).toBe('article');
      expect(card?.getAttribute('aria-labelledby')).toBe('cohort-title-c1-1111-2222');
    });

    it('provides accessible aria-label and semantic icon for ACTIVE status (CA2)', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      const badge = fixture.debugElement.query(By.css('generic-badge'));
      expect(badge.attributes['aria-label']).toBe('Estado de la cohorte: Activa');
      expect(component.statusKey()).toBe('ACTIVE');
      expect(component.statusInfo().icon).toBe('check');
      expect(component.statusInfo().tone).toBe('green');
    });

    it('provides accessible aria-label and semantic icon for DRAFT status (CA2)', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      const badge = fixture.debugElement.query(By.css('generic-badge'));
      expect(badge.attributes['aria-label']).toBe('Estado de la cohorte: Borrador');
      expect(component.statusKey()).toBe('DRAFT');
      expect(component.statusInfo().icon).toBe('clock');
      expect(component.statusInfo().tone).toBe('gold');
    });

    it('provides accessible aria-label and semantic icon for ARCHIVED status (CA2)', () => {
      fixture.componentRef.setInput('cohort', mockCohortArchived);
      fixture.detectChanges();

      const badge = fixture.debugElement.query(By.css('generic-badge'));
      expect(badge.attributes['aria-label']).toBe('Estado de la cohorte: Archivada');
      expect(component.statusKey()).toBe('ARCHIVED');
      expect(component.statusInfo().icon).toBe('folder');
      expect(component.statusInfo().tone).toBe('neutral');
    });

    it('differentiates status using both text and icon, not color alone', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      const badgeContent = compiled.querySelector('.badge-content');
      expect(badgeContent?.querySelector('generic-icon')).toBeTruthy();
      expect(badgeContent?.querySelector('.badge-text')?.textContent).toContain('Activa');
    });
  });

  describe('Role-based Actions & Permissions (CA3)', () => {
    it('shows profesor titular and enables "Gestionar" button for active cohort with WRITE role', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      expect(compiled.querySelector('.prof-text')?.textContent).toContain('Profesor Titular');

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).toContain('Gestionar');
      expect(compiled.querySelector('.read-only-indicator')).toBeFalsy();
    });

    it('shows "Gestionar" button for draft cohort when user can mutate', () => {
      const mockDraftWritable: CourseCohortItem = {
        ...mockCohortDraft,
        professorRole: 'PROFESSOR',
      };
      fixture.componentRef.setInput('cohort', mockDraftWritable);
      fixture.detectChanges();

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).toContain('Gestionar');
    });

    it('shows gestor titular and enables "Gestionar" button for GESTOR role', () => {
      const mockCohortGestor: CourseCohortItem = {
        ...mockCohortActive,
        id: 'c-gestor-1',
        professorRole: 'GESTOR',
      };
      fixture.componentRef.setInput('cohort', mockCohortGestor);
      fixture.detectChanges();

      expect(compiled.querySelector('.prof-text')?.textContent).toContain(
        'Gestor Académico / Titular',
      );
      expect(component.canMutate()).toBe(true);

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).toContain('Gestionar');
      expect(compiled.querySelector('.read-only-indicator')).toBeFalsy();
    });

    it('shows solo lectura indicator and disables mutation buttons for PROFESSOR_READ_ONLY role', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      expect(component.canMutate()).toBe(false);

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).not.toContain('Gestionar');
      expect(buttonLabels).not.toContain('Editar');

      const readOnlyIndicator = compiled.querySelector('.read-only-indicator');
      expect(readOnlyIndicator).toBeTruthy();
      expect(readOnlyIndicator?.textContent).toContain('Solo lectura');
    });

    it('emits viewCohort output when clicking "Ver curso" button', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      let emittedCohort: CourseCohortItem | undefined;
      component.viewCohort.subscribe(c => (emittedCohort = c));

      component.onViewCohort();
      expect(emittedCohort).toEqual(mockCohortActive);
    });

    it('emits manageCohort output when clicking "Gestionar" button for WRITE role', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      let emittedCohort: CourseCohortItem | undefined;
      component.manageCohort.subscribe(c => (emittedCohort = c));

      component.onManageCohort();
      expect(emittedCohort).toEqual(mockCohortActive);
    });

    it('emits deleteCohort output when clicking "Dar de baja" button for DRAFT', () => {
      const mockDraftWritable: CourseCohortItem = {
        ...mockCohortDraft,
        professorRole: 'PROFESSOR',
      };
      fixture.componentRef.setInput('cohort', mockDraftWritable);
      fixture.detectChanges();

      let emittedCohort: CourseCohortItem | undefined;
      component.deleteCohort.subscribe(c => (emittedCohort = c));

      component.onDeleteCohort();
      expect(emittedCohort).toEqual(mockDraftWritable);
    });
    it('does not emit manageCohort when role is PROFESSOR_READ_ONLY', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      let emittedCohort: CourseCohortItem | undefined;
      component.manageCohort.subscribe(c => (emittedCohort = c));

      component.onManageCohort();
      expect(emittedCohort).toBeUndefined();
    });

    it('emits viewCohort when pressing Enter on the card article', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      let emitted = false;
      component.viewCohort.subscribe(() => (emitted = true));

      const card = compiled.querySelector('.cohort-card');
      if (card) {
        component.onCardEnter({ target: card, currentTarget: card } as unknown as Event);
      }

      expect(emitted).toBe(true);
    });
  });

  describe('Invitation Code', () => {
    it('displays the invitation code when available', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      expect(compiled.querySelector('.invitation-code')?.textContent).toContain('FRONT-2026');
    });

    it('hides the invitation row when no invitation code is present', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      expect(compiled.querySelector('.invitation-row')).toBeFalsy();
    });

    it('copies the invitation code to clipboard', async () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      let copiedText = '';
      Object.assign(navigator, {
        clipboard: {
          writeText: (text: string) => {
            copiedText = text;
            return Promise.resolve();
          },
        },
      });

      await component.copyInvitationCode();
      expect(copiedText).toBe('FRONT-2026');
      expect(component.copySuccess()).toBe(true);
    });

    it('handles clipboard failure gracefully', async () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      Object.assign(navigator, {
        clipboard: {
          writeText: () => Promise.reject(new Error('Permission denied')),
        },
      });

      await component.copyInvitationCode();
      expect(component.copySuccess()).toBe(false);
    });

    it('does nothing when copyInvitationCode is called without invitation code', async () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      await component.copyInvitationCode();
      expect(component.copySuccess()).toBe(false);
    });

    it('does not emit viewCohort when pressing Enter on a child element', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      let emitted = false;
      component.viewCohort.subscribe(() => (emitted = true));

      const card = compiled.querySelector('.cohort-card');
      const child = compiled.querySelector('.course-name');
      if (card && child) {
        component.onCardEnter({ target: child, currentTarget: card } as unknown as Event);
      }

      expect(emitted).toBe(false);
    });

    it('handles empty or malformed date strings', () => {
      const cohortWithMalformedDate: CourseCohortItem = {
        ...mockCohortActive,
        startDate: '',
        endDate: '2026/12/31',
      };
      fixture.componentRef.setInput('cohort', cohortWithMalformedDate);
      fixture.detectChanges();

      expect(component.formattedStartDate()).toBe('—');
      expect(component.formattedEndDate()).toBe('2026/12/31');
    });
  });

  describe('Cohort configuration', () => {
    it('shows the configured display name and color, keeping the course base name visible', () => {
      fixture.componentRef.setInput('cohort', {
        ...mockCohortActive,
        settings: { displayName: 'Comisión 1', color: '#3A86FF' },
      });
      fixture.detectChanges();

      expect(compiled.querySelector('.course-name')?.textContent).toContain('Comisión 1');
      expect(compiled.querySelector('.course-base-name')?.textContent).toContain(
        'Programación Web Frontend',
      );
      expect(compiled.querySelector('.color-mark')).toBeTruthy();
      expect(component.displayName()).toBe('Comisión 1');

      const card = compiled.querySelector<HTMLElement>('.cohort-card');
      expect(card?.classList).toContain('has-color');
      expect(card?.style.getPropertyValue('--cohort-color')).toBe('#3A86FF');
    });

    it('falls back to the course base name without a color mark', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      expect(component.displayName()).toBe('Programación Web Frontend');
      expect(compiled.querySelector('.color-mark')).toBeNull();
      expect(compiled.querySelector('.course-base-name')).toBeNull();
      expect(compiled.querySelector('.cohort-card')?.classList).not.toContain('has-color');
    });
  });
});
