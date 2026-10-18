import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortGradesToolbarComponent } from './cohort-grades-toolbar.component';

describe('CohortGradesToolbarComponent', () => {
  let fixture: ComponentFixture<CohortGradesToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGradesToolbarComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortGradesToolbarComponent);
    fixture.componentRef.setInput('statusOptions', [{ value: '', label: 'Todos los estados' }]);
  });

  it('offers search, status, pending and view controls inside a labelled group', () => {
    fixture.componentRef.setInput('groupOptions', [
      { value: '', label: 'Todos los grupos' },
      { value: 'g1', label: 'Grupo A' },
    ]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Filtros de calificaciones',
    );
    expect(host.querySelector('generic-search-field')).not.toBeNull();
    expect(host.querySelectorAll('generic-select')).toHaveLength(2);
    expect(host.querySelector('generic-switch')).not.toBeNull();
    expect(host.querySelector('generic-view-toggle')).not.toBeNull();
  });

  it('hides the group filter when the course has no groups', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-select')).toHaveLength(
      1,
    );
  });
});
