import {
  HttpErrorResponse,
  HttpInterceptorFn,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { catchError, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericTable } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../../core/models/problem-details.model';
import { CHALLENGES_ROUTES } from '../../challenges.routes';
import { Challenge } from '../../types/challenge-response';
import {
  ChallengeLibraryPageComponent,
  LIBRARY_VIEW_KEY,
} from './challenge-library-page.component';
import {
  mockOverlayLayout,
  press,
  settle,
} from '../../../../core/a11y/testing/overlay-focus-test-helpers';

/** Test-only server fixture; application source never falls back to these values. */
const challenge: Challenge = {
  id: 'sample-1',
  authorId: 'teacher-id',
  type: 'PRACTICAL',
  status: 'PUBLISHED',
  incomplete: false,
  currentVersion: 2,
  title: 'Recursion',
  description: 'Use recursion safely.',
  difficulty: 'BASIC',
  mandatory: false,
  retries: 0,
  approvalThreshold: 70,
  createdAt: '2026-10-01',
};

/** Stands in for the auth interceptor: a problem+json body reaches the page as an `ApiError`. */
const problemInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((error: unknown) => {
      const body: unknown = error instanceof HttpErrorResponse ? error.error : undefined;
      if (body && typeof body === 'object' && 'type' in body) {
        const problem = body as ProblemDetails;
        return throwError(() => new ApiError(problem, problemTypeSlug(problem)));
      }
      return throwError(() => error);
    }),
  );

