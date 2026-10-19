import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortGradesToolbarComponent } from './cohort-grades-toolbar.component';

describe('CohortGradesToolbarComponent', () => {
  let fixture: ComponentFixture<CohortGradesToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGradesToolbarComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortGradesToolbarComponent);
    fixture.componentRef.setInput('statusOptions', [{ value: '', label: 'Todos los estados' }]);
  });

  it('offers search, export and view on top, and the filters in a labelled group', () => {
    fixture.componentRef.setInput('sectionOptions', [
      { value: '', label: 'Todas las secciones' },
      { value: 's1', label: 'Unidad 1' },
      { value: 's2', label: 'Unidad 2' },
    ]);
    fixture.componentRef.setInput('groupOptions', [
      { value: '', label: 'Todos los grupos' },
      { value: 'g1', label: 'Grupo A' },
    ]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('section')?.getAttribute('aria-label')).toBe(
      'Filtros de calificaciones',
    );
    expect(host.querySelector('.filters')?.getAttribute('aria-label')).toBe('Filtrar por');
    expect(host.querySelector('.primary-row generic-button')?.textContent).toContain(
      'Exportar CSV',
    );
    expect(host.querySelector('generic-search-field')).not.toBeNull();
    expect(host.querySelectorAll('generic-select')).toHaveLength(3);
    expect(host.querySelector('generic-switch')).toBeNull();
    expect(host.querySelector('generic-view-toggle')).not.toBeNull();
  });

  it('offers the correction shortcuts only when the page passes them', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href]')).toBeNull();
    expect(host.querySelector('generic-dropdown')).toBeNull();

    fixture.componentRef.setInput('correctionsLink', '/challenges/theoretical/corrections');
    fixture.componentRef.setInput('submissionItems', [{ id: 'c1', label: 'Loops TP' }]);
    fixture.detectChanges();

    const link = host.querySelector('a[href]');
    expect(link?.getAttribute('href')).toBe('/challenges/theoretical/corrections');
    expect(link?.textContent).toContain('Corregir pendientes');
    expect(host.querySelector('generic-dropdown')?.textContent).toContain('Ver entregas');
  });

  it('asks the page to export, and only when there is something to export', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.componentRef.setInput('canExport', false);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    let requests = 0;
    fixture.componentInstance.exportRequested.subscribe(() => requests++);

    expect(
      host.querySelector<HTMLButtonElement>('.primary-row generic-button button')?.disabled,
    ).toBe(true);
    fixture.componentRef.setInput('canExport', true);
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.primary-row generic-button button')?.click();

    expect(requests).toBe(1);
  });

  it('hides the group and section filters when there is nothing to choose', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-select')).toHaveLength(
      1,
    );
  });
});
