import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { mockOverlayLayout, press } from '../../../../core/a11y/testing/overlay-focus-test-helpers';
import {
  ChallengeMarketplacePageComponent,
  MARKETPLACE_PAGE_SIZE,
  MARKETPLACE_SEARCH_DEBOUNCE_MS,
  MARKETPLACE_VIEW_KEY,
} from './challenge-marketplace-page.component';

const endpoint = '/api/engine-challenge/challenges/marketplace';

function previewEndpoint(id: string): string {
  return `${endpoint}/${encodeURIComponent(id)}/preview`;
}

/** Catalog item exactly as the engine sends it on the wire. */
type WireItem = Record<string, string | number>;

/** Test-only wire item (snake_case, as the engine sends it). */
function wireItem(id: string, title: string, difficulty = 'MEDIUM'): WireItem {
  return {
    id,
    title,
    difficulty,
    type: 'THEORETICAL',
    author_id: 'teacher-' + id,
    source_version: 2,
    sharing_id: 'sharing-' + id,
    shared_at: '2026-10-11T15:00:00Z',
  };
}

const recursion = wireItem('c1', 'Recursión básica');
const sorting = wireItem('c2', 'Ordenamiento', 'ADVANCED');

const wirePreview = {
  id: 'c1',
  title: 'Recursión básica',
  difficulty: 'MEDIUM',
  type: 'THEORETICAL',
  author_id: 'teacher-c1',
  source_version: 2,
  sharing_id: 'sharing-c1',
  shared_at: '2026-10-11T15:00:00Z',
  revision_current: true,
  total_points: 10,
  correction: 'IMMEDIATE',
  grade_scale: 10,
  quiz_mode: 'STANDARD',
  presentation_mode: 'CLASSIC',
  navigation: 'FREE',
  level_kind: 'WALKWAY',
  questions: [
    {
      order: 1,
      points: 10,
      type: 'MULTIPLE_CHOICE',
      statement: '¿Qué es la recursión?',
      payload: { options: ['Una llamada a sí misma'], correct_option: 0 },
    },
  ],
};

