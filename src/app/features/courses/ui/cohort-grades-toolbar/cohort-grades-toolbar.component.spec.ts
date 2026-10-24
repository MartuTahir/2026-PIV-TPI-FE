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
    fixture.componentRef.setInput('statusOptions', [
      { value: '', label: 'Todos los estados' },
      { value: 'APPROVED', label: 'Aprobado' },
    ]);
  });

  /** The filters live in a popover: its content renders in an overlay only while open. */
  function openFilters(): void {
    fixture.componentInstance.filtersOpen.set(true);
    fixture.detectChanges();
  }

  function overlaySelects(): NodeListOf<Element> {
    return document.querySelectorAll('.filters generic-select');
  }

  it('offers search, filters, more actions and view in one row, the selects in a labelled panel', () => {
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
    expect(host.querySelector('generic-search-field')).not.toBeNull();
    expect(host.querySelector('generic-popover')).not.toBeNull();
    expect(host.querySelector('generic-dropdown')?.textContent).toContain('Más acciones');
    expect(host.querySelector('generic-view-toggle')).not.toBeNull();
    expect(host.querySelector('generic-switch')).toBeNull();
    // No select is shown permanently.
    expect(host.querySelectorAll('generic-select')).toHaveLength(0);

    openFilters();
    expect(document.querySelector('.filters')?.getAttribute('aria-label')).toBe('Filtrar por');
    expect(overlaySelects()).toHaveLength(3);
  });

  it('makes the correction queue the primary action and lists the submissions in "Más acciones"', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href]')).toBeNull();
    expect(fixture.componentInstance.moreItems().map(item => item.label)).toEqual(['Exportar CSV']);

    fixture.componentRef.setInput('correctionsLink', '/challenges/theoretical/corrections');
    fixture.componentRef.setInput('submissionItems', [{ id: 'c1', label: 'Loops TP' }]);
    fixture.detectChanges();

    const link = host.querySelector('a[href]');
    expect(link?.getAttribute('href')).toBe('/challenges/theoretical/corrections');
    expect(link?.textContent).toContain('Corregir pendientes');
    expect(fixture.componentInstance.moreItems().map(item => item.label)).toEqual([
      'Exportar CSV',
      'Ver entregas: Loops TP',
    ]);

    let requested = '';
    fixture.componentInstance.submissionsRequested.subscribe(id => (requested = id));
    fixture.componentInstance.onMoreAction({ id: 'submissions:c1', label: '' });
    expect(requested).toBe('c1');
  });

  it('asks the page to export, and only when there is something to export', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.componentRef.setInput('canExport', false);
    fixture.detectChanges();
    let requests = 0;
    fixture.componentInstance.exportRequested.subscribe(() => requests++);

    expect(fixture.componentInstance.moreItems()[0]).toMatchObject({
      id: 'export',
      disabled: true,
    });

    fixture.componentRef.setInput('canExport', true);
    fixture.detectChanges();
    expect(fixture.componentInstance.moreItems()[0].disabled).toBe(false);
    fixture.componentInstance.onMoreAction(fixture.componentInstance.moreItems()[0]);

    expect(requests).toBe(1);
  });

  it('hides the group and section filters when there is nothing to choose', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();
    openFilters();

    expect(overlaySelects()).toHaveLength(1);
  });

  it('shows a removable chip per active filter and counts them on the filters button', () => {
    fixture.componentRef.setInput('groupOptions', [
      { value: '', label: 'Todos los grupos' },
      { value: 'g1', label: 'Grupo A' },
    ]);
    fixture.componentInstance.groupId.set('g1');
    fixture.componentInstance.status.set('APPROVED');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.activeFilters().map(filter => filter.label)).toEqual([
      'Grupo: Grupo A',
      'Estado: Aprobado',
    ]);
    expect(host.querySelectorAll('.active-filters .filter-chip')).toHaveLength(2);
    expect(fixture.componentInstance.filtersButtonLabel()).toContain('2');

    fixture.componentInstance.removeFilter('group');
    expect(fixture.componentInstance.groupId()).toBe('');

    fixture.componentInstance.clearFilters();
    fixture.detectChanges();
    expect(fixture.componentInstance.status()).toBe('');
    expect(host.querySelector('.active-filters')).toBeNull();
  });
});
