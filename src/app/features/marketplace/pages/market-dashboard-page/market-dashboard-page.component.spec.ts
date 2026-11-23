import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseWallet } from '../../data-access/market-header-data.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import {
  BackendAccountState,
  BackendInventory,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { ChestStudentView } from '../../data-access/chest.models';
import { ChestStudentService } from '../../data-access/chest-student.service';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { StudentAuctionItem } from '../../data-access/course-auctions-student.models';
import { GoalPageResponse } from '../../data-access/course-goals-manage.models';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { MARKET_LIST_POLL_MS } from '../../data-access/market-list-live-refresh';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';
import { MarketDashboardPageComponent } from './market-dashboard-page.component';

@Component({ selector: 'app-catalog-page', template: '' })
class CatalogStub {
  readonly courseId = input<string>();
  readonly showcase = input(false);
  readonly showcaseLimit = input<number | null>(null);
  readonly showHeading = input(true);
  readonly emptyTitle = input('');
  readonly emptyDescription = input('');
  readonly resourcesChanged = output<void>();
}

const AUCTION = {
  id: 'soon',
  status: 'OPEN',
  endsAt: '2099-01-01T12:00:00',
  bestBid: 120,
  lot: { name: 'Escudo raro', itemType: 'SHIELD' },
} as StudentAuctionItem;

const GOAL = {
  content: [
    {
      goalId: 2,
      title: 'Meta cercana',
      status: 'OPEN',
      benefitType: 'ITEM',
      progressPercent: 80,
      confirmedAmount: 800,
      targetAmount: 1000,
      closesAt: '2099-03-01T12:00:00',
    },
  ],
} as unknown as GoalPageResponse;

const CHESTS = [
  { chestId: 1, name: 'Cofre caro', coinPrice: 300 },
  { chestId: 2, name: 'Cofre barato', coinPrice: 50 },
] as ChestStudentView[];

const OFFER_PAGE = {
  content: [
    { name: 'Escudo del parcial', itemType: 'SHIELD', coinPrice: 120, description: 'Absorbe.' },
  ],
};