describe('ChallengeMarketplacePageComponent', () => {
  let fixture: ComponentFixture<ChallengeMarketplacePageComponent>;
  let component: ChallengeMarketplacePageComponent;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    localStorage.removeItem(MARKETPLACE_VIEW_KEY);
    await TestBed.configureTestingModule({
      imports: [ChallengeMarketplacePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeMarketplacePageComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
    mockOverlayLayout();
    document.body.appendChild(root);
    fixture.detectChanges();
  });

  afterEach(() => {
    try {
      http.verify({ ignoreCancelled: true });
    } finally {
      vi.restoreAllMocks();
      root.remove();
    }
    localStorage.removeItem(MARKETPLACE_VIEW_KEY);
    vi.useRealTimers();
  });

  function request(): TestRequest {
    TestBed.tick();
    return http.expectOne(req => req.url === endpoint);
  }

  async function respond(
    items: WireItem[] = [recursion, sorting],
    page = 0,
    total = items.length,
  ): Promise<void> {
    request().flush({
      content: items,
      page,
      size: MARKETPLACE_PAGE_SIZE,
      total_elements: total,
      total_pages: Math.ceil(total / MARKETPLACE_PAGE_SIZE),
    });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function respondToPreview(status = 200, body: object = wirePreview): Promise<void> {
    TestBed.tick();
    const request = http.expectOne(previewEndpoint('c1'));
    expect(request.request.method).toBe('GET');
    if (status === 200) {
      request.flush(body);
    } else {
      request.flush(body, { status, statusText: 'Preview error' });
    }
    await fixture.whenStable();
    fixture.detectChanges();
  }

  describe('loading the catalog', () => {
    it('requests the first page with the page size and no filters', () => {
      const params = request().request.params;

      expect(params.get('page')).toBe('0');
      expect(params.get('size')).toBe(String(MARKETPLACE_PAGE_SIZE));
      expect(params.has('title')).toBe(false);
      expect(params.has('difficulty')).toBe(false);
    });

    it('shows skeletons and no stale cards while the first page loads', async () => {
      expect(component.resource.isLoading()).toBe(true);
      expect(root.querySelectorAll('generic-skeleton').length).toBe(3);
      expect(root.querySelector('app-challenge-marketplace-card')).toBeNull();
      await respond();
    });

    it('focuses the page heading on entry', async () => {
      await respond();

      expect(document.activeElement).toBe(root.querySelector('#marketplace-heading'));
    });

    it('announces how many challenges the server has', async () => {
      await respond([recursion], 0, 30);

      expect(root.querySelector('[role="status"]')?.textContent).toContain(
        '30 desafíos compartidos',
      );
    });
  });

  describe('cards and list views', () => {
    it('shows one card per shared challenge by default', async () => {
      await respond();

      expect(component.viewMode()).toBe('cards');
      const cards = root.querySelectorAll('app-challenge-marketplace-card');
      expect(cards.length).toBe(2);
      expect(cards[0].textContent).toContain('Recursión básica');
      expect(cards[1].textContent).toContain('Avanzado');
    });

    it('shows the same challenges in a table in list view', async () => {
      await respond();
      component.setViewMode('list');
      fixture.detectChanges();

      expect(root.querySelector('app-challenge-marketplace-card')).toBeNull();
      const table = root.querySelector('generic-table')!;
      expect(table.textContent).toContain('Recursión básica');
      expect(table.textContent).toContain('teacher-c2');
    });

    it('offers the same preview action in the cards and table presentations', async () => {
      await respond();
      expect(
        root.querySelector('button[aria-label="Vista previa de Recursión básica"]'),
      ).not.toBeNull();

      component.setViewMode('list');
      fixture.detectChanges();
      expect(
        root.querySelector('button[aria-label="Vista previa de Recursión básica"]'),
      ).not.toBeNull();
      http.expectNone(request => request.url.includes('/preview'));
    });

    it('remembers the chosen view for the next visit', async () => {
      await respond();
      component.setViewMode('list');

      expect(localStorage.getItem(MARKETPLACE_VIEW_KEY)).toBe('list');
    });

    it('opens in list view when that was the last choice', async () => {
      localStorage.setItem(MARKETPLACE_VIEW_KEY, 'list');
      const second = TestBed.createComponent(ChallengeMarketplacePageComponent);

      expect(second.componentInstance.viewMode()).toBe('list');
      second.destroy();
      await respond();
    });

    it('ignores an unknown stored view and falls back to cards', async () => {
      localStorage.setItem(MARKETPLACE_VIEW_KEY, 'grid');
      const second = TestBed.createComponent(ChallengeMarketplacePageComponent);

      expect(second.componentInstance.viewMode()).toBe('cards');
      second.destroy();
      await respond();
    });

    it('keeps the page and the loaded data when switching views', async () => {
      await respond([recursion], 1, 30);
      component.setViewMode('list');
      fixture.detectChanges();

      http.expectNone(req => req.url === endpoint);
      expect(component.snapshot()?.page).toBe(1);
    });
  });

  describe('preview drawer', () => {
    it('loads the selected publication from the preview endpoint and shows the current content', async () => {
      await respond([recursion]);
      const trigger = root.querySelector<HTMLButtonElement>(
        'button[aria-label="Vista previa de Recursión básica"]',
      )!;
      trigger.click();
      fixture.detectChanges();

      expect(root.querySelector('generic-drawer [role="dialog"]')).not.toBeNull();
      await respondToPreview();

      const drawer = root.querySelector<HTMLElement>('generic-drawer [role="dialog"]')!;
      expect(drawer.textContent).toContain('Recursión básica');
      expect(drawer.textContent).toContain('¿Qué es la recursión?');
      expect(drawer.textContent).toContain('Una llamada a sí misma');
      expect(drawer.textContent).not.toContain('El contenido cambió desde la publicación');
      expect(drawer.textContent).not.toContain('correct_option');
      expect(drawer.textContent).not.toContain('criterion');
    });

    it('hides all current descriptor content when its revision is stale', async () => {
      await respond([recursion]);
      component.openPreview({
        id: 'c1',
        title: 'Recursión básica',
        difficulty: 'MEDIUM',
        type: 'THEORETICAL',
        authorId: 'teacher-c1',
        sourceVersion: 2,
        sharingId: 'sharing-c1',
        sharedAt: '2026-10-11T15:00:00Z',
      });
      fixture.detectChanges();
      await respondToPreview(200, { ...wirePreview, revision_current: false });

      const drawer = root.querySelector<HTMLElement>('generic-drawer [role="dialog"]')!;
      expect(drawer.textContent).toContain('El contenido cambió desde la publicación');
      expect(drawer.textContent).not.toContain('¿Qué es la recursión?');
      expect(drawer.querySelector('generic-disclosure')).toBeNull();
      expect(drawer.querySelector('ol.question-list')).toBeNull();
      expect(drawer.textContent).not.toContain('Puntaje total');
    });

    it('shows loading feedback before the preview response arrives', async () => {
      await respond([recursion]);
      component.openPreview({
        id: 'c1',
        title: 'Recursión básica',
        difficulty: 'MEDIUM',
        type: 'THEORETICAL',
        authorId: 'teacher-c1',
        sourceVersion: 2,
        sharingId: 'sharing-c1',
        sharedAt: '2026-10-11T15:00:00Z',
      });
      fixture.detectChanges();

      expect(root.querySelector('.preview-loading')?.getAttribute('aria-label')).toContain(
        'Cargando la vista previa',
      );
      await respondToPreview();
    });

    it.each([
      [404, 'Este desafío ya no está compartido.', false],
      [409, 'Teóricos ya no tiene el contenido de este desafío.', false],
      [401, 'Solo los profesores pueden ver el marketplace de desafíos.', false],
      [403, 'Solo los profesores pueden ver el marketplace de desafíos.', false],
      [503, 'Teóricos no está disponible.', true],
      [500, 'No se pudo cargar la vista previa.', true],
    ])('maps preview status %i to its recovery message', async (status, message, retry) => {
      await respond([recursion]);
      component.openPreview({
        id: 'c1',
        title: 'Recursión básica',
        difficulty: 'MEDIUM',
        type: 'THEORETICAL',
        authorId: 'teacher-c1',
        sourceVersion: 2,
        sharingId: 'sharing-c1',
        sharedAt: '2026-10-11T15:00:00Z',
      });
      fixture.detectChanges();
      await respondToPreview(status);

      expect(root.querySelector('generic-drawer')?.textContent).toContain(message);
      expect(root.querySelector('generic-drawer generic-button') !== null).toBe(retry);
    });

    it('retries a transient preview failure and renders the result', async () => {
      await respond([recursion]);
      component.openPreview({
        id: 'c1',
        title: 'Recursión básica',
        difficulty: 'MEDIUM',
        type: 'THEORETICAL',
        authorId: 'teacher-c1',
        sourceVersion: 2,
        sharingId: 'sharing-c1',
        sharedAt: '2026-10-11T15:00:00Z',
      });
      fixture.detectChanges();
      await respondToPreview(503);

      root.querySelector<HTMLButtonElement>('.preview-error button')?.click();
      TestBed.tick();
      const retry = http.expectOne(previewEndpoint('c1'));
      expect(retry.request.method).toBe('GET');
      retry.flush(wirePreview);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root.querySelector('app-challenge-marketplace-preview')).not.toBeNull();
    });

    it('keeps the drawer closed when an in-flight preview responds after closing', async () => {
      await respond([recursion]);
      component.openPreview({
        id: 'c1',
        title: 'Recursión básica',
        difficulty: 'MEDIUM',
        type: 'THEORETICAL',
        authorId: 'teacher-c1',
        sourceVersion: 2,
        sharingId: 'sharing-c1',
        sharedAt: '2026-10-11T15:00:00Z',
      });
      fixture.detectChanges();
      TestBed.tick();
      const pendingPreview = http.expectOne(previewEndpoint('c1'));

      component.closePreview();
      fixture.detectChanges();

      expect(component.previewId()).toBeUndefined();
      expect(root.querySelector('generic-drawer')).toBeNull();
      pendingPreview.flush(wirePreview);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(root.querySelector('generic-drawer')).toBeNull();
    });

    it('traps focus in the preview and returns it to its trigger on Escape', async () => {
      await respond([recursion]);
      const trigger = root.querySelector<HTMLButtonElement>(
        'button[aria-label="Vista previa de Recursión básica"]',
      )!;
      trigger.focus();
      trigger.click();
      fixture.detectChanges();
      TestBed.tick();
      http.expectOne(previewEndpoint('c1')).flush(wirePreview);
      fixture.detectChanges();
      TestBed.tick();

      const dialog = root.querySelector('generic-drawer [role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.contains(document.activeElement)).toBe(true);

      press('Escape');
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();

      expect(root.querySelector('generic-drawer')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });

  describe('filters', () => {
    it('sends the typed title after the debounce and restarts from the first page', async () => {
      await respond([recursion], 1, 30);
      vi.useFakeTimers();
      component.onQueryChange('  recursión ');
      vi.advanceTimersByTime(MARKETPLACE_SEARCH_DEBOUNCE_MS);

      const params = request().request.params;
      expect(params.get('title')).toBe('recursión');
      expect(params.get('page')).toBe('0');
    });

    it('does not send a request per keystroke', async () => {
      await respond();
      vi.useFakeTimers();
      component.onQueryChange('r');
      component.onQueryChange('re');
      component.onQueryChange('rec');
      vi.advanceTimersByTime(MARKETPLACE_SEARCH_DEBOUNCE_MS - 1);
      TestBed.tick();

      http.expectNone(req => req.url === endpoint);
      vi.advanceTimersByTime(1);
      expect(request().request.params.get('title')).toBe('rec');
    });

    it('applies the search right away on Enter', async () => {
      await respond();
      component.onQueryChange('orden');
      component.applySearch();

      expect(request().request.params.get('title')).toBe('orden');
    });

    it('filters by difficulty on the server and restarts from the first page', async () => {
      await respond([recursion], 2, 40);
      component.onDifficultyChange('ADVANCED');

      const params = request().request.params;
      expect(params.get('difficulty')).toBe('ADVANCED');
      expect(params.get('page')).toBe('0');
    });

    it('treats an unknown difficulty as all difficulties', async () => {
      await respond();
      component.onDifficultyChange('IMPOSSIBLE');
      TestBed.tick();

      expect(component.difficulty()).toBe('ALL');
      http.expectNone(req => req.url === endpoint);
    });

    it('offers every difficulty plus the all option', () => {
      expect(component.difficultyOptions().map(option => option.value)).toEqual([
        'ALL',
        'BASIC',
        'MEDIUM',
        'ADVANCED',
      ]);
      request().flush({ content: [] });
    });
  });

  describe('empty and error states', () => {
    it('explains that nothing was shared yet when the catalog is empty', async () => {
      await respond([], 0, 0);

      const empty = root.querySelector('generic-empty-state')!;
      expect(empty.textContent).toContain('Todavía no hay desafíos compartidos');
      expect(root.querySelector('generic-pagination')).toBeNull();
    });

    it('offers to clear the filters when they match nothing', async () => {
      await respond();
      component.onDifficultyChange('BASIC');
      await respond([], 0, 0);

      expect(root.querySelector('generic-empty-state')?.textContent).toContain(
        'Ningún desafío coincide con los filtros',
      );
      component.clearFilters();
      const params = request().request.params;
      expect(params.has('difficulty')).toBe(false);
      expect(component.query()).toBe('');
    });

    it('shows a forbidden message for a 403', async () => {
      request().flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root.querySelector('generic-callout')?.textContent).toContain(
        'Solo los profesores pueden ver el marketplace de desafíos.',
      );
    });

    it('shows a generic error with a retry for other failures', async () => {
      request().flush({}, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root.querySelector('generic-callout')?.textContent).toContain(
        'Ocurrió un error al consultar los desafíos compartidos',
      );
      const retry = Array.from(root.querySelectorAll('button')).find(button =>
        button.textContent?.includes('Reintentar'),
      )!;
      retry.click();
      await respond();
      expect(root.querySelectorAll('app-challenge-marketplace-card').length).toBe(2);
    });
  });

  describe('pagination', () => {
    it('asks the server for the next page', async () => {
      await respond([recursion], 0, 30);
      component.changePage(1);

      expect(request().request.params.get('page')).toBe('1');
    });

    it('ignores pages outside the range the server reported', async () => {
      await respond([recursion], 0, 30);
      component.changePage(3);
      component.changePage(-1);
      component.changePage(1.5);
      TestBed.tick();

      http.expectNone(req => req.url === endpoint);
      expect(component.page()).toBe(0);
    });

    it('keeps the current cards while the next page loads', async () => {
      await respond([recursion], 0, 30);
      component.changePage(1);
      fixture.detectChanges();

      expect(root.querySelectorAll('app-challenge-marketplace-card').length).toBe(1);
      expect(root.querySelector('generic-skeleton')).toBeNull();
      await respond([sorting], 1, 30);
      expect(root.querySelector('app-challenge-marketplace-card')?.textContent).toContain(
        'Ordenamiento',
      );
    });
  });

  it('formats the publication date in the active language and tolerates bad values', () => {
    expect(component.sharedAtText('2026-10-11T15:00:00Z')).toMatch(/\d{2}\/10\/2026/);
    expect(component.sharedAtText('not-a-date')).toBe('—');
    request().flush({ content: [] });
  });

  it('goes back to the challenge catalog from the breadcrumb', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.onBreadcrumbClick({ id: 'catalog', label: 'Catálogo de desafíos' });

    expect(navigate).toHaveBeenCalledWith(['/challenges']);
    request().flush({ content: [] });
  });
});
