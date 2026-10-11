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
import {
  ChallengeMarketplacePageComponent,
  MARKETPLACE_COPY_POLL_MS,
  MARKETPLACE_PAGE_SIZE,
  MARKETPLACE_SEARCH_DEBOUNCE_MS,
  MARKETPLACE_VIEW_KEY,
} from './challenge-marketplace-page.component';

const endpoint = '/api/engine-challenge/challenges/marketplace';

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
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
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

  describe('copying a challenge', () => {
    const copyEndpointOf = (id: string): string =>
      '/api/engine-challenge/challenges/marketplace/' + id + '/copy';

    /** Copy response exactly as the engine sends it (snake_case). */
    function wireOperation(
      id: string,
      status: string,
      extra: Record<string, unknown> = {},
    ): Record<string, unknown> {
      return {
        operation_id: 'op-1',
        challenge_id: 'draft-1',
        status,
        source_challenge_id: id,
        source_version: 2,
        error_code: null,
        ...extra,
      };
    }

    function copyButton(): HTMLElement {
      return root.querySelector('app-challenge-marketplace-card generic-button')!;
    }

    it('completes a fresh copy and offers the new draft', async () => {
      await respond();
      copyButton().click();

      const request = http.expectOne(req => req.url === copyEndpointOf('c1'));
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.get('Idempotency-Key')).toBeTruthy();
      expect(request.request.body).toEqual({ sharing_id: 'sharing-c1' });
      request.flush(wireOperation('c1', 'COMPLETED', { challenge_id: 'draft-9' }), {
        status: 201,
        statusText: 'Created',
      });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.copyState()?.phase).toBe('completed');
      expect(component.copyState()?.copyChallengeId).toBe('draft-9');
      const status = root.querySelector('.copy-status')!;
      expect(status.textContent).toContain('Copia creada');
      expect(status.textContent).toContain('Abrir el borrador');
    });

    it('polls a pending operation until the engine completes it', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();

      http.expectOne(req => req.url === copyEndpointOf('c1')).flush(wireOperation('c1', 'PENDING'));

      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      expect(component.copyState()?.phase).toBe('pending');
      http
        .expectOne(req => req.url.includes('/copy-operations/op-1'))
        .flush(wireOperation('c1', 'PENDING'));

      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      http
        .expectOne(req => req.url.includes('/copy-operations/op-1'))
        .flush(wireOperation('c1', 'COMPLETED', { challenge_id: 'draft-2' }));
      fixture.detectChanges();

      expect(component.copyState()?.phase).toBe('completed');
      expect(component.copyState()?.copyChallengeId).toBe('draft-2');
    });

    it('keeps polling the same operation after a transient poll error', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();

      http.expectOne(req => req.url === copyEndpointOf('c1')).flush(wireOperation('c1', 'PENDING'));

      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      http
        .expectOne(req => req.url.includes('/copy-operations/op-1'))
        .flush(null, { status: 500, statusText: 'Server Error' });
      expect(component.copyState()?.phase).toBe('pending');

      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      http
        .expectOne(req => req.url.includes('/copy-operations/op-1'))
        .flush(wireOperation('c1', 'COMPLETED', { challenge_id: 'draft-3' }));
      fixture.detectChanges();

      expect(component.copyState()?.phase).toBe('completed');
      expect(component.copyState()?.copyChallengeId).toBe('draft-3');
    });

    it('replays the same key when the POST response is lost', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();

      const first = http.expectOne(req => req.url === copyEndpointOf('c1'));
      const firstKey = first.request.headers.get('Idempotency-Key');
      first.flush(null, { status: 0, statusText: '' });
      expect(component.copyState()?.phase).toBe('requesting');

      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      const second = http.expectOne(req => req.url === copyEndpointOf('c1'));
      expect(second.request.headers.get('Idempotency-Key')).toBe(firstKey);
      second.flush(wireOperation('c1', 'PENDING'));
      fixture.detectChanges();

      expect(component.copyState()?.phase).toBe('pending');
    });

    it('shows the sanitized conflict when the engine rejects the key', async () => {
      await respond();
      copyButton().click();

      http
        .expectOne(req => req.url === copyEndpointOf('c1'))
        .flush(
          {
            type: 'about:blank',
            title: 'Conflict',
            status: 409,
            code: 'MARKETPLACE_COPY_KEY_CONFLICT',
          },
          { status: 409, statusText: 'Conflict' },
        );
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.copyState()?.phase).toBe('failed');
      expect(component.copyErrorKey()).toBe('challengeMarketplace.copy.conflict');
      const status = root.querySelector('.copy-status')!;
      expect(status.textContent).toContain('No se pudo copiar');
      expect(status.textContent).toContain('No se pudo completar la copia con estos datos');
    });

    it('ignores a second click while the attempt is still in flight', async () => {
      await respond();
      copyButton().click();
      copyButton().click();

      http.expectOne(req => req.url === copyEndpointOf('c1')).flush(wireOperation('c1', 'PENDING'));
      http.expectNone(req => req.url === copyEndpointOf('c1'));
      expect(component.copyState()?.phase).toBe('pending');
    });

    it('opens the draft created by the completed copy', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      await respond();
      copyButton().click();
      http
        .expectOne(req => req.url === copyEndpointOf('c1'))
        .flush(wireOperation('c1', 'COMPLETED', { challenge_id: 'draft-7' }), {
          status: 201,
          statusText: 'Created',
        });
      await fixture.whenStable();
      fixture.detectChanges();

      const open = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.copy-status generic-button'),
      ).find(button => button.textContent?.includes('Abrir el borrador'))!;
      open.click();

      expect(navigate).toHaveBeenCalledWith(['/challenges', 'draft-7']);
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