describe('ChallengeLibraryPageComponent', () => {
  let fixture: ComponentFixture<ChallengeLibraryPageComponent>;
  let component: ChallengeLibraryPageComponent;
  let http: HttpTestingController;
  let root: HTMLElement;
  const endpoint = '/api/engine-challenge/challenges';

  beforeEach(async () => {
    localStorage.removeItem(LIBRARY_VIEW_KEY);
    await TestBed.configureTestingModule({
      imports: [ChallengeLibraryPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([problemInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeLibraryPageComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // Existing ChallengesService owns a catalog resource as well; it is not library data.
    http
      .match(request => request.url === endpoint && !request.params.has('status'))
      .forEach(request =>
        request.flush({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }),
      );
  });

  afterEach(() => {
    localStorage.removeItem(LIBRARY_VIEW_KEY);
    http.verify({ ignoreCancelled: true });
  });

  function request(page = 0): TestRequest {
    return http.expectOne(
      req =>
        req.url === endpoint &&
        req.params.get('status') === 'PUBLISHED' &&
        req.params.get('page') === String(page),
    );
  }

  async function respond(content = [challenge], page = 0, total = content.length): Promise<void> {
    request(page).flush({
      content,
      page,
      size: 8,
      totalElements: total,
      totalPages: Math.ceil(total / 8),
    });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads published challenges with real server pagination and size eight', async () => {
    const req = request();
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('size')).toBe('8');
    req.flush({ content: [challenge], page: 0, size: 8, total_elements: 17, total_pages: 3 });
    await fixture.whenStable();
    expect(component.snapshot()?.totalElements).toBe(17);
    expect(component.snapshot()?.totalPages).toBe(3);
  });

  it('focuses the page heading on entry', async () => {
    await respond();

    expect(document.activeElement).toBe(root.querySelector('#library-heading'));
  });

  it('keeps the metadata helper on its own row between toolbar and results', async () => {
    await respond();

    expect(root.querySelector('.data > .note')?.textContent).toContain('Los nombres de autores');
    expect(root.querySelector('.toolbar .note')).toBeNull();
    expect(root.querySelector('.refresh-status')).toBeNull();
  });

  it('shows a loading state without stale rows', async () => {
    expect(component.resource.isLoading()).toBe(true);
    expect(root.querySelector('generic-skeleton')).not.toBeNull();
    expect(root.querySelector('generic-table')).toBeNull();
    expect(root.querySelector('.cards')).toBeNull();
    await respond();
  });

  it('names each table row with the kit identity cell', async () => {
    await respond([challenge], 0, 1);
    component.setViewMode('list');
    fixture.detectChanges();

    const cell = root.querySelector('generic-table generic-cell-name');
    expect(cell?.textContent).toContain('Recursion');
    expect(cell?.textContent).toContain(component.difficultyLabel(challenge));
  });

  it('keeps the table, pager and keyboard focus while requesting the next server page', async () => {
    await respond([challenge], 0, 17);
    component.setViewMode('list');
    fixture.detectChanges();
    component.query.set('rec');
    fixture.detectChanges();
    const nextPage = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Página siguiente"]',
    )!;
    nextPage.focus();
    nextPage.click();
    fixture.detectChanges();
    expect(component.query()).toBe('rec');
    expect(component.snapshot()?.content[0].id).toBe(challenge.id);
    expect(root.querySelector('generic-table')).not.toBeNull();
    expect(root.querySelector('generic-pagination')).not.toBeNull();
    expect(root.querySelector('.refresh-status generic-spinner')).not.toBeNull();
    expect(document.activeElement).toBe(nextPage);
    expect(root.contains(nextPage)).toBe(true);
    await respond([{ ...challenge, id: 'second', title: 'Second page' }], 1, 17);
    expect(component.rows()[0].title).toBe('Second page');
    expect(document.activeElement).toBe(nextPage);
  });

  it('rejects invalid page indexes without making requests', async () => {
    await respond();
    for (const page of [-1, 0.5, 1, Number.NaN]) component.changePage(page);
    fixture.detectChanges();
    expect(component.page()).toBe(0);
    http.expectNone(req => req.url === endpoint);
  });

  /** Lets the typing pause elapse, then runs the effects that send the request. */
  async function letTypingPause(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, 350));
    fixture.detectChanges();
  }

  it('sends the typed title to Motor once typing pauses, trimmed, and starts at the first page', async () => {
    await respond([challenge], 0, 17);
    component.changePage(1);
    fixture.detectChanges();
    await respond([{ ...challenge, id: 'second', title: 'Second page' }], 1, 17);
    expect(component.page()).toBe(1);

    component.query.set(' RECUR ');
    fixture.detectChanges();
    http.expectNone(req => req.url === endpoint && req.params.has('search'));

    await letTypingPause();
    expect(component.page()).toBe(0);
    http
      .expectOne(
        req =>
          req.url === endpoint &&
          req.params.get('status') === 'PUBLISHED' &&
          req.params.get('search') === 'RECUR',
      )
      .flush({
        content: [challenge],
        page: 0,
        size: 8,
        totalElements: 1,
        totalPages: 1,
      });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.snapshot()?.totalElements).toBe(1);
    expect(component.rows()).toHaveLength(1);
    expect(root.textContent).not.toContain('solo se aplica a esta página');
  });

  it('keeps the search while paging through the matches', async () => {
    component.query.set('arboles');
    fixture.detectChanges();
    await letTypingPause();
    http
      .expectOne(
        req =>
          req.url === endpoint &&
          req.params.get('status') === 'PUBLISHED' &&
          req.params.get('search') === 'arboles',
      )
      .flush({
        content: [challenge],
        page: 0,
        size: 8,
        totalElements: 17,
        totalPages: 3,
      });
    await fixture.whenStable();
    fixture.detectChanges();

    component.changePage(1);
    fixture.detectChanges();

    expect(component.query()).toBe('arboles');
    http
      .expectOne(
        req =>
          req.url === endpoint &&
          req.params.get('search') === 'arboles' &&
          req.params.get('page') === '1',
      )
      .flush({ content: [], page: 1, size: 8, totalElements: 17, totalPages: 3 });
  });

  it('shows the no-match state, with a way back, when Motor finds nothing', async () => {
    await respond([challenge], 0, 17);
    component.query.set('missing');
    fixture.detectChanges();
    await letTypingPause();
    http
      .expectOne(
        req =>
          req.url === endpoint &&
          req.params.get('status') === 'PUBLISHED' &&
          req.params.get('search') === 'missing',
      )
      .flush({
        content: [],
        page: 0,
        size: 8,
        totalElements: 0,
        totalPages: 0,
      });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('No hay coincidencias');
    expect(root.textContent).not.toContain('No hay desafíos publicados');
    expect(root.textContent).toContain('Limpiar búsqueda');
  });

  it('asks Motor again, without the search, when the field is cleared', async () => {
    await respond([challenge], 0, 17);
    component.query.set('missing');
    fixture.detectChanges();
    await letTypingPause();
    http
      .expectOne(
        req =>
          req.url === endpoint &&
          req.params.get('status') === 'PUBLISHED' &&
          req.params.get('search') === 'missing',
      )
      .flush({
        content: [],
        page: 0,
        size: 8,
        totalElements: 0,
        totalPages: 0,
      });
    await fixture.whenStable();
    fixture.detectChanges();

    component.query.set('');
    fixture.detectChanges();

    const unfiltered = http.expectOne(
      req =>
        req.url === endpoint &&
        req.params.get('status') === 'PUBLISHED' &&
        !req.params.has('search'),
    );
    unfiltered.flush({ content: [challenge], page: 0, size: 8, totalElements: 1, totalPages: 1 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.rows()).toHaveLength(1);
  });

  it('never filters the loaded page locally: what Motor returned is what is shown', async () => {
    await respond([challenge], 0, 17);

    component.query.set('zzz-not-in-any-title');
    fixture.detectChanges();

    expect(component.rows()).toEqual([challenge]);
    expect(component.snapshot()?.totalElements).toBe(17);
  });

  it('shows the empty state for an empty server response', async () => {
    await respond([]);
    expect(root.textContent).toContain('No hay desafíos publicados');
    expect(root.querySelector('generic-pagination')).toBeNull();
  });

  it('offers first-page recovery when a previously populated page becomes empty', async () => {
    await respond([challenge], 0, 17);
    component.changePage(2);
    fixture.detectChanges();
    await respond([], 2, 8);
    expect(root.textContent).toContain('Volver a la primera página');
  });

  it('shows API errors and retries without fixture fallback', async () => {
    request().flush({}, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.rows()).toEqual([]);
    expect(root.textContent).toContain('No pudimos cargar la biblioteca');
    component.resource.reload();
    fixture.detectChanges();
    await respond();
    expect(component.rows()).toHaveLength(1);
  });

  it('shows a failed load as an announced error state with the retry inside it', async () => {
    request().flush({}, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();
    fixture.detectChanges();

    const state = root.querySelector('app-error-state');
    expect(state?.querySelector('[role="alert"]')).not.toBeNull();
    expect(state?.textContent).toContain('No pudimos cargar la biblioteca');
    const retry = Array.from(state?.querySelectorAll('button') ?? []).find(button =>
      button.textContent?.includes('Reintentar'),
    );
    expect(retry).toBeDefined();
    expect(root.querySelector('generic-callout')).toBeNull();

    retry!.click();
    fixture.detectChanges();
    await respond();
    expect(component.rows()).toHaveLength(1);
  });

  it('explains forbidden responses', async () => {
    request().flush({}, { status: 403, statusText: 'Forbidden' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('No tienes permisos');
  });

  it('explains a forbidden response that Motor sends as a problem', async () => {
    request().flush(
      {
        type: 'https://tpi.utn.frc/errors/access-denied',
        title: 'Forbidden',
        status: 403,
        detail: 'You do not have permission for this operation.',
        instance: endpoint,
        request_id: 'request-1',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.resource.error()).toBeInstanceOf(ApiError);
    expect(root.textContent).toContain('No tienes permisos');
  });

  it('does not invent names, topics or clone counts', async () => {
    await respond();
    component.setViewMode('list');
    fixture.detectChanges();
    const text = root.textContent ?? '';
    expect(text).not.toContain('No disponible');
    expect(root.querySelectorAll('thead th')).toHaveLength(2);
    expect(text).toContain('Los nombres de autores, temas y cantidades de clonaciones');
    expect(text).not.toContain('teacher-id');
  });

  it('does not announce a cloning that does not exist, neither in the list nor in the preview', async () => {
    await respond();
    component.setViewMode('list');
    fixture.detectChanges();
    expect(root.querySelector('generic-table button[disabled]')).toBeNull();
    expect(root.textContent).not.toContain('Clonación próximamente');
    component.openPreview(challenge);
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    expect(root.querySelector('[role="dialog"]')?.textContent).not.toContain(
      'Clonación próximamente',
    );
    http.expectNone(() => true);
  });

  it('previews the list snapshot without fetching an incompatible detail endpoint', async () => {
    await respond();
    component.openPreview(component.rows()[0]);
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain(challenge.title);
    expect(dialog.textContent).toContain(challenge.description);
    expect(dialog.textContent).toContain('No incluye el material completo');
    http.expectNone(() => true);
  });

  it('renders descriptions as text instead of executing HTML', async () => {
    await respond([{ ...challenge, description: '<img src=x onerror=alert(1)>' }]);
    component.openPreview(component.rows()[0]);
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('closes the preview with Escape', async () => {
    await respond();
    component.openPreview(challenge);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.selected()).toBeNull();
  });

  it('retains Theoretical and Practical labels', async () => {
    await respond([challenge, { ...challenge, id: 'theory', type: 'THEORETICAL' }]);
    expect(root.textContent).toContain('Práctico');
    expect(root.textContent).toContain('Teórico');
    expect(root.textContent).not.toContain('Cuestionario');
  });

  it('renders every server row with no internal table pagination', async () => {
    const content = Array.from({ length: 9 }, (_, index) => ({
      ...challenge,
      id: String(index),
      title: 'Challenge ' + index,
    }));
    await respond(content, 0, 17);
    component.setViewMode('list');
    fixture.detectChanges();
    const table = fixture.debugElement.query(By.directive(GenericTable))
      .componentInstance as GenericTable;
    expect(table.pageCount()).toBe(1);
    expect(table.pageRows()).toHaveLength(9);
    expect(root.querySelectorAll('tbody tr')).toHaveLength(9);
    expect(root.querySelectorAll('generic-pagination')).toHaveLength(1);
    expect(root.querySelector('generic-table generic-pagination')).toBeNull();
    component.changePage(1);
    fixture.detectChanges();
    await respond([{ ...challenge, id: 'next-page' }], 1, 17);
    expect(root.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(root.querySelectorAll('generic-pagination')).toHaveLength(1);
  });

  it('provides one search field name without a duplicate text label', async () => {
    await respond();
    expect(root.querySelectorAll('input[type="search"]')).toHaveLength(1);
    expect(root.querySelector('input[type="search"]')?.getAttribute('aria-label')).toBe(
      'Buscar por título',
    );
    expect(root.querySelector('#library-search-label')).toBeNull();
  });

  describe('cards/list views (list-views skill)', () => {
    it('defaults to cards and renders one card per row with the same data and actions', async () => {
      await respond(
        [
          challenge,
          {
            ...challenge,
            id: 'second',
            title: 'Second',
            type: 'THEORETICAL',
            difficulty: 'ADVANCED',
          },
        ],
        0,
        17,
      );
      expect(component.viewMode()).toBe('cards');
      expect(root.querySelectorAll('.cards > li')).toHaveLength(2);
      expect(root.querySelectorAll('.cards generic-card')).toHaveLength(2);
      expect(root.querySelectorAll('.cards generic-title')).toHaveLength(2);
      const text = root.textContent ?? '';
      expect(text).toContain('Recursion');
      expect(text).toContain('Second');
      expect(text).toContain('Práctico');
      expect(text).toContain('Teórico');
      expect(root.querySelector('generic-table')).toBeNull();
      expect(
        root.querySelector('.cards button[aria-label="Vista previa de Recursion"]'),
      ).not.toBeNull();
    });

    it('renders the same rows and actions in the list view', async () => {
      await respond([challenge], 0, 17);
      component.setViewMode('list');
      fixture.detectChanges();
      expect(root.querySelector('generic-table')).not.toBeNull();
      expect(root.querySelector('.cards')).toBeNull();
      expect(root.querySelectorAll('tbody tr')).toHaveLength(1);
      expect(root.textContent).toContain('Recursion');
      expect(
        root.querySelector('generic-table button[aria-label="Vista previa de Recursion"]'),
      ).not.toBeNull();
    });

    it('remembers the choice in browser storage', async () => {
      await respond();
      component.setViewMode('list');
      expect(localStorage.getItem(LIBRARY_VIEW_KEY)).toBe('list');
      component.setViewMode('cards');
      expect(localStorage.getItem(LIBRARY_VIEW_KEY)).toBe('cards');
      component.setViewMode('banana' as never);
      expect(component.viewMode()).toBe('cards');
      expect(localStorage.getItem(LIBRARY_VIEW_KEY)).toBe('cards');
    });

    it('restores the stored choice on revisit', async () => {
      await respond();
      localStorage.setItem(LIBRARY_VIEW_KEY, 'list');
      fixture.destroy();
      fixture = TestBed.createComponent(ChallengeLibraryPageComponent);
      component = fixture.componentInstance;
      root = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
      http
        .match(request => request.url === endpoint && !request.params.has('status'))
        .forEach(request =>
          request.flush({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }),
        );
      expect(component.viewMode()).toBe('list');
      await respond([challenge], 0, 1);
      expect(root.querySelector('generic-table')).not.toBeNull();
    });

    it('keeps working when browser storage is unavailable', async () => {
      await respond();
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('denied');
      });
      expect(() => component.setViewMode('list')).not.toThrow();
      expect(component.viewMode()).toBe('list');
      fixture.detectChanges();
      expect(root.querySelector('generic-table')).not.toBeNull();
      vi.restoreAllMocks();
    });

    it('keeps filters, page and data when toggled, without new requests', async () => {
      await respond([challenge], 0, 17);
      component.query.set('rec');
      component.setViewMode('list');
      fixture.detectChanges();
      expect(component.query()).toBe('rec');
      expect(component.snapshot()?.totalElements).toBe(17);
      expect(component.rows()).toHaveLength(1);
      expect(root.querySelector('generic-table')).not.toBeNull();
      expect(root.querySelector('generic-pagination')).not.toBeNull();
      component.setViewMode('cards');
      fixture.detectChanges();
      expect(component.query()).toBe('rec');
      expect(root.querySelectorAll('.cards > li')).toHaveLength(1);
      expect(root.querySelector('generic-pagination')).not.toBeNull();
      http.expectNone(req => req.url === endpoint);
    });

    it('does not move focus when toggled', async () => {
      await respond();
      const search = root.querySelector<HTMLInputElement>('input[type="search"]')!;
      search.focus();
      component.setViewMode('list');
      fixture.detectChanges();
      expect(document.activeElement).toBe(search);
    });

    it('shows card-shaped placeholders in cards and row-shaped ones in list', async () => {
      expect(root.querySelector('.loading-cards')).not.toBeNull();
      expect(root.querySelector('generic-skeleton')).not.toBeNull();
      component.setViewMode('list');
      fixture.detectChanges();
      expect(root.querySelector('.loading-cards')).toBeNull();
      expect(root.querySelector('generic-skeleton')).not.toBeNull();
      await respond();
    });

    it('previews a card without extra requests and closes it', async () => {
      await respond();
      const trigger = root.querySelector<HTMLButtonElement>(
        '.cards button[aria-label="Vista previa de Recursion"]',
      )!;
      trigger.click();
      fixture.detectChanges();
      const dialog = root.querySelector<HTMLElement>('[role="dialog"]')!;
      expect(dialog.textContent).toContain(challenge.title);
      expect(dialog.textContent).toContain(challenge.description);
      http.expectNone(() => true);
      component.closePreview();
      fixture.detectChanges();
      expect(root.querySelector('[role="dialog"]')).toBeNull();
    });

    it('paginates the server from the cards view while keeping the rows', async () => {
      await respond([challenge], 0, 17);
      expect(root.querySelectorAll('.cards > li')).toHaveLength(1);
      expect(root.querySelector('generic-pagination')).not.toBeNull();
      component.changePage(1);
      fixture.detectChanges();
      expect(component.page()).toBe(1);
      expect(root.querySelectorAll('.cards > li')).toHaveLength(1);
      await respond([{ ...challenge, id: 'second', title: 'Second page' }], 1, 17);
      expect(root.querySelectorAll('.cards > li')).toHaveLength(1);
      expect(root.textContent).toContain('Second page');
      expect(root.querySelector('generic-pagination')).not.toBeNull();
    });

    it('shows the no-match state when Motor finds nothing for the search', async () => {
      await respond([challenge], 0, 17);
      component.query.set('missing');
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve, 350));
      fixture.detectChanges();
      http
        .expectOne(req => req.url === endpoint && req.params.get('search') === 'missing')
        .flush({ content: [], page: 0, size: 8, totalElements: 0, totalPages: 0 });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root.textContent).toContain('No hay coincidencias');
      expect(root.querySelector('.cards')).toBeNull();
      expect(root.querySelector('generic-pagination')).toBeNull();
    });

    it('shows the empty state with no pager in the cards view', async () => {
      await respond([]);
      expect(component.viewMode()).toBe('cards');
      expect(root.textContent).toContain('No hay desafíos publicados');
      expect(root.querySelector('.cards')).toBeNull();
      expect(root.querySelector('generic-pagination')).toBeNull();
    });
  });

  it('is not reachable: its address redirects to the courses before the challenge-id matcher', async () => {
    await respond();
    // The screen is kept but unrouted; the redirect must sit before `:challengeId`.
    const siblings = CHALLENGES_ROUTES.find(item => item.children)?.children ?? [];
    const index = siblings.findIndex(route => route.path === 'library');
    const route = siblings[index];
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(siblings.findIndex(item => item.path === ':challengeId'));
    expect(route.redirectTo).toBe('/courses');
    expect(route.loadComponent).toBeUndefined();
  });

  // Keyboard-only pass over the real preview drawer, per the accessibility
  // skill's DoD: open, focus inside, Tab/Shift+Tab cycles, Esc closes and
  // returns focus to the trigger. This page swapped a hand-rolled
  // `cdkTrapFocus` wrapper for `OverlayFocusDirective`; nothing here
  // previously verified that the swap kept focus management working.
  describe('keyboard navigation (real overlay)', () => {
    beforeEach(() => {
      mockOverlayLayout();
      document.body.appendChild(root);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      root.remove();
    });

    it('opens the preview with Enter, traps Tab, and Esc returns focus to the trigger', async () => {
      await respond();

      const trigger = root.querySelector<HTMLButtonElement>(
        `button[aria-label="Vista previa de ${challenge.title}"]`,
      )!;
      trigger.focus();
      trigger.click(); // Enter/Space on a focused native <button> activates it the same way.
      await settle(fixture);

      const panel = root.querySelector('generic-drawer [role="dialog"]');
      expect(panel).not.toBeNull();
      expect(panel?.contains(document.activeElement)).toBe(true);

      const anchors = Array.from(document.querySelectorAll<HTMLElement>('.cdk-focus-trap-anchor'));
      expect(anchors.length).toBeGreaterThan(0);
      anchors[anchors.length - 1].dispatchEvent(new FocusEvent('focus'));
      expect(panel?.contains(document.activeElement)).toBe(true);

      press('Escape');
      await settle(fixture);

      expect(root.querySelector('generic-drawer [role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });
});
