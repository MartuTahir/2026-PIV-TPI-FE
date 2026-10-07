import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { CohortRole, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CohortCatalogSummary } from '../../data-access/catalog-summary.models';
import { CatalogSummaryService } from '../../data-access/catalog-summary.service';
import { CatalogManageListPageComponent } from './catalog-manage-list-page.component';

function cohort(overrides: Partial<CourseCohortItem> = {}): CourseCohortItem {
  return {
    id: 'c-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-31',
    professorRole: CohortRole.Professor,
    ...overrides,
  };
}

describe('CatalogManageListPageComponent', () => {
  let fixture: ComponentFixture<CatalogManageListPageComponent>;
  let getMyCohortsResource: ReturnType<typeof vi.fn>;

  const mockValue = signal<
    { content: CourseCohortItem[]; totalElements: number; totalPages: number } | undefined
  >(undefined);
  const mockIsLoading = signal(false);
  const mockError = signal<unknown>(undefined);
  const reloadSpy = vi.fn();

  const fakeResource = {
    value: mockValue.asReadonly(),
    isLoading: mockIsLoading.asReadonly(),
    error: mockError.asReadonly(),
    reload: reloadSpy,
  };

  let summaryResource: ReturnType<typeof vi.fn>;
  const summaryValue = signal<CohortCatalogSummary[] | undefined>(undefined);
  const summaryLoading = signal(false);
  const summaryError = signal<unknown>(undefined);
  const fakeSummaryResource = {
    value: summaryValue.asReadonly(),
    isLoading: summaryLoading.asReadonly(),
    error: summaryError.asReadonly(),
    hasValue: (): boolean => summaryValue() !== undefined,
  };

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    mockValue.set(undefined);
    mockIsLoading.set(false);
    mockError.set(undefined);
    reloadSpy.mockReset();
    getMyCohortsResource = vi.fn(() => fakeResource);
    summaryValue.set(undefined);
    summaryLoading.set(false);
    summaryError.set(undefined);
    summaryResource = vi.fn(() => fakeSummaryResource);

    await TestBed.configureTestingModule({
      imports: [CatalogManageListPageComponent],
      providers: [
        provideRouter([]),
        { provide: CoursesService, useValue: { getMyCohortsResource } },
        { provide: CatalogSummaryService, useValue: { summaryResource } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogManageListPageComponent);
    fixture.detectChanges();
  });

  it('requests every status by passing a status function that resolves to ALL', () => {
    const statusArg = getMyCohortsResource.mock.calls[0]?.[0] as () => string;
    expect(statusArg()).toBe('ALL');
  });

  it('respects an explicit status input when provided', () => {
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const statusArg = getMyCohortsResource.mock.calls[0]?.[0] as () => string;
    expect(statusArg()).toBe('ACTIVE');
  });

  it('leaves enter mode to default to ACTIVE when the route sets no status', () => {
    fixture.componentRef.setInput('mode', 'enter');
    fixture.detectChanges();

    expect(fixture.componentInstance.cohortStatus()).toBe('ACTIVE');
  });

  describe('scope switch between the active and all cohorts', () => {
    function scopeButton(label: string): HTMLButtonElement | undefined {
      return Array.from(
        element().querySelectorAll<HTMLButtonElement>('generic-segmented button'),
      ).find(btn => btn.textContent?.includes(label));
    }

    function statusNow(): string {
      return (getMyCohortsResource.mock.calls[0]?.[0] as () => string)();
    }

    it('starts on "Activas" at the ACTIVE route and on "Todas" at the manage route', () => {
      expect(scopeButton('Todas')?.getAttribute('aria-pressed')).toBe('true');

      fixture.componentRef.setInput('status', 'ACTIVE');
      fixture.detectChanges();

      expect(scopeButton('Activas')?.getAttribute('aria-pressed')).toBe('true');
      expect(element().querySelector('generic-segmented')?.getAttribute('label')).toBe(
        'Qué cohortes mostrar',
      );
    });

    it('switches in place, asking for the other status and going back to page 0', () => {
      fixture.componentRef.setInput('status', 'ACTIVE');
      fixture.detectChanges();
      fixture.componentInstance.page.set(2);

      scopeButton('Todas')?.click();
      fixture.detectChanges();

      expect(statusNow()).toBe('ALL');
      expect(fixture.componentInstance.page()).toBe(0);
    });

    it('does not show it in enter mode', () => {
      fixture.componentRef.setInput('mode', 'enter');
      fixture.detectChanges();

      expect(element().querySelector('generic-segmented')).toBeNull();
      expect(element().querySelector('generic-view-toggle')).toBeNull();
    });

    it('lets the professor switch to all cohorts when none is active', () => {
      fixture.componentRef.setInput('status', 'ACTIVE');
      mockValue.set({ content: [], totalElements: 0, totalPages: 0 });
      fixture.detectChanges();

      const empty = element().querySelector('generic-empty-state');
      expect(empty?.textContent).toContain('No tenés cohortes activas');
      empty?.querySelector('button')?.click();
      fixture.detectChanges();

      expect(statusNow()).toBe('ALL');
    });
  });

  it('switches between the card grid and the list layout', () => {
    mockValue.set({ content: [cohort()], totalElements: 1, totalPages: 1 });
    fixture.detectChanges();
    expect(element().querySelector('app-vitrina-card .vit-card')?.classList).not.toContain(
      'is-list',
    );

    element().querySelectorAll<HTMLButtonElement>('generic-view-toggle button')[1]?.click();
    fixture.detectChanges();

    expect(element().querySelector('app-vitrina-card .vit-card')?.classList).toContain('is-list');
  });

  it('falls back to manage mode when the route binds an undefined mode', () => {
    fixture.componentRef.setInput('mode', undefined);
    fixture.detectChanges();

    expect(fixture.componentInstance.pickerMode()).toBe('manage');
  });

  describe('enter mode', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('mode', 'enter');
      fixture.detectChanges();
    });

    it('asks only for the active cohorts and never for a vitrina summary', () => {
      mockValue.set({ content: [cohort({ id: 'c-1' })], totalElements: 1, totalPages: 1 });
      fixture.detectChanges();

      const statusArg = getMyCohortsResource.mock.calls[0]?.[0] as () => string;
      expect(statusArg()).toBe('ACTIVE');
      const idsArg = summaryResource.mock.calls[0]?.[0] as () => string[];
      expect(idsArg()).toEqual([]);
    });

    it('renders the cards in enter mode, leading to the course market', () => {
      mockValue.set({ content: [cohort({ id: 'c-1' })], totalElements: 1, totalPages: 1 });
      fixture.detectChanges();

      const button = element().querySelector<HTMLButtonElement>('app-cohort-manage-card button');
      expect(button?.textContent?.trim()).toBe('Entrar al mercado');
      expect(element().querySelector('.cohorts-grid')?.textContent).not.toContain(
        'Gestionar vitrina',
      );
    });

    it('names the items "cursos", not "cohortes", in its loading and pagination texts', () => {
      mockIsLoading.set(true);
      fixture.detectChanges();
      expect(element().querySelector('[aria-busy="true"]')?.getAttribute('aria-label')).toBe(
        'Cargando tus cursos',
      );

      mockIsLoading.set(false);
      mockValue.set({ content: [cohort()], totalElements: 12, totalPages: 2 });
      fixture.detectChanges();
      expect(element().querySelector('nav.pagination-bar')?.textContent).toContain('(12 cursos)');
    });

    it('strictly filters out non-active cohorts (drafts, archived) even if returned by the backend', () => {
      mockValue.set({
        content: [
          cohort({ id: 'c-1', courseBaseName: 'Curso Activo', status: 'ACTIVE' }),
          cohort({ id: 'c-2', courseBaseName: 'Curso Borrador', status: 'DRAFT' }),
          cohort({ id: 'c-3', courseBaseName: 'Curso Archivado', status: 'ARCHIVED' }),
        ],
        totalElements: 3,
        totalPages: 1,
      });
      fixture.detectChanges();

      const cards = element().querySelectorAll('app-cohort-manage-card');
      expect(cards.length).toBe(1);
      expect(cards[0]?.textContent).toContain('Curso Activo');
      expect(element().textContent).not.toContain('Curso Borrador');
      expect(element().textContent).not.toContain('Curso Archivado');
    });

    it('explains how to get a course when the user has none', () => {
      mockValue.set({ content: [], totalElements: 0, totalPages: 0 });
      fixture.detectChanges();

      expect(element().textContent).toContain('No tenés cursos activos');
      expect(
        element().querySelector('generic-button[routerLink="/roadmap/student"]'),
      ).not.toBeNull();
    });
  });

  it('shows skeleton cards in a grid marked aria-busy while loading', () => {
    mockIsLoading.set(true);
    fixture.detectChanges();

    const loadingGrid = element().querySelector('[aria-busy="true"]');
    expect(loadingGrid).not.toBeNull();
    expect(loadingGrid?.querySelectorAll('app-cohort-manage-card-skeleton').length).toBe(3);
    expect(element().querySelector('app-cohort-manage-card')).toBeNull();
  });

  it('shows an error state with a Reintentar action that reloads the list', () => {
    mockError.set(new Error('network'));
    fixture.detectChanges();

    const emptyState = element().querySelector('generic-empty-state');
    expect(emptyState?.textContent).toContain('No pudimos cargar tus cohortes');

    const retry = element().querySelector<HTMLButtonElement>('generic-empty-state button');
    retry?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state with a CTA to /courses when there are no cohorts', () => {
    mockValue.set({ content: [], totalElements: 0, totalPages: 0 });
    fixture.detectChanges();

    const emptyState = element().querySelector('generic-empty-state');
    expect(emptyState).not.toBeNull();
    const cta = element().querySelector('generic-button[routerLink="/courses"]');
    expect(cta).not.toBeNull();
  });

  it('renders one card per cohort', () => {
    mockValue.set({
      content: [cohort({ id: 'c-1' }), cohort({ id: 'c-2' })],
      totalElements: 2,
      totalPages: 1,
    });
    fixture.detectChanges();

    expect(element().querySelectorAll('app-vitrina-card').length).toBe(2);
  });

  it('lists active cohorts first, then drafts, then archived', () => {
    mockValue.set({
      content: [
        cohort({ id: 'archived', courseBaseName: 'Archivada', status: 'ARCHIVED' }),
        cohort({ id: 'draft', courseBaseName: 'Borrador', status: 'DRAFT' }),
        cohort({ id: 'active', courseBaseName: 'Activa', status: 'ACTIVE' }),
      ],
      totalElements: 3,
      totalPages: 1,
    });
    fixture.detectChanges();

    const names = Array.from(element().querySelectorAll('app-vitrina-card .vit-name')).map(node =>
      node.textContent?.trim(),
    );
    expect(names).toEqual(['Activa', 'Borrador', 'Archivada']);
  });

  it('shows the management heading by default and the one given by the route data', () => {
    expect(element().querySelector('h1')?.textContent).toContain('Vitrinas');

    fixture.componentRef.setInput('heading', 'Mercado');
    fixture.componentRef.setInput('subtitle', 'Elegí una cohorte para abrir su vitrina.');
    fixture.detectChanges();

    expect(element().querySelector('h1')?.textContent).toContain('Mercado');
    expect(element().querySelector('.page-subtitle')?.textContent).toContain(
      'Elegí una cohorte para abrir su vitrina.',
    );
  });

  describe('vitrina summary', () => {
    beforeEach(() => {
      mockValue.set({
        content: [cohort({ id: 'c-1' }), cohort({ id: 'c-2', courseBaseName: 'Programación III' })],
        totalElements: 2,
        totalPages: 1,
      });
      fixture.detectChanges();
    });

    function summaryText(index: number): string {
      const cards = element().querySelectorAll('app-vitrina-card');
      return cards[index]?.querySelector('.vit-stock')?.textContent ?? '';
    }

    it('asks for the summary of every cohort of the page in one resource', () => {
      expect(summaryResource).toHaveBeenCalledTimes(1);
      const idsArg = summaryResource.mock.calls[0]?.[0] as () => string[];
      expect(idsArg()).toEqual(['c-1', 'c-2']);
    });

    it('hides the summary while it loads', () => {
      summaryLoading.set(true);
      fixture.detectChanges();

      expect(element().querySelector('.vit-stock')).toBeNull();
    });

    it('shows each card its own figures, and a dash for a cohort left out', () => {
      summaryValue.set([
        { courseId: 'c-1', activeOffers: 3, inactiveOffers: 1, lastUpdatedAt: null },
      ]);
      fixture.detectChanges();

      expect(summaryText(0)).toContain('3 ofertas activas');
      expect(summaryText(0)).toContain('1 pausada');
      expect(summaryText(1)).toContain('—');
    });

    it('keeps the list and its actions when the summary fails', () => {
      summaryError.set(new Error('market down'));
      fixture.detectChanges();

      expect(element().querySelectorAll('app-vitrina-card').length).toBe(2);
      expect(summaryText(0)).toContain('—');
      expect(element().querySelectorAll('app-vitrina-card generic-button button').length).toBe(2);
    });
  });

  it('hides pagination when there is a single page', () => {
    mockValue.set({ content: [cohort()], totalElements: 1, totalPages: 1 });
    fixture.detectChanges();

    expect(element().querySelector('nav.pagination-bar')).toBeNull();
  });

  it('advances and retreats the page signal within bounds via next/prev', () => {
    mockValue.set({
      content: [cohort()],
      totalElements: 21,
      totalPages: 3,
    });
    fixture.detectChanges();

    const pageArg = getMyCohortsResource.mock.calls[0]?.[1] as () => number;
    expect(pageArg()).toBe(0);

    const nextButton = Array.from(
      element().querySelectorAll<HTMLButtonElement>('nav.pagination-bar button'),
    ).find(btn => btn.textContent?.includes('Siguiente'));
    nextButton?.click();
    fixture.detectChanges();
    expect(pageArg()).toBe(1);

    const prevButton = Array.from(
      element().querySelectorAll<HTMLButtonElement>('nav.pagination-bar button'),
    ).find(btn => btn.textContent?.includes('Anterior'));
    prevButton?.click();
    fixture.detectChanges();
    expect(pageArg()).toBe(0);

    prevButton?.click();
    fixture.detectChanges();
    expect(pageArg()).toBe(0);
  });
});
