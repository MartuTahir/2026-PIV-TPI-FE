import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { CourseCohortItem } from '../../data-access/course-cohort.models';
import { CohortCardComponent } from './cohort-card.component';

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
    professorRole: 'PROFESOR',
    invitationCode: 'FRONT-2026',
  };

  const mockCohortDraft: CourseCohortItem = {
    id: 'c2-3333-4444',
    courseBaseName: 'Arquitectura de Software',
    status: 'DRAFT',
    startDate: '2026-08-01',
    endDate: '2026-12-10',
    professorRole: 'PROFESOR_LECTURA',
  };

  const mockCohortArchived: CourseCohortItem = {
    id: 'c3-5555-6666',
    courseBaseName: 'Base de Datos I',
    status: 'ARCHIVED',
    startDate: '2025-03-01',
    endDate: '2025-07-15',
    professorRole: 'PROFESOR',
    invitationCode: 'BD-2025',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortCardComponent],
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
      expect(component.statusInfo().label).toBe('Activa');
      expect(component.statusInfo().icon).toBe('check');
      expect(component.statusInfo().tone).toBe('green');
    });

    it('provides accessible aria-label and semantic icon for DRAFT status (CA2)', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      const badge = fixture.debugElement.query(By.css('generic-badge'));
      expect(badge.attributes['aria-label']).toBe('Estado de la cohorte: Borrador');
      expect(component.statusInfo().label).toBe('Borrador');
      expect(component.statusInfo().icon).toBe('clock');
      expect(component.statusInfo().tone).toBe('gold');
    });

    it('provides accessible aria-label and semantic icon for ARCHIVED status (CA2)', () => {
      fixture.componentRef.setInput('cohort', mockCohortArchived);
      fixture.detectChanges();

      const badge = fixture.debugElement.query(By.css('generic-badge'));
      expect(badge.attributes['aria-label']).toBe('Estado de la cohorte: Archivada');
      expect(component.statusInfo().label).toBe('Archivada');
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
    it('shows PROFESOR role badge and enables "Gestionar" button for PROFESOR role', () => {
      fixture.componentRef.setInput('cohort', mockCohortActive);
      fixture.detectChanges();

      expect(compiled.querySelector('.role-badge')?.textContent).toContain(
        'Profesor con Escritura',
      );

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).toContain('Gestionar');
      expect(compiled.querySelector('.read-only-indicator')).toBeFalsy();
    });

    it('shows GESTOR badge and enables "Gestionar" button for GESTOR role', () => {
      const mockCohortGestor: CourseCohortItem = {
        ...mockCohortActive,
        id: 'c-gestor-1',
        professorRole: 'GESTOR',
      };
      fixture.componentRef.setInput('cohort', mockCohortGestor);
      fixture.detectChanges();

      expect(compiled.querySelector('.role-badge')?.textContent).toContain('Gestor');
      expect(component.canMutate()).toBe(true);

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).toContain('Gestionar');
      expect(compiled.querySelector('.read-only-indicator')).toBeFalsy();
    });

    it('shows PROFESOR_LECTURA badge and removes "Gestionar" button for PROFESOR_LECTURA role', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      expect(compiled.querySelector('.role-badge')?.textContent).toContain('Profesor Solo Lectura');
      expect(component.canMutate()).toBe(false);

      const buttons = Array.from(compiled.querySelectorAll('.actions generic-button'));
      const buttonLabels = buttons.map(b => b.textContent?.trim());
      expect(buttonLabels).toContain('Ver curso');
      expect(buttonLabels).not.toContain('Gestionar');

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

    it('does not emit manageCohort when role is PROFESOR_LECTURA', () => {
      fixture.componentRef.setInput('cohort', mockCohortDraft);
      fixture.detectChanges();

      let emittedCohort: CourseCohortItem | undefined;
      component.manageCohort.subscribe(c => (emittedCohort = c));

      component.onManageCohort();
      expect(emittedCohort).toBeUndefined();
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

  describe('Cohort duration', () => {
    function durationFor(startDate: string, endDate: string): string {
      fixture.componentRef.setInput('cohort', { ...mockCohortActive, startDate, endDate });
      fixture.detectChanges();
      return component.durationLabel();
    }

    it('shows the duration under the dates in months and weeks for long cohorts', () => {
      expect(durationFor('2026-03-01', '2026-07-15')).toBe('5 meses (19 semanas)');
      expect(compiled.querySelector('.duration-hint')?.textContent).toContain(
        'Duración: 5 meses (19 semanas)',
      );
    });

    it('uses the singular for a one month cohort', () => {
      expect(durationFor('2026-03-01', '2026-03-29')).toBe('1 mes (4 semanas)');
    });

    it('shows weeks and days for cohorts shorter than four weeks', () => {
      expect(durationFor('2026-03-01', '2026-03-20')).toBe('3 semanas (19 días)');
      expect(durationFor('2026-03-01', '2026-03-09')).toBe('1 semana (8 días)');
    });

    it('shows only days for cohorts shorter than a week', () => {
      expect(durationFor('2026-03-01', '2026-03-04')).toBe('3 días');
      expect(durationFor('2026-03-01', '2026-03-02')).toBe('1 día');
    });

    it('hides the duration when the range is empty, reversed or unparseable', () => {
      expect(durationFor('2026-03-01', '2026-03-01')).toBe('');
      expect(durationFor('2026-07-15', '2026-03-01')).toBe('');
      expect(durationFor('', '2026-07-15')).toBe('');
      expect(durationFor('no-es-fecha', '2026-07-15')).toBe('');
      expect(compiled.querySelector('.duration-hint')).toBeNull();
    });
  });
});
