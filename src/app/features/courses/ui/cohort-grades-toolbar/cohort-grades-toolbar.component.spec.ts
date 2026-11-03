import { OverlayContainer } from '@angular/cdk/overlay';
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

  /** The filters live in the popover of the «Filtros» button, rendered in the overlay. */
  async function openFilters(): Promise<HTMLElement | null> {
    fixture.componentInstance.filtersOpen.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return TestBed.inject(OverlayContainer).getContainerElement().querySelector('.filters');
  }

  it('offers search, export and view on top, and the group filter in a labelled group', async () => {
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
    expect(host.querySelector('.primary-row generic-button')?.textContent).toContain(
      'Exportar CSV',
    );
    expect(host.querySelector('generic-search-field')).not.toBeNull();
    expect(host.querySelector('generic-switch')).toBeNull();
    expect(host.querySelector('generic-view-toggle')).not.toBeNull();

    const filters = await openFilters();
    expect(filters?.getAttribute('aria-label')).toBe('Filtrar por');
    expect(filters?.querySelectorAll('generic-select')).toHaveLength(1);
  });

  it('offers group and challenge filters when there are choices', async () => {
    fixture.componentRef.setInput('groupOptions', [
      { value: '', label: 'Todos los grupos' },
      { value: 'g1', label: 'Grupo A' },
    ]);
    fixture.componentRef.setInput('challengeOptions', [
      { value: '', label: 'Todos los desafíos' },
      { value: 'c1', label: 'Desafío 1' },
    ]);
    fixture.detectChanges();
    const filters = await openFilters();

    expect(filters?.querySelectorAll('generic-select')).toHaveLength(1);
    expect(filters?.querySelector('app-searchable-select')).not.toBeNull();
    expect(filters?.textContent).toContain('Grupo');
    expect(filters?.textContent).toContain('Desafío');
  });

  it('offers the review queue and the submissions menu only when the page passes them', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href]')).toBeNull();
    expect(host.querySelector('.dropdown-trigger-btn')).toBeNull();

    fixture.componentRef.setInput('reviewQueueLink', '/courses/c1/review-queue');
    fixture.componentRef.setInput('submissionItems', [{ id: 'c1', label: 'Loops TP' }]);
    fixture.detectChanges();

    const queue = host.querySelector('a[href="/courses/c1/review-queue"]');
    expect(queue?.textContent).toContain('Entregas a revisar');
    expect(queue?.classList.contains('tpi-btn-gold')).toBe(true);
    expect(host.querySelector('.dropdown-trigger-btn')?.textContent).toContain('Ver entregas');
    expect(host.textContent).not.toContain('Corregir pendientes');
  });

  it('searches the submissions menu and asks the page for the tracking of the chosen challenge', async () => {
    fixture.componentRef.setInput('submissionItems', [
      { id: 'c1', label: 'Loops TP' },
      { id: 'c2', label: 'Arrays TP' },
    ]);
    fixture.detectChanges();
    const requested: string[] = [];
    fixture.componentInstance.submissionsRequested.subscribe(id => requested.push(id));

    fixture.componentInstance.submissionsOpen.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    expect(overlay.querySelectorAll('[role="option"]')).toHaveLength(2);

    fixture.componentInstance.onSubmissionsSearchChange('arr');
    fixture.detectChanges();
    expect(fixture.componentInstance.filteredSubmissionItems()).toEqual([
      { id: 'c2', label: 'Arrays TP' },
    ]);

    fixture.componentInstance.onSubmissionsSearchChange('zzz');
    fixture.detectChanges();
    expect(overlay.textContent).toContain('No se encontraron desafíos');

    fixture.componentInstance.onSubmissionsSearchChange('arr');
    fixture.componentInstance.onSubmissionsSearchKeydown(
      new KeyboardEvent('keydown', { key: 'Enter' }),
    );

    expect(requested).toEqual(['c2']);
    expect(fixture.componentInstance.submissionsOpen()).toBe(false);
  });

  it('offers the recalculation of the filtered challenge only when the page passes the link', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href="/challenges/practical/recalculation/c1"]')).toBeNull();

    fixture.componentRef.setInput('recalculationLink', '/challenges/practical/recalculation/c1');
    fixture.detectChanges();
    expect(
      host.querySelector('a[href="/challenges/practical/recalculation/c1"]')?.textContent,
    ).toContain('Recalcular notas');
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

  it('hides the group filter when there is nothing to choose', () => {
    fixture.componentRef.setInput('groupOptions', [{ value: '', label: 'Todos los grupos' }]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-select')).toHaveLength(
      0,
    );
  });
});
