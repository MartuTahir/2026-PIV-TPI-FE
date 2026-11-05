import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { mockOverlayLayout, press } from '../../../../core/a11y/testing/overlay-focus-test-helpers';
import { ApiError } from '../../../../core/models/problem-details.model';
import { memoryStorage } from '../../../../testing/memory-storage.testing';
import { ChallengeMarketplaceCopyService } from '../../data-access/challenge-marketplace-copy.service';
import {
  ChallengeMarketplacePageComponent,
  MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES,
  MARKETPLACE_COPY_POLL_MS,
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

/** users-service profile path; every author lookup is one GET of it (G09-HU41). */
const PROFILE_URL = '/api/users/profile/';

/** Names users-service knows for the test authors, keyed by author id. */
const AUTHOR_NAMES: Record<string, [string, string]> = {
  'teacher-c1': ['Ana', 'Paz'],
  'teacher-c2': ['Luis', 'Soria'],
  'teacher-c3': ['María José', 'Gómez'],
};

/** A profile as users-service sends it on the wire (snake_case). */
function wireProfile(id: string): object {
  const [firstNames, lastNames] = AUTHOR_NAMES[id] ?? ['Sin', 'Nombre'];
  return { id, first_names: firstNames, last_names: lastNames, email: null, legajo: null };
}

/** Author id behind a profile lookup URL. */
function profileId(url: string): string {
  return decodeURIComponent(url.slice(PROFILE_URL.length));
}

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
    vi.stubGlobal('localStorage', memoryStorage());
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
      // Author lookups are a side effect of every loaded page: answer what is left.
      drainAuthorLookups();
      http.verify({ ignoreCancelled: true });
    } finally {
      vi.restoreAllMocks();
      root.remove();
    }
    vi.unstubAllGlobals();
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

  /** Author lookups waiting for an answer right now. */
  function openAuthorLookups(): TestRequest[] {
    return http.match(req => req.url.startsWith(PROFILE_URL));
  }

  /** Answers every open author lookup, including the queued ones they release. */
  function drainAuthorLookups(): void {
    for (let open = openAuthorLookups(); open.length > 0; open = openAuthorLookups()) {
      for (const lookup of open) {
        lookup.flush(wireProfile(profileId(lookup.request.url)));
      }
    }
  }

  /** Answers the given author lookups with the profiles users-service knows. */
  function answer(lookups: TestRequest[]): void {
    for (const lookup of lookups) {
      lookup.flush(wireProfile(profileId(lookup.request.url)));
    }
  }

  /** Answers the open author lookups and renders the names. */
  async function answerAuthors(): Promise<void> {
    TestBed.tick();
    drainAuthorLookups();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Text of every author value currently on screen, in document order. */
  function shownAuthors(): string[] {
    return Array.from(root.querySelectorAll('.author')).map(
      author => author.textContent?.trim() ?? '',
    );
  }

  it('no longer shows the note about authors shown by identifier', async () => {
    await respond();

    expect(root.querySelector('.note')).toBeNull();
    expect(root.textContent).not.toContain('El autor se muestra por su identificador');
    expect(root.querySelector('.refresh-status')).toBeNull();
    expect(root.querySelector<HTMLElement>('.copy-status')?.hidden).toBe(true);
  });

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

    it('places the contextual help button beside the marketplace title and never inside the heading', async () => {
      await respond();

      const trigger = root.querySelector<HTMLButtonElement>(
        'header .title-row app-help-hint button',
      );
      expect(trigger).not.toBeNull();
      expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Catálogo compartido');
      expect(trigger?.closest('h1, h2, h3, h4, generic-title')).toBeNull();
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
      expect(cards[1].textContent).toContain('Difícil');
    });

    it('shows the same challenges in a table in list view', async () => {
      await respond();
      component.setViewMode('list');
      fixture.detectChanges();

      expect(root.querySelector('app-challenge-marketplace-card')).toBeNull();
      await answerAuthors();

      const table = root.querySelector('generic-table')!;
      expect(table.textContent).toContain('Recursión básica');
      expect(table.textContent).toContain('Luis Soria');
      expect(table.textContent).not.toContain('teacher-c2');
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

  describe('author names (G09-HU41)', () => {
    /** A second challenge of the same author as `recursion`. */
    const sameAuthor: WireItem = { ...wireItem('c3', 'Pilas y colas'), author_id: 'teacher-c1' };

    it('asks users-service for the profile of each author of the page', async () => {
      await respond();
      TestBed.tick();

      const lookups = openAuthorLookups();
      const ids = lookups.map(lookup => profileId(lookup.request.url));
      expect(ids.sort()).toEqual(['teacher-c1', 'teacher-c2']);
      answer(lookups);
    });

    it('asks only once for an author with several shared challenges', async () => {
      await respond([recursion, sameAuthor, sorting]);
      TestBed.tick();

      const lookups = openAuthorLookups();
      const ids = lookups.map(lookup => profileId(lookup.request.url));
      expect(ids.filter(id => id === 'teacher-c1').length).toBe(1);
      expect(ids.length).toBe(2);
      answer(lookups);
    });

    it('reads each profile with a GET and never downloads the users directory', async () => {
      await respond([recursion]);
      TestBed.tick();

      const [lookup] = openAuthorLookups();
      expect(lookup.request.method).toBe('GET');
      http.expectNone(req => req.url === '/api/users');
      answer([lookup]);
    });

    it('shows the loading text on the cards until the names arrive', async () => {
      await respond();

      expect(shownAuthors()).toEqual(['Cargando autor…', 'Cargando autor…']);
    });

    it('shows each author by name on the cards once users-service answers', async () => {
      await respond();
      await answerAuthors();

      expect(shownAuthors()).toEqual(['Ana Paz', 'Luis Soria']);
    });

    it('never shows the raw author id on the cards', async () => {
      await respond();
      await answerAuthors();

      const cards = root.querySelector('.cards')!;
      expect(cards.textContent).not.toContain('teacher-c1');
      expect(cards.textContent).not.toContain('teacher-c2');
    });

    it('keeps compound names whole', async () => {
      await respond([{ ...wireItem('c4', 'Grafos'), author_id: 'teacher-c3' }]);
      await answerAuthors();

      expect(shownAuthors()).toEqual(['María José Gómez']);
    });

    it('shows the same name on every card of the same author', async () => {
      await respond([recursion, sameAuthor]);
      await answerAuthors();

      expect(shownAuthors()).toEqual(['Ana Paz', 'Ana Paz']);
    });

    it('shows the unidentified text when users-service has no such account', async () => {
      await respond([recursion]);
      TestBed.tick();
      openAuthorLookups()[0].flush({}, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(shownAuthors()).toEqual(['Profesor no identificado']);
    });

    it('shows the unavailable text when the lookup fails, without an error callout', async () => {
      await respond([recursion]);
      TestBed.tick();
      openAuthorLookups()[0].flush({}, { status: 503, statusText: 'Unavailable' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(shownAuthors()).toEqual(['Autor no disponible por ahora']);
      expect(root.querySelector('generic-callout[tone="danger"]')).toBeNull();
      expect(root.querySelectorAll('app-challenge-marketplace-card').length).toBe(1);
    });

    it('asks again for an author whose lookup failed when the next page loads', async () => {
      await respond([recursion], 0, 30);
      TestBed.tick();
      openAuthorLookups()[0].flush({}, { status: 503, statusText: 'Unavailable' });
      await fixture.whenStable();

      component.changePage(1);
      await respond([sameAuthor], 1, 30);
      TestBed.tick();

      const lookups = openAuthorLookups();
      expect(lookups.map(lookup => profileId(lookup.request.url))).toEqual(['teacher-c1']);
      answer(lookups);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(shownAuthors()).toEqual(['Ana Paz']);
    });

    it('shows the unidentified text for an account without a name', async () => {
      await respond([recursion]);
      TestBed.tick();
      openAuthorLookups()[0].flush({ id: 'teacher-c1', first_names: ' ', last_names: '' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(shownAuthors()).toEqual(['Profesor no identificado']);
    });

    it('keeps the other names when one author lookup fails', async () => {
      await respond();
      TestBed.tick();
      for (const lookup of openAuthorLookups()) {
        const id = profileId(lookup.request.url);
        if (id === 'teacher-c1') {
          lookup.flush({}, { status: 500, statusText: 'Error' });
        } else {
          lookup.flush(wireProfile(id));
        }
      }
      await fixture.whenStable();
      fixture.detectChanges();

      expect(shownAuthors()).toEqual(['Autor no disponible por ahora', 'Luis Soria']);
    });

    it('shows the names in the author column of the list view', async () => {
      await respond();
      component.setViewMode('list');
      fixture.detectChanges();
      await answerAuthors();

      const table = root.querySelector('generic-table')!;
      expect(table.textContent).toContain('Ana Paz');
      expect(table.textContent).toContain('Luis Soria');
      expect(table.textContent).not.toContain('teacher-c1');
    });

    it('shows the loading text in the list view until the names arrive', async () => {
      await respond([recursion]);
      component.setViewMode('list');
      fixture.detectChanges();

      expect(root.querySelector('generic-table .author')?.textContent?.trim()).toBe(
        'Cargando autor…',
      );
    });

    it('asks only for the new authors when moving to another page', async () => {
      await respond([recursion], 0, 30);
      await answerAuthors();

      component.changePage(1);
      await respond([sameAuthor, sorting], 1, 30);
      TestBed.tick();

      const lookups = openAuthorLookups();
      const ids = lookups.map(lookup => profileId(lookup.request.url));
      expect(ids).toEqual(['teacher-c2']);
      answer(lookups);
    });

    it('reuses a name already resolved on another page', async () => {
      await respond([recursion], 0, 30);
      await answerAuthors();

      component.changePage(1);
      await respond([sameAuthor], 1, 30);

      expect(openAuthorLookups().length).toBe(0);
      expect(shownAuthors()).toEqual(['Ana Paz']);
    });

    it('resolves the author through the page helper without exposing the id', async () => {
      await respond([recursion]);
      expect(component.authorFor('teacher-c1')).toEqual({ status: 'loading' });

      await answerAuthors();

      expect(component.authorFor('teacher-c1')).toEqual({ status: 'resolved', name: 'Ana Paz' });
      expect(component.authorName('teacher-c1')).toBe('Ana Paz');
    });

    it('treats a blank author id as unidentified and never asks for it', async () => {
      await respond([{ ...wireItem('c5', 'Colas'), author_id: '' }]);
      TestBed.tick();

      expect(openAuthorLookups().length).toBe(0);
      expect(shownAuthors()).toEqual(['Profesor no identificado']);
    });

    it('shows the author name in the preview drawer', async () => {
      await respond([recursion]);
      await answerAuthors();
      root
        .querySelector<HTMLButtonElement>('button[aria-label="Vista previa de Recursión básica"]')!
        .click();
      fixture.detectChanges();
      await respondToPreview();

      const drawer = root.querySelector<HTMLElement>('generic-drawer [role="dialog"]')!;
      expect(drawer.querySelector('.author')?.textContent?.trim()).toBe('Ana Paz');
      expect(drawer.textContent).not.toContain('teacher-c1');
    });

    it('asks for the preview author when it is not on the page', async () => {
      await respond([recursion]);
      await answerAuthors();
      root
        .querySelector<HTMLButtonElement>('button[aria-label="Vista previa de Recursión básica"]')!
        .click();
      fixture.detectChanges();
      await respondToPreview(200, { ...wirePreview, author_id: 'teacher-c3' });
      TestBed.tick();

      const lookups = openAuthorLookups();
      const ids = lookups.map(lookup => profileId(lookup.request.url));
      expect(ids).toEqual(['teacher-c3']);
      answer(lookups);
      await fixture.whenStable();
      fixture.detectChanges();

      const drawer = root.querySelector<HTMLElement>('generic-drawer [role="dialog"]')!;
      expect(drawer.querySelector('.author')?.textContent?.trim()).toBe('María José Gómez');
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
      [409, 'Quien lo compartió tiene que volver a publicarlo.', false],
      [401, 'Solo los profesores pueden ver el catálogo compartido.', false],
      [403, 'Solo los profesores pueden ver el catálogo compartido.', false],
      [503, 'No pudimos mostrar la vista previa del desafío.', true],
      [500, 'No pudimos mostrar la vista previa del desafío.', true],
      [502, 'No pudimos mostrar la vista previa del desafío.', true],
      [504, 'No pudimos mostrar la vista previa del desafío.', true],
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
        'Solo los profesores pueden ver el catálogo compartido.',
      );
    });

    it('explains a server failure with its agreed text and a retry', async () => {
      request().flush({}, { status: 500, statusText: 'Server Error' });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(root.querySelector('generic-callout')?.textContent).toContain(
        'El servicio no está respondiendo bien en este momento',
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

    it('keeps the current cards while the next page loads and sets inert', async () => {
      await respond([recursion], 0, 30);
      component.changePage(1);
      fixture.detectChanges();

      expect(root.querySelectorAll('app-challenge-marketplace-card').length).toBe(1);
      const cards = root.querySelector<HTMLElement & { inert?: boolean }>('.cards')!;
      expect(cards.inert || cards.hasAttribute('inert')).toBeTruthy();
      await respond([sorting], 1, 30);
      fixture.detectChanges();
      expect(root.querySelector('app-challenge-marketplace-card')?.textContent).toContain(
        'Ordenamiento',
      );
      expect(cards?.inert || cards?.hasAttribute('inert')).toBeFalsy();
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
      return root.querySelector('app-challenge-marketplace-card button[genericbutton]')!;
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

    it('disables the copy of the other challenges while one copy is in flight', async () => {
      await respond();
      const buttons = (): HTMLElement[] =>
        Array.from(root.querySelectorAll('app-challenge-marketplace-card button[genericbutton]'));
      expect(buttons().map(button => button.getAttribute('aria-disabled'))).toEqual([null, null]);

      buttons()[0].click();
      fixture.detectChanges();

      expect(buttons().map(button => button.getAttribute('aria-disabled'))).toEqual([
        'true',
        'true',
      ]);
      http
        .expectOne(req => req.url === copyEndpointOf('c1'))
        .flush(wireOperation('c1', 'COMPLETED'));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(buttons().map(button => button.getAttribute('aria-disabled'))).toEqual([null, null]);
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

    it('gives up after too many lost POST responses and unblocks the other copies', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();

      for (let failure = 1; failure <= MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES; failure++) {
        expect(component.copyState()?.phase).toBe('requesting');
        http
          .expectOne(req => req.url === copyEndpointOf('c1'))
          .flush(null, { status: 0, statusText: '' });
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      }
      fixture.detectChanges();

      expect(component.copyState()?.phase).toBe('failed');
      expect(component.copyState()?.errorCode).toBe('COPY_UNAVAILABLE');
      expect(component.copyErrorKey()).toBe('challengeMarketplace.copy.unavailable');
      http.expectNone(req => req.url === copyEndpointOf('c1'));
    });

    it('replays the same key when the copy is tried again after giving up', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();
      let firstKey: string | null = null;
      for (let failure = 1; failure <= MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES; failure++) {
        const request = http.expectOne(req => req.url === copyEndpointOf('c1'));
        firstKey ??= request.request.headers.get('Idempotency-Key');
        request.flush(null, { status: 0, statusText: '' });
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      }
      expect(component.copyState()?.phase).toBe('failed');
      fixture.detectChanges();

      copyButton().click();

      const again = http.expectOne(req => req.url === copyEndpointOf('c1'));
      expect(firstKey).toBeTruthy();
      expect(again.request.headers.get('Idempotency-Key')).toBe(firstKey);
      again.flush(wireOperation('c1', 'PENDING'));
      expect(component.copyState()?.phase).toBe('pending');
    });

    it('keeps the key of an abandoned copy while another challenge is copied in between', async () => {
      await respond();
      vi.useFakeTimers();
      const buttons = (): HTMLElement[] =>
        Array.from(root.querySelectorAll('app-challenge-marketplace-card button[genericbutton]'));
      buttons()[0].click();
      let firstKey: string | null = null;
      for (let failure = 1; failure <= MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES; failure++) {
        const request = http.expectOne(req => req.url === copyEndpointOf('c1'));
        firstKey ??= request.request.headers.get('Idempotency-Key');
        request.flush(null, { status: 0, statusText: '' });
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      }
      fixture.detectChanges();
      expect(component.copyState()?.phase).toBe('failed');

      buttons()[1].click();
      http
        .expectOne(req => req.url === copyEndpointOf('c2'))
        .flush(wireOperation('c2', 'COMPLETED', { challenge_id: 'draft-2' }), {
          status: 201,
          statusText: 'Created',
        });
      fixture.detectChanges();
      buttons()[0].click();

      const again = http.expectOne(req => req.url === copyEndpointOf('c1'));
      expect(firstKey).toBeTruthy();
      expect(again.request.headers.get('Idempotency-Key')).toBe(firstKey);
      again.flush(wireOperation('c1', 'PENDING'));
    });

    it('uses a new key once the engine answered the abandoned copy', async () => {
      await respond();
      vi.useFakeTimers();
      const buttons = (): HTMLElement[] =>
        Array.from(root.querySelectorAll('app-challenge-marketplace-card button[genericbutton]'));
      buttons()[0].click();
      let firstKey: string | null = null;
      for (let failure = 1; failure <= MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES; failure++) {
        const request = http.expectOne(req => req.url === copyEndpointOf('c1'));
        firstKey ??= request.request.headers.get('Idempotency-Key');
        request.flush(null, { status: 0, statusText: '' });
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      }
      fixture.detectChanges();
      buttons()[0].click();
      http
        .expectOne(req => req.url === copyEndpointOf('c1'))
        .flush(wireOperation('c1', 'COMPLETED', { challenge_id: 'draft-1' }), {
          status: 201,
          statusText: 'Created',
        });
      fixture.detectChanges();

      buttons()[0].click();

      const next = http.expectOne(req => req.url === copyEndpointOf('c1'));
      expect(next.request.headers.get('Idempotency-Key')).not.toBe(firstKey);
      next.flush(wireOperation('c1', 'PENDING'));
    });

    it('gives up polling an operation that keeps failing, and keeps its key for the next try', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();
      http.expectOne(req => req.url === copyEndpointOf('c1')).flush(wireOperation('c1', 'PENDING'));

      for (let failure = 1; failure <= MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES; failure++) {
        expect(component.copyState()?.phase).toBe('pending');
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
        http
          .expectOne(req => req.url.includes('/copy-operations/op-1'))
          .flush(null, { status: 500, statusText: 'Server Error' });
      }

      expect(component.copyState()?.phase).toBe('failed');
      expect(component.copyState()?.errorCode).toBe('COPY_UNAVAILABLE');
      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      http.expectNone(req => req.url.includes('/copy-operations/op-1'));
    });

    it('counts only consecutive failures: an answer in between starts the count again', async () => {
      await respond();
      vi.useFakeTimers();
      copyButton().click();
      const failures = MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES - 1;

      for (let failure = 1; failure <= failures; failure++) {
        http
          .expectOne(req => req.url === copyEndpointOf('c1'))
          .flush(null, { status: 0, statusText: '' });
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
      }
      http.expectOne(req => req.url === copyEndpointOf('c1')).flush(wireOperation('c1', 'PENDING'));

      for (let failure = 1; failure <= failures; failure++) {
        vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS);
        http
          .expectOne(req => req.url.includes('/copy-operations/op-1'))
          .flush(null, { status: 500, statusText: 'Server Error' });
      }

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
      expect(status.textContent).toContain('No pudimos completar la copia del desafío');
    });

    it('ends the attempt on a refusal that arrives as ApiError instead of replaying it', async () => {
      await respond();
      vi.useFakeTimers();
      // What the auth interceptor hands over for a problem+json 404: an ApiError, not the response.
      const problem = {
        type: 'https://tpi.utn.frc/errors/marketplace-copy-not-found',
        title: 'Not Found',
        status: 404,
        detail: 'The shared challenge is no longer available',
        instance: '/api/engine-challenge/challenges/marketplace/c1/copy',
        requestId: 'request-1',
        code: 'MARKETPLACE_COPY_NOT_FOUND',
      };
      const requestCopy = vi
        .spyOn(TestBed.inject(ChallengeMarketplaceCopyService), 'requestCopy')
        .mockReturnValue(throwError(() => new ApiError(problem, null)));

      copyButton().click();
      vi.advanceTimersByTime(MARKETPLACE_COPY_POLL_MS * 3);

      expect(requestCopy).toHaveBeenCalledTimes(1);
      expect(component.copyState()?.phase).toBe('failed');
      expect(component.copyState()?.errorCode).toBe('MARKETPLACE_COPY_NOT_FOUND');
      expect(component.copyErrorKey()).toBe('challengeMarketplace.copy.notFound');
    });

    it('ignores a second click while the attempt is still in flight', async () => {
      await respond();
      copyButton().click();
      copyButton().click();

      http.expectOne(req => req.url === copyEndpointOf('c1')).flush(wireOperation('c1', 'PENDING'));
      http.expectNone(req => req.url === copyEndpointOf('c1'));
      expect(component.copyState()?.phase).toBe('pending');
    });

    it('links to the draft created by the completed copy', async () => {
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

      const open = root.querySelector<HTMLAnchorElement>('.copy-status a[genericbutton]')!;
      expect(open.textContent).toContain('Abrir el borrador');
      expect(open.getAttribute('href')).toBe('/challenges/draft-7');
    });
  });

  it('formats the publication date in the active language and tolerates bad values', () => {
    expect(component.sharedAtText('2026-10-11T15:00:00Z')).toMatch(/\d{2}\/10\/2026/);
    expect(component.sharedAtText('not-a-date')).toBe('—');
    request().flush({ content: [] });
  });
});
