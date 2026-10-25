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
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.componentRef.setInput('challengeOptions', [{ value: '', label: 'Todos los desafíos' }]);
  });

  it('offers search, export and view on top, and the group filter in a labelled group', () => {
    fixture.componentRef.setInput('groupOptions', [
      { value: '', label: 'Todos los grupos' },
      { value: 'g1', label: 'Grupo A' },
    ]);
    fixture.componentRef.setInput('challengeOptions', [
      { value: '', label: 'Todos los desafíos' },
      { value: 'c1', label: 'Desafío 1' },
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
    expect(host.querySelectorAll('generic-select')).toHaveLength(1);
    expect(host.querySelector('generic-switch')).toBeNull();
    expect(host.querySelector('generic-view-toggle')).not.toBeNull();
  });

  it('offers group and challenge filters when there are choices', () => {
    fixture.componentRef.setInput('groupOptions', [
      { value: '', label: 'Todos los grupos' },
      { value: 'g1', label: 'Grupo A' },
    ]);
    fixture.componentRef.setInput('challengeOptions', [
      { value: '', label: 'Todos los desafíos' },
      { value: 'c1', label: 'Desafío 1' },
    ]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const filters = host.querySelector('.filters');

    expect(filters?.querySelectorAll('generic-select')).toHaveLength(1);
    expect(filters?.querySelector('app-searchable-select')).not.toBeNull();
    expect(filters?.textContent).toContain('Grupo');
    expect(filters?.textContent).toContain('Desafío');
  });

  it('offers the correction shortcuts only when the page passes them', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href]')).toBeNull();
    expect(host.querySelector('.dropdown-trigger-btn')).toBeNull();

    fixture.componentRef.setInput('correctionsLink', '/challenges/theoretical/corrections');
    fixture.componentRef.setInput('submissionItems', [{ id: 'c1', label: 'Loops TP' }]);
    fixture.detectChanges();

    const link = host.querySelector('a[href]');
    expect(link?.getAttribute('href')).toBe('/challenges/theoretical/corrections');
    expect(link?.textContent).toContain('Corregir preguntas abiertas');
    expect(host.querySelector('.dropdown-trigger-btn')?.textContent).toContain('Ver entregas');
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

  it('offers the appeals only when the page passes them (HU122)', () => {
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Apelaciones');

    fixture.componentRef.setInput('appealsLink', '/courses/cohort-1/grades/appeals');
    fixture.detectChanges();

    const link = host.querySelector('a[href="/courses/cohort-1/grades/appeals"]');
    expect(link?.textContent).toContain('Apelaciones');
  });

  it('hides the group filter when there is nothing to choose', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-select')).toHaveLength(
      0,
    );
  });
});