describe('MarketDashboardPageComponent', () => {
  let fixture: ComponentFixture<MarketDashboardPageComponent>;
  const accountValue = signal<BackendAccountState | undefined>(undefined);
  const inventoryValue = signal<BackendInventory | undefined>(undefined);
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const student = signal(true);
  const manager = signal(false);
  const reloadAccount = vi.fn();
  const reloadInventory = vi.fn();
  const myItemsResource = vi.fn();
  const wallet = signal<CourseWallet | null | undefined>(undefined);
  const auctionsValue = signal<StudentAuctionItem[] | undefined>(undefined);
  const goalsValue = signal<GoalPageResponse | undefined>(undefined);
  const chestsValue = signal<readonly ChestStudentView[] | undefined>(undefined);
  const storefrontValue = signal<unknown>(undefined);
  /** Per-service state of the four featured reads, so one slide can fail while the others load. */
  const auctionsError = signal<unknown>(undefined);
  const goalsError = signal<unknown>(undefined);
  const chestsError = signal<unknown>(undefined);
  const storefrontError = signal<unknown>(undefined);
  const auctionsLoading = signal(false);
  const goalsLoading = signal(false);
  const chestsLoading = signal(false);
  const storefrontLoading = signal(false);
  const reloadAuctions = vi.fn();
  const reloadGoals = vi.fn();
  const reloadChests = vi.fn();
  const reloadStorefront = vi.fn();
  const goalsQuery = vi.fn();
  const feed = <T>(
    value: () => T,
    error: () => unknown,
    isLoading: () => boolean,
    reload: () => void,
  ): {
    value: () => T;
    error: () => unknown;
    isLoading: () => boolean;
    hasValue: () => boolean;
    reload: () => void;
  } => ({
    value,
    error,
    isLoading,
    hasValue: () => !error() && value() !== undefined,
    reload,
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const text = (selector: string): string =>
    element().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const count = (): string => text('.hero-count');
  const next = (): void => {
    element().querySelectorAll<HTMLButtonElement>('.hero-arrows button')[1].click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    accountValue.set(undefined);
    inventoryValue.set(undefined);
    loading.set(false);
    error.set(undefined);
    student.set(true);
    manager.set(false);
    auctionsValue.set(undefined);
    goalsValue.set(undefined);
    chestsValue.set(undefined);
    storefrontValue.set(undefined);
    for (const flag of [auctionsError, goalsError, chestsError, storefrontError]) {
      flag.set(undefined);
    }
    for (const flag of [auctionsLoading, goalsLoading, chestsLoading, storefrontLoading]) {
      flag.set(false);
    }
    myItemsResource.mockReturnValue({
      value: inventoryValue,
      isLoading: loading,
      error,
      reload: reloadInventory,
    });
    await TestBed.configureTestingModule({
      imports: [MarketDashboardPageComponent],
      providers: [
        provideMarketHeaderTesting(wallet, reloadAccount, {
          value: accountValue,
          isLoading: loading,
          error,
        }),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AccountingService,
          useValue: { userAccounting: { value: signal(undefined), error: signal(undefined) } },
        },
        {
          provide: AccountingApiService,
          useValue: { myAccountResource: vi.fn(), myItemsResource },
        },
        {
          provide: MarketplaceService,
          useValue: {
            catalog: (): ReturnType<typeof feed> =>
              feed(storefrontValue, storefrontError, storefrontLoading, reloadStorefront),
          },
        },
        {
          provide: CourseAuctionsStudentService,
          useValue: {
            openAuctions: (): ReturnType<typeof feed> =>
              feed(auctionsValue, auctionsError, auctionsLoading, reloadAuctions),
          },
        },
        {
          provide: CourseGoalsStudentService,
          useValue: {
            list: (_course: unknown, query: () => unknown): ReturnType<typeof feed> => {
              // Keeps the latest query callback so a test can read the request the page builds.
              goalsQuery.mockImplementation(query);
              return feed(goalsValue, goalsError, goalsLoading, reloadGoals);
            },
          },
        },
        {
          provide: ChestStudentService,
          useValue: {
            chests: (): ReturnType<typeof feed> =>
              feed(chestsValue, chestsError, chestsLoading, reloadChests),
          },
        },
        {
          provide: CourseMarketContextService,
          useValue: {
            courseName: (): ReturnType<typeof signal<string>> => signal('Curso real'),
            canSeeOwnInventory: student,
            canManageCatalog: manager,
          },
        },
      ],
    })
      .overrideComponent(MarketDashboardPageComponent, {
        remove: { imports: [CatalogPageComponent] },
        add: { imports: [CatalogStub] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(MarketDashboardPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.detectChanges();
  });

  describe('storefront and resources', () => {
    it('scopes the inventory query and the shared storefront to the selected course', () => {
      const inventoryCourse = myItemsResource.mock.calls[0][0] as () => string | undefined;
      expect(myItemsResource).toHaveBeenCalledOnce();
      expect(inventoryCourse()).toBe('c-1');
      fixture.componentRef.setInput('courseId', 'c-2');
      fixture.detectChanges();
      expect(inventoryCourse()).toBe('c-2');
      const catalog = fixture.debugElement.query(By.directive(CatalogStub))
        .componentInstance as CatalogStub;
      expect(catalog.courseId()).toBe('c-2');
      expect(catalog.showcase()).toBe(true);
      expect(catalog.showcaseLimit()).toBe(3);
    });

    it('refreshes Accounting after a purchase settles', () => {
      const catalog = fixture.debugElement.query(By.directive(CatalogStub))
        .componentInstance as CatalogStub;
      catalog.resourcesChanged.emit();
      expect(reloadAccount).toHaveBeenCalledOnce();
      expect(reloadInventory).toHaveBeenCalledOnce();
    });

    it('does not draw the lives, shields and items summary above the showcase', () => {
      accountValue.set({
        availableBalance: 75,
        currentLives: 4,
        maxLives: 5,
      } as BackendAccountState);
      inventoryValue.set({ items: [] });
      fixture.detectChanges();
      expect(element().querySelector('app-market-resources-bar')).toBeNull();
      expect(element().querySelector('.resources')).toBeNull();
    });

    it('keeps the storefront for a student', () => {
      expect(fixture.debugElement.query(By.directive(CatalogStub))).not.toBeNull();
    });

    it('shows no storefront to a viewer who cannot see their own inventory', () => {
      student.set(false);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.directive(CatalogStub))).toBeNull();
    });
  });

  describe('featured carousel', () => {
    it('features the open auction first, with its best bid and the way to its screen', () => {
      auctionsValue.set([
        { id: 'late', status: 'OPEN', endsAt: '2099-02-01T12:00:00', lot: { name: 'Tarde' } },
        AUCTION,
      ] as StudentAuctionItem[]);
      fixture.detectChanges();

      expect(element().querySelector('.hero')?.getAttribute('data-kind')).toBe('auction');
      expect(element().querySelector('.hero')?.classList).toContain('tpi-card');
      expect(element().querySelector('.hero')?.classList).toContain('tpi-studs');
      expect(text('.hero h2')).toBe('Escudo raro');
      expect(text('.hero-price')).toBe('Oferta actual: 120');
      expect(element().querySelector('.hero-copy a')?.getAttribute('href')).toBe(
        '/courses/c-1/market/auctions',
      );
      expect(element().querySelector('.hero-media generic-item-icon')).not.toBeNull();
    });

    it('steps through the auction, the offer, the goal and the chest, and wraps around', () => {
      auctionsValue.set([AUCTION]);
      storefrontValue.set(OFFER_PAGE);
      goalsValue.set(GOAL);
      chestsValue.set(CHESTS);
      fixture.detectChanges();
      expect(count()).toBe('1 / 4');

      next();
      expect(count()).toBe('2 / 4');
      expect(element().querySelector('.hero')?.getAttribute('data-kind')).toBe('item');
      expect(text('.hero h2')).toBe('Escudo del parcial');
      expect(text('.hero-price')).toBe('120');

      next();
      expect(element().querySelector('.hero')?.getAttribute('data-kind')).toBe('goal');
      expect(text('.hero h2')).toBe('Meta cercana');
      expect(element().querySelector('.hero-progress generic-progress')).not.toBeNull();
      expect(text('.hero-progress > span')).toBe('800 de 1.000 (80%)');
      expect(element().querySelector('.hero-copy a')?.getAttribute('href')).toBe(
        '/courses/c-1/market/goals',
      );

      next();
      expect(element().querySelector('.hero')?.getAttribute('data-kind')).toBe('chest');
      expect(text('.hero h2')).toBe('Cofre barato');
      expect(text('.hero-price')).toBe('50');

      next();
      expect(count()).toBe('1 / 4');
      expect(element().querySelector('.hero')?.getAttribute('data-kind')).toBe('auction');
    });

    it('brings in a new slide as a new element and keeps the frame and the arrows', () => {
      auctionsValue.set([AUCTION]);
      goalsValue.set(GOAL);
      fixture.detectChanges();
      const hero = element().querySelector('.hero');
      const arrows = element().querySelector('.hero-arrows');
      const firstCopy = element().querySelector('.hero-copy');

      next();

      expect(element().querySelector('.hero')).toBe(hero);
      expect(element().querySelector('.hero-arrows')).toBe(arrows);
      expect(element().querySelector('.hero-copy')).not.toBe(firstCopy);
    });

    it('does not draw the featured picker under the carousel', () => {
      auctionsValue.set([AUCTION]);
      goalsValue.set(GOAL);
      fixture.detectChanges();
      expect(element().querySelector('generic-carousel')).toBeNull();
    });

    it('asks for up to two open goals closest to their target so carousel and mini-card never duplicate the same goal', () => {
      expect(goalsQuery()).toEqual({ page: 0, size: 2, statuses: ['OPEN'], sort: 'PROGRESS' });
    });

    it('does not repeat the single open goal in both the carousel and the community mini-card (A17)', () => {
      goalsValue.set(GOAL);
      fixture.detectChanges();

      expect(text('.hero h2')).toBe('Meta cercana');
      const miniCard = element().querySelector('.mini-grid generic-card');
      expect(miniCard?.textContent).not.toContain('Meta cercana');
      expect(miniCard?.textContent).toContain('Juntos llegamos más lejos');
    });

    it('shows a second distinct open goal in the community mini-card when two open goals exist (A17)', () => {
      goalsValue.set({
        content: [
          GOAL.content[0],
          {
            ...GOAL.content[0],
            goalId: 2,
            title: 'Segunda meta abierta',
            confirmedAmount: 134,
            targetAmount: 676767,
            progressPercent: 0,
          },
        ],
      } as unknown as GoalPageResponse);
      fixture.detectChanges();

      expect(text('.hero h2')).toBe('Meta cercana');
      const miniCard = element().querySelector('.mini-grid generic-card');
      expect(miniCard?.textContent).toContain('Segunda meta abierta');
      expect(miniCard?.textContent).toContain('<1%');
    });

    it('shows "<1%" and a visible minimum progress bar when confirmed > 0 rounds to 0% (A18)', () => {
      goalsValue.set({
        content: [
          {
            ...GOAL.content[0],
            confirmedAmount: 134,
            targetAmount: 676767,
            progressPercent: 0,
          },
        ],
      } as unknown as GoalPageResponse);
      fixture.detectChanges();

      expect(text('.hero-progress > span')).toBe('134 de 676.767 (<1%)');
      const progress = element().querySelector<HTMLElement>('.hero-progress generic-progress');
      expect(progress).not.toBeNull();
    });

    it('shows "Sin base" in the featured auction when neither a bid nor a base exists (R19)', () => {
      auctionsValue.set([
        {
          ...AUCTION,
          bestBid: null,
          baseAmount: null,
        },
      ]);
      fixture.detectChanges();

      expect(text('.hero-price')).toBe('Sin base');
    });

    it('shows the empty state when nothing is worth featuring', () => {
      goalsValue.set({ content: [] } as unknown as GoalPageResponse);
      fixture.detectChanges();
      expect(element().querySelector('.hero')).toBeNull();
      expect(element().querySelector('.hero-carousel generic-empty-state')).not.toBeNull();
    });

    it('leaves out a goal that is not open', () => {
      goalsValue.set({
        content: [{ ...GOAL.content[0], status: 'CLOSED' }],
      } as unknown as GoalPageResponse);
      fixture.detectChanges();
      expect(element().querySelector('.hero')).toBeNull();
    });

    it('leaves out an auction and a goal whose deadline already passed', () => {
      auctionsValue.set([
        { id: 'gone', status: 'OPEN', endsAt: '2020-01-01T12:00:00', lot: { name: 'Vencida' } },
      ] as StudentAuctionItem[]);
      goalsValue.set({
        content: [{ ...GOAL.content[0], closesAt: '2020-01-01T12:00:00' }],
      } as unknown as GoalPageResponse);
      fixture.detectChanges();
      expect(element().querySelector('.hero')).toBeNull();
    });

    it('drops an auction and a goal once the clock passes their deadline', () => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date('2099-01-01T10:00:00Z'));
        const live = TestBed.createComponent(MarketDashboardPageComponent);
        live.componentRef.setInput('courseId', 'c-1');
        auctionsValue.set([AUCTION]);
        goalsValue.set({
          content: [{ ...GOAL.content[0], closesAt: '2099-01-01T12:00:00' }],
        } as unknown as GoalPageResponse);
        live.detectChanges();
        const slides = (): string =>
          (live.nativeElement as HTMLElement).querySelector('.hero-count')?.textContent?.trim() ??
          'none';
        expect(slides()).toBe('1 / 2');

        vi.advanceTimersByTime(2 * 3_600_000 + 10_000);
        live.detectChanges();
        expect(slides()).toBe('none');
        live.destroy();
      } finally {
        vi.useRealTimers();
      }
    });

    it('reads a zoneless auction deadline as UTC whatever the zone of the machine', () => {
      vi.useFakeTimers();
      try {
        // 11:00 UTC is before a 12:00 deadline, in any zone, once it is read as UTC.
        vi.setSystemTime(new Date('2099-01-01T11:00:00Z'));
        const live = TestBed.createComponent(MarketDashboardPageComponent);
        live.componentRef.setInput('courseId', 'c-1');
        auctionsValue.set([AUCTION]);
        live.detectChanges();
        expect((live.nativeElement as HTMLElement).querySelector('.hero')).not.toBeNull();

        vi.setSystemTime(new Date('2099-01-01T12:01:00Z'));
        vi.advanceTimersByTime(10_000);
        live.detectChanges();
        expect((live.nativeElement as HTMLElement).querySelector('.hero')).toBeNull();
        live.destroy();
      } finally {
        vi.useRealTimers();
      }
    });

    it('names an auction without a name by the unnamed label, never by its template id', () => {
      auctionsValue.set([
        {
          id: 'blank',
          status: 'OPEN',
          endsAt: '2099-01-01T12:00:00',
          lot: { name: '   ', templateId: 'tpl-1', itemType: 'SHIELD' },
        },
      ] as StudentAuctionItem[]);
      fixture.detectChanges();
      expect(text('.hero h2')).toBe('Escudo');
      expect(element().textContent).not.toContain('tpl-1');
    });

    it('draws the chest with the icon the professor picked', () => {
      chestsValue.set([
        {
          chestId: 3,
          name: 'Cofre de hierro',
          coinPrice: 80,
          icon: { shape: 'chest-iron', variant: 'default' },
        },
      ] as unknown as ChestStudentView[]);
      fixture.detectChanges();
      expect(element().querySelector('.hero')?.getAttribute('data-kind')).toBe('chest');
      expect(element().querySelector('.hero-media generic-item-icon')).not.toBeNull();
    });

    it('keeps the other slides when one read fails, the storefront one included', () => {
      auctionsValue.set([AUCTION]);
      goalsValue.set(GOAL);
      storefrontValue.set(OFFER_PAGE);
      storefrontError.set(new Error('offline'));
      chestsError.set(new Error('offline'));
      fixture.detectChanges();

      expect(count()).toBe('1 / 2');
      expect(text('.hero h2')).toBe('Escudo raro');
    });

    it('holds a teaser slide for each read still loading, and says so to assistive technology', () => {
      auctionsLoading.set(true);
      goalsLoading.set(true);
      chestsLoading.set(true);
      storefrontLoading.set(true);
      fixture.detectChanges();

      expect(count()).toBe('1 / 4');
      expect(element().querySelector('.hero')).not.toBeNull();
      expect(element().querySelectorAll('[role="status"]').length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('section links', () => {
    it('links the store from the heading, as a button', () => {
      const link = element().querySelector<HTMLAnchorElement>('.section-title a');
      expect(link?.getAttribute('href')).toBe('/courses/c-1/market/catalog');
      expect(link?.textContent?.trim()).toBe('Ver todo el catálogo');
      expect(link?.classList.contains('tpi-btn-secondary')).toBe(true);
      expect(link?.querySelector('generic-icon')).not.toBeNull();
    });

    it('links the goals and chests cards to their screens, as buttons', () => {
      const links = Array.from(
        element().querySelectorAll<HTMLAnchorElement>('.mini-grid generic-card a'),
      );
      expect(links.map(a => a.getAttribute('href'))).toEqual([
        '/courses/c-1/market/goals',
        '/courses/c-1/market/chests',
      ]);
      expect(links.map(a => a.textContent?.trim())).toEqual(['Ver metas', 'Ver cofres']);
      for (const link of links) {
        expect(link.classList.contains('tpi-btn-secondary')).toBe(true);
      }
    });

    it('keeps the community teaser on its card when the only goal is already in the carousel (A17)', () => {
      goalsValue.set(GOAL);
      fixture.detectChanges();
      const [goalCard] = Array.from(element().querySelectorAll('.mini-grid generic-card'));
      expect(goalCard.querySelector('h3')?.textContent?.trim()).toBe('Meta por completarse');
      expect(goalCard.querySelector('generic-progress')).toBeNull();
    });
  });

  describe('background refresh', () => {
    function pollingPage(): ComponentFixture<MarketDashboardPageComponent> {
      const page = TestBed.createComponent(MarketDashboardPageComponent);
      page.componentRef.setInput('courseId', 'c-1');
      page.detectChanges();
      return page;
    }

    afterEach(() => vi.useRealTimers());

    it('reads auctions, goals, chests and storefront on every tick, and skips while any read is running', () => {
      vi.useFakeTimers();
      const page = pollingPage();
      reloadAuctions.mockClear();
      reloadGoals.mockClear();
      reloadChests.mockClear();
      reloadStorefront.mockClear();

      vi.advanceTimersByTime(MARKET_LIST_POLL_MS);
      expect(reloadAuctions).toHaveBeenCalledTimes(1);
      expect(reloadGoals).toHaveBeenCalledTimes(1);
      expect(reloadChests).toHaveBeenCalledTimes(1);
      expect(reloadStorefront).toHaveBeenCalledTimes(1);

      // Busy while any is loading (e.g. auctionsLoading)
      auctionsLoading.set(true);
      page.detectChanges();
      vi.advanceTimersByTime(MARKET_LIST_POLL_MS);
      expect(reloadAuctions).toHaveBeenCalledTimes(1);
      expect(reloadGoals).toHaveBeenCalledTimes(1);
      expect(reloadChests).toHaveBeenCalledTimes(1);
      expect(reloadStorefront).toHaveBeenCalledTimes(1);

      auctionsLoading.set(false);
      page.detectChanges();
      vi.advanceTimersByTime(MARKET_LIST_POLL_MS);
      expect(reloadAuctions).toHaveBeenCalledTimes(2);
      expect(reloadGoals).toHaveBeenCalledTimes(2);
      expect(reloadChests).toHaveBeenCalledTimes(2);
      expect(reloadStorefront).toHaveBeenCalledTimes(2);
    });

    const loadingAnnouncements = (): number =>
      Array.from(element().querySelectorAll('.tpi-sr-only[role="status"]')).filter(
        node => node.textContent?.trim() === 'Cargando…',
      ).length;
    const setAllLoading = (value: boolean): void => {
      for (const flag of [auctionsLoading, goalsLoading, chestsLoading, storefrontLoading]) {
        flag.set(value);
      }
    };

    it('keeps the slides and announces nothing while a background read runs', () => {
      auctionsValue.set([AUCTION]);
      storefrontValue.set(OFFER_PAGE);
      goalsValue.set(GOAL);
      chestsValue.set(CHESTS);
      fixture.detectChanges();
      expect(count()).toBe('1 / 4');

      setAllLoading(true);
      fixture.detectChanges();

      expect(count()).toBe('1 / 4');
      expect(text('.hero h2')).toBe('Escudo raro');
      expect(loadingAnnouncements()).toBe(0);
    });

    it('keeps the empty state, without a skeleton or teaser slides, while a background read runs', () => {
      auctionsValue.set([]);
      storefrontValue.set({ content: [] });
      goalsValue.set({ content: [] } as unknown as GoalPageResponse);
      chestsValue.set([]);
      fixture.detectChanges();
      expect(element().querySelector('.hero-carousel generic-empty-state')).not.toBeNull();

      setAllLoading(true);
      fixture.detectChanges();

      expect(element().querySelector('.hero')).toBeNull();
      expect(element().querySelector('.hero-carousel generic-skeleton')).toBeNull();
      expect(element().querySelector('.hero-carousel generic-empty-state')).not.toBeNull();
      expect(loadingAnnouncements()).toBe(0);
    });
  });
});
