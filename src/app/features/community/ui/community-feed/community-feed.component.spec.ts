import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import {
  GenericPagination,
  GenericSearchField,
  GenericTabs,
  GenericViewToggle,
} from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { FeedCard, FeedQuery } from '../../data-access/feed-view';
import { CommunityFeedComponent } from './community-feed.component';

const card = (id: string, overrides: Partial<FeedCard> = {}): FeedCard => ({
  id,
  title: `Pregunta ${id}`,
  status: 'unanswered',
  isFeatured: false,
  isHidden: false,
  tags: ['java'],
  extraTagCount: 0,
  authorName: 'Ana',
  createdAt: '2026-10-17T12:00:00Z',
  createdAgo: 'hace 2 horas',
  score: 0,
  answersCount: 0,
  ...overrides,
});

const QUERY: FeedQuery = { tab: 'recent', q: '', tag: '', page: 0, size: 20 };

describe('CommunityFeedComponent', () => {
  let fixture: ComponentFixture<CommunityFeedComponent>;
  let feed: CommunityFeedComponent;

  function render(inputs: Partial<Record<string, unknown>> = {}): HTMLElement {
    const defaults: Record<string, unknown> = {
      cohortId: 'c1',
      query: QUERY,
      cards: [card('p1'), card('p2')],
      total: 2,
      isLoading: false,
      hasError: false,
      viewMode: 'cards',
      canAskQuestion: true,
      ...inputs,
    };
    for (const [name, value] of Object.entries(defaults)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const emitted = <T>(subscribe: (next: (value: T) => void) => unknown): T[] => {
    const values: T[] = [];
    subscribe(value => values.push(value));
    return values;
  };

  const kit = <T>(type: new (...args: never[]) => T): T =>
    fixture.debugElement.query(By.directive(type)).componentInstance as T;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommunityFeedComponent],
      providers: [
        provideRouter([]),
        provideFakeI18n({
          'community.feed.summary': '{{ from }}–{{ to }} of {{ total }}',
          'community.feed.chips.forum': 'Foro: {{ forum }}',
          'community.feed.chips.search': 'Búsqueda: {{ query }}',
          'community.feed.chips.tag': 'Etiqueta: {{ tag }}',
          'community.feed.chips.clearForum': 'Buscar en todos los foros',
          'community.feed.chips.clearSearch': 'Quitar búsqueda',
          'community.feed.chips.clearTag': 'Quitar etiqueta {{ tag }}',
          'community.feed.chips.clearAll': 'Limpiar todos los filtros',
        }),
      ],
    });
    fixture = TestBed.createComponent(CommunityFeedComponent);
    feed = fixture.componentInstance;
  });

  describe('tabs', () => {
    it('offers the five tabs in order, with the active one from the query', () => {
      render({ query: { ...QUERY, tab: 'unanswered' } });
      const tabs = kit(GenericTabs);

      expect(tabs.tabs().map(tab => tab.id)).toEqual([
        'popular',
        'recent',
        'unanswered',
        'featured',
        'resolutions',
      ]);
      expect(tabs.tabs().map(tab => tab.label)).toEqual([
        'community.feed.tabs.popular',
        'community.feed.tabs.recent',
        'community.feed.tabs.unanswered',
        'community.feed.tabs.featured',
        'community.feed.tabs.resolutions',
      ]);
      expect(tabs.activeId()).toBe('unanswered');
    });

    it('renders the tab panel the tabs point at', () => {
      const host = render({ query: { ...QUERY, tab: 'featured' } });
      const tabs = kit(GenericTabs);
      const panel = host.querySelector('[role="tabpanel"]');

      expect(panel?.id).toBe(tabs.panelId('featured'));
      expect(panel?.getAttribute('aria-labelledby')).toBe(tabs.tabId('featured'));
    });

    it('emits the tab the person picks', () => {
      render();
      const picked = emitted<string>(next => feed.tabChange.subscribe(next));

      kit(GenericTabs).tabChange.emit({ id: 'popular', label: 'x' });

      expect(picked).toEqual(['popular']);
    });
  });

  describe('toolbar', () => {
    it('has a labelled search field bound two ways to the search text', () => {
      render();
      const field = kit(GenericSearchField);

      expect(field.label()).toBe('community.feed.search.label');
      field.value.set('spring');
      expect(feed.searchText()).toBe('spring');

      feed.searchText.set('jpa');
      fixture.detectChanges();
      expect(field.value()).toBe('jpa');
    });

    it('displays search hint text below the search field (F-12)', () => {
      const host = render();
      expect(host.querySelector('.search-hint')?.textContent).toContain(
        'community.feed.search.hint',
      );
    });

    it('shows active filter chips (search, tag, forum) with ways to clear each (F-12)', () => {
      const host = render({
        query: { ...QUERY, q: 'compila', tag: 'spring' },
        forumTitle: 'Dudas generales',
      });
      const searchCleared = emitted<void>(next => feed.clearSearch.subscribe(next));
      const tagCleared = emitted<void>(next => feed.tagCleared.subscribe(next));
      const allForums = emitted<void>(next => feed.searchAllForums.subscribe(next));
      const allFilters = emitted<void>(next => feed.clearFilters.subscribe(next));

      expect(host.querySelector('.active-filters')).not.toBeNull();
      const chips = host.querySelectorAll('.filter-chip');
      expect(chips).toHaveLength(3);

      // Forum chip
      expect(chips[0]?.textContent).toContain('Dudas generales');
      chips[0]?.querySelector<HTMLButtonElement>('button')?.click();
      expect(allForums).toHaveLength(1);

      // Search chip
      expect(chips[1]?.textContent).toContain('compila');
      chips[1]?.querySelector<HTMLButtonElement>('button')?.click();
      expect(searchCleared).toHaveLength(1);

      // Tag chip
      expect(chips[2]?.textContent).toContain('spring');
      chips[2]?.querySelector<HTMLButtonElement>('button')?.click();
      expect(tagCleared).toHaveLength(1);

      // Clear all button
      const clearAllBtn = host.querySelector<HTMLButtonElement>('.active-filters > button');
      expect(clearAllBtn?.textContent).toContain('Limpiar todos los filtros');
      clearAllBtn?.click();
      expect(allFilters).toHaveLength(1);
    });

    it('has no filter chips when no filter is active', () => {
      expect(render().querySelector('.active-filters')).toBeNull();
    });

    it('switches between cards and list with the same posts', () => {
      const host = render({ viewMode: 'cards' });
      const modes = emitted<string>(next => feed.viewModeChange.subscribe(next));
      expect(host.querySelectorAll('ul.cards > li')).toHaveLength(2);

      kit(GenericViewToggle).mode.set('list');
      expect(modes).toEqual(['list']);

      render({ viewMode: 'list' });
      expect(host.querySelector('ul.cards')).toBeNull();
      expect(host.querySelectorAll('ul.list > li')).toHaveLength(2);
    });
  });

  describe('states', () => {
    it('loading: skeletons and a busy results area', () => {
      const host = render({ isLoading: true, cards: [] });

      expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
      expect(host.querySelectorAll('generic-skeleton').length).toBeGreaterThan(0);
      expect(host.querySelector('ul.cards')).toBeNull();
    });

    it('announces a load failure and offers retry until the feed recovers', () => {
      const host = render({ isLoading: true, cards: [] });
      const retries = emitted<void>(next => feed.retry.subscribe(next));
      expect(host.querySelector('[role="alert"]')).toBeNull();

      render({ hasError: true, cards: [] });
      const alert = host.querySelector('[role="alert"]');
      expect(alert).not.toBeNull();
      expect(alert?.textContent).toContain('community.feed.error.title');
      expect(alert?.textContent).toContain('community.feed.error.description');
      const retry = alert?.querySelector<HTMLButtonElement>('button');
      expect(retry?.textContent).toContain('community.feed.error.retry');
      retry?.click();
      expect(retries).toHaveLength(1);

      render({ isLoading: true, hasError: true, cards: [] });
      expect(host.querySelector('[role="alert"]')).toBeNull();
      expect(host.querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
      expect(host.querySelectorAll('generic-skeleton').length).toBeGreaterThan(0);
      render();
      expect(host.querySelector('[role="alert"]')).toBeNull();
      expect(host.querySelectorAll('ul.cards > li')).toHaveLength(2);
    });

    it.each([{}, { q: 'java' }, { tag: 'java' }])(
      'keeps recovery and pagination for an empty page with positive totals (%j)',
      filters => {
        const host = render({
          cards: [],
          total: 25,
          query: { ...QUERY, ...filters, page: 98, size: 12 },
        });
        const retries = emitted<void>(next => feed.retry.subscribe(next));
        const pages = emitted<number>(next => feed.pageChange.subscribe(next));
        expect(host.textContent).not.toContain('community.feed.empty.title');
        expect(host.textContent).not.toContain('community.feed.filteredOut.title');
        expect(host.textContent).toContain('community.feed.pageUnavailable.title');
        expect(host.textContent).toContain('community.feed.pageUnavailable.description');
        expect(host.querySelector('generic-pagination')).not.toBeNull();
        expect(host.querySelector('.results-summary')?.textContent).toContain('0–0 of 25');
        expect(host.querySelector('generic-pagination')?.textContent).toContain('0–0 of 25');
        host.querySelector<HTMLButtonElement>('.state-action button')?.click();
        expect(retries).toHaveLength(1);
        host
          .querySelector<HTMLButtonElement>(
            'generic-pagination button[aria-label="common.pagination.page 1"]',
          )
          ?.click();
        expect(pages).toEqual([0]);
      },
    );

    it('empty recent tab: invites to ask the first question', () => {
      const host = render({ cards: [], total: 0, query: { ...QUERY, tab: 'recent' } });
      const asks = emitted<void>(next => feed.askQuestion.subscribe(next));

      expect(host.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyRecent.title',
      );
      host.querySelector<HTMLButtonElement>('.state-action button')?.click();

      expect(asks).toHaveLength(1);
    });

    it('empty popular tab: invites to ask the first question', () => {
      const host = render({ cards: [], total: 0, query: { ...QUERY, tab: 'popular' } });
      const asks = emitted<void>(next => feed.askQuestion.subscribe(next));

      expect(host.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyPopular.title',
      );
      host.querySelector<HTMLButtonElement>('.state-action button')?.click();

      expect(asks).toHaveLength(1);
    });

    it('empty unanswered tab: shows specific copy and does NOT invite to ask (F-14)', () => {
      const host = render({ cards: [], total: 0, query: { ...QUERY, tab: 'unanswered' } });

      expect(host.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyUnanswered.title',
      );
      expect(host.querySelector('.state-action button')).toBeNull();
    });

    it('empty featured tab: shows specific copy and does NOT invite to ask (F-14)', () => {
      const studentHost = render({
        cards: [],
        total: 0,
        query: { ...QUERY, tab: 'featured' },
        canManage: false,
      });

      expect(studentHost.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyFeatured.title',
      );
      expect(studentHost.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyFeatured.description',
      );
      expect(studentHost.querySelector('.state-action button')).toBeNull();

      const teacherHost = render({
        cards: [],
        total: 0,
        query: { ...QUERY, tab: 'featured' },
        canManage: true,
      });
      expect(teacherHost.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyFeatured.descriptionTeacher',
      );
      expect(teacherHost.querySelector('.state-action button')).toBeNull();
    });

    it('empty without permission to ask: no button', () => {
      const host = render({ cards: [], total: 0, canAskQuestion: false });

      expect(host.querySelector('.state-action button')).toBeNull();
    });

    it('filtered out by search: contextual words and actions to remove search and search all forums (F-12, F-13)', () => {
      const host = render({
        cards: [],
        total: 0,
        query: { ...QUERY, q: 'nada' },
        forumTitle: 'Dudas generales',
      });
      const clearsSearch = emitted<void>(next => feed.clearSearch.subscribe(next));
      const searchesAll = emitted<void>(next => feed.searchAllForums.subscribe(next));

      expect(host.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.filteredOut.searchInForumTitle',
      );

      const buttons = host.querySelectorAll<HTMLButtonElement>('.state-action button');
      expect(buttons.length).toBeGreaterThanOrEqual(2);

      // First button is Quitar la búsqueda
      buttons[0]?.click();
      expect(clearsSearch).toHaveLength(1);

      // Second button is Buscar en todos los foros
      buttons[1]?.click();
      expect(searchesAll).toHaveLength(1);
    });

    it('filtered out by tag: contextual words and action to remove tag (F-13)', () => {
      const host = render({
        cards: [],
        total: 0,
        query: { ...QUERY, tag: 'cobol' },
        forumTitle: 'Dudas generales',
      });
      const clearsTag = emitted<void>(next => feed.tagCleared.subscribe(next));

      expect(host.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.filteredOut.tagTitle',
      );

      const clearTagBtn = host.querySelector<HTMLButtonElement>('.state-action button');
      clearTagBtn?.click();
      expect(clearsTag).toHaveLength(1);
    });
  });

  describe('list', () => {
    it('is a list of cards, each one passing its tag up', () => {
      const host = render();
      const tags = emitted<string>(next => feed.tagSelected.subscribe(next));

      host.querySelector<HTMLButtonElement>('app-community-post-card .tags button')?.click();

      expect(host.querySelector('ul.cards')?.getAttribute('role')).toBe('list');
      expect(tags).toEqual(['java']);
    });

    it('announces only the visible items on a partially filled last page', () => {
      const host = render({
        cards: [card('p1')],
        total: 25,
        query: { ...QUERY, page: 2, size: 12 },
      });
      expect(host.querySelector('.results-summary')?.textContent).toContain('25–25 of 25');
      expect(host.querySelector('generic-pagination')?.textContent).toContain('25–25 of 25');
    });

    it('announces the range shown', () => {
      const host = render({ total: 57, query: { ...QUERY, page: 1 } });

      expect(host.querySelector('.results-summary')?.getAttribute('aria-live')).toBe('polite');
      expect(host.querySelector('.results-summary')?.textContent).toContain('21–22 of 57');
      expect(host.querySelector('generic-pagination')?.textContent).toContain('21–22 of 57');
    });
  });

  describe('pagination', () => {
    it('pages with the kit pagination, 10, 12 or 20 per page', () => {
      render({ total: 57, query: { ...QUERY, page: 1, size: 12 } });
      const pagination = kit(GenericPagination);

      expect(pagination.total()).toBe(57);
      expect(pagination.page()).toBe(1);
      expect(pagination.pageSize()).toBe(12);
      expect(pagination.pageSizeOptions()).toEqual([10, 12, 20]);
      expect(pagination.navLabel()).toBe('common.pagination.nav');
    });

    it('emits page and page size changes', () => {
      render({ total: 57 });
      const pages = emitted<number>(next => feed.pageChange.subscribe(next));
      const sizes = emitted<number>(next => feed.pageSizeChange.subscribe(next));
      const pagination = kit(GenericPagination);

      pagination.page.set(2);
      pagination.pageSize.set(10);

      expect(pages).toEqual([2]);
      expect(sizes).toEqual([10]);
    });

    it('is not there without posts', () => {
      render({ cards: [], total: 0 });

      expect(fixture.debugElement.query(By.directive(GenericPagination))).toBeNull();
    });
  });

  describe('focus after a page change', () => {
    const spyOnResultsFocus = (host: HTMLElement): MockInstance<HTMLElement['focus']> =>
      vi.spyOn(host.querySelector<HTMLElement>('.results')!, 'focus');

    it('does not move while the page it replaces is still on screen', () => {
      const focus = spyOnResultsFocus(render({ total: 57 }));

      // The container has not yet told that it is loading: the old page is all there is.
      kit(GenericPagination).page.set(1);
      fixture.detectChanges();

      expect(focus).not.toHaveBeenCalled();
    });

    it('moves to the top of the results once the new page is in', () => {
      const focus = spyOnResultsFocus(render({ total: 57 }));

      kit(GenericPagination).page.set(1);
      fixture.componentRef.setInput('isLoading', true);
      fixture.detectChanges();
      expect(focus).not.toHaveBeenCalled();

      fixture.componentRef.setInput('cards', [card('p3'), card('p4')]);
      fixture.componentRef.setInput('isLoading', false);
      fixture.detectChanges();

      expect(focus).toHaveBeenCalledTimes(1);
    });

    it('moves only once per page change', () => {
      const focus = spyOnResultsFocus(render({ total: 57 }));

      kit(GenericPagination).page.set(1);
      fixture.componentRef.setInput('cards', [card('p3')]);
      fixture.detectChanges();
      fixture.componentRef.setInput('cards', [card('p5')]);
      fixture.detectChanges();

      expect(focus).toHaveBeenCalledTimes(1);
    });

    it('stays put when the posts change without the person turning the page', () => {
      const focus = spyOnResultsFocus(render({ total: 57 }));

      fixture.componentRef.setInput('cards', [card('p3')]);
      fixture.detectChanges();

      expect(focus).not.toHaveBeenCalled();
    });
  });

  describe('resolutions tab and blocking notice (HU-C7.2-T3)', () => {
    it('shows the plural blocking callout when lockedCount > 1 on the resolutions tab', () => {
      const host = render({
        query: { ...QUERY, tab: 'resolutions' },
        lockedCount: 3,
        unlocksAt: null,
      });

      const banner = host.querySelector('.locked-banner');
      expect(banner).not.toBeNull();
      expect(banner?.getAttribute('role')).toBe('status');
      expect(banner?.textContent).toContain('community.feed.lockedResolutions.title');
      expect(banner?.textContent).toContain('community.feed.lockedResolutions.multiple');
      expect(host.querySelector('.locked-date')).toBeNull();
    });

    it('shows the singular blocking callout when lockedCount === 1 on the resolutions tab', () => {
      const host = render({
        query: { ...QUERY, tab: 'resolutions' },
        lockedCount: 1,
        unlocksAt: null,
      });

      const banner = host.querySelector('.locked-banner');
      expect(banner).not.toBeNull();
      expect(banner?.textContent).toContain('community.feed.lockedResolutions.single');
      expect(banner?.textContent).not.toContain('community.feed.lockedResolutions.multiple');
    });

    it('displays the estimated unlock date when unlocksAt is a valid ISO timestamp', () => {
      const host = render({
        query: { ...QUERY, tab: 'resolutions' },
        lockedCount: 2,
        unlocksAt: '2026-10-25T18:00:00Z',
      });

      const dateEl = host.querySelector('.locked-date');
      expect(dateEl).not.toBeNull();
      expect(dateEl?.textContent).toContain('community.feed.lockedResolutions.unlocksAt');
    });

    it('omits the unlock date gracefully when unlocksAt is malformed', () => {
      const host = render({
        query: { ...QUERY, tab: 'resolutions' },
        lockedCount: 2,
        unlocksAt: 'invalid-date-value',
      });

      expect(host.querySelector('.locked-banner')).not.toBeNull();
      expect(host.querySelector('.locked-date')).toBeNull();
    });

    it('hides the blocking callout when lockedCount is 0 or negative', () => {
      const hostZero = render({
        query: { ...QUERY, tab: 'resolutions' },
        lockedCount: 0,
      });
      expect(hostZero.querySelector('.locked-banner')).toBeNull();

      const hostNegative = render({
        query: { ...QUERY, tab: 'resolutions' },
        lockedCount: -1,
      });
      expect(hostNegative.querySelector('.locked-banner')).toBeNull();
    });

    it('hides the blocking callout on non-resolution tabs even if lockedCount > 0', () => {
      const host = render({
        query: { ...QUERY, tab: 'recent' },
        lockedCount: 5,
        unlocksAt: '2026-10-25T18:00:00Z',
      });

      expect(host.querySelector('.locked-banner')).toBeNull();
    });

    it('renders both the blocking callout and the resolutions empty state when all resolutions are locked', () => {
      const host = render({
        query: { ...QUERY, tab: 'resolutions' },
        cards: [],
        total: 0,
        lockedCount: 4,
        canAskQuestion: true,
      });
      const published = emitted<void>(next => feed.publishResolution.subscribe(next));

      expect(host.querySelector('.locked-banner')).not.toBeNull();
      expect(host.querySelector('generic-empty-state')?.textContent).toContain(
        'community.feed.emptyResolutions.title',
      );
      const actionBtn = host.querySelector<HTMLButtonElement>('.state-action button');
      expect(actionBtn?.textContent).toContain('community.feed.publishResolution');
      actionBtn?.click();
      expect(published).toHaveLength(1);
    });
  });
});
