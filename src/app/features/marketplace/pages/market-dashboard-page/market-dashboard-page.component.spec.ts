import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { MarketSectionCardComponent } from '../../ui/market-section-card/market-section-card.component';
import { MarketResourcesBarComponent } from '../../ui/market-resources-bar/market-resources-bar.component';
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
  /** Per-service state of the three featured reads, so one card can fail while the others load. */
  const auctionsError = signal<unknown>(undefined);
  const goalsError = signal<unknown>(undefined);
  const chestsError = signal<unknown>(undefined);
  const auctionsLoading = signal(false);
  const goalsLoading = signal(false);
  const chestsLoading = signal(false);
  const reloadAuctions = vi.fn();
  const reloadGoals = vi.fn();
  const reloadChests = vi.fn();
  const goalsQuery = vi.fn();
  const feed = <T>(
    value: () => T,
    error: () => unknown,
    isLoading: () => boolean,
    reload: () => void,
  ): { value: () => T; error: () => unknown; isLoading: () => boolean; reload: () => void } => ({
    value,
    error,
    isLoading,
    reload,
  });
  const setFeaturedError = (value: unknown): void => {
    auctionsError.set(value);
    goalsError.set(value);
    chestsError.set(value);
  };
  const setFeaturedLoading = (value: boolean): void => {
    auctionsLoading.set(value);
    goalsLoading.set(value);
    chestsLoading.set(value);
  };

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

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
    setFeaturedError(undefined);
    setFeaturedLoading(false);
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
  });

  it('counts owned instances, excludes consumed items and uses the account life limit', () => {
    accountValue.set({ availableBalance: 75, currentLives: 2, maxLives: 8 } as BackendAccountState);
    inventoryValue.set({
      items: [
        {
          itemInstanceId: 's1',
          itemType: 'SHIELD',
          itemName: 'Escudo',
          status: 'EQUIPPED',
          createdDatetime: '',
        },
        {
          itemInstanceId: 's2',
          itemType: 'SHIELD',
          itemName: 'Escudo',
          status: 'RESERVED',
          createdDatetime: '',
        },
        {
          itemInstanceId: 's3',
          itemType: 'SHIELD',
          itemName: 'Escudo',
          status: 'CONSUMED',
          createdDatetime: '',
        },
        {
          itemInstanceId: 'b1',
          itemType: 'BOOST_XP',
          itemName: 'Impulso',
          status: 'AVAILABLE',
          createdDatetime: '',
        },
      ],
    });
    fixture.detectChanges();
    const stats = fixture.debugElement.query(By.directive(MarketResourcesBarComponent))
      .componentInstance as MarketResourcesBarComponent;
    expect([stats.lives(), stats.shields(), stats.items()]).toEqual([2, 2, 3]);
    expect(stats.maxLives()).toBe(8);
  });

  it('shows loading and failure instead of invented resource counts, and retries both reads', () => {
    loading.set(true);
    fixture.detectChanges();
    expect(element().querySelector('generic-skeleton')).not.toBeNull();
    expect(element().querySelector('app-market-resources-bar')).toBeNull();
    loading.set(false);
    error.set(new Error('offline'));
    fixture.detectChanges();
    expect(element().querySelector('app-market-resources-bar')).toBeNull();
    element().querySelector<HTMLButtonElement>('generic-empty-state button')!.click();
    expect(reloadAccount).toHaveBeenCalledOnce();
    expect(reloadInventory).toHaveBeenCalledOnce();
  });

  it('refreshes Accounting after a purchase settles', () => {
    const catalog = fixture.debugElement.query(By.directive(CatalogStub))
      .componentInstance as CatalogStub;
    catalog.resourcesChanged.emit();
    expect(reloadAccount).toHaveBeenCalledOnce();
    expect(reloadInventory).toHaveBeenCalledOnce();
  });

  it('draws the preview layout: the shop beside the three section side cards', () => {
    const dashboard = element().querySelector('.dashboard');
    expect(dashboard?.children.length).toBe(4);
    expect(dashboard?.children[0].classList.contains('shop-widget')).toBe(true);
    const cards = Array.from(element().querySelectorAll('app-market-section-card'));
    expect(cards.map(card => card.querySelector('h2')?.textContent?.trim())).toEqual([
      'Subasta por cerrar',
      'Meta por completarse',
      'Cofre destacado',
    ]);
    for (const card of cards) {
      expect(card.querySelector('.soon generic-icon')).not.toBeNull();
      expect(card.querySelector('.soon p')?.textContent?.trim()).not.toBe('');
    }
  });

  it('links the three section cards to their screens', () => {
    const [auction, goals, chest] = Array.from(
      element().querySelectorAll('app-market-section-card'),
    );
    const goalsLink = goals.querySelector('a');
    expect(goalsLink?.getAttribute('href')).toBe('/courses/c-1/market/goals');
    expect(goalsLink?.textContent?.trim()).toBe('Ver metas');
    expect(goalsLink?.classList.contains('tpi-btn-primary')).toBe(true);
    expect(goals.querySelector('generic-badge')).toBeNull();

    const auctionLink = auction.querySelector('a');
    expect(auctionLink?.getAttribute('href')).toBe('/courses/c-1/market/auctions');
    expect(auctionLink?.textContent?.trim()).toBe('Ver subastas');
    expect(auctionLink?.classList.contains('tpi-btn-secondary')).toBe(true);
    expect(auction.querySelector('generic-badge')).toBeNull();

    const chestLink = chest.querySelector('a');
    expect(chestLink?.getAttribute('href')).toBe('/courses/c-1/market/chests');
    expect(chestLink?.textContent?.trim()).toBe('Ver cofres');
    expect(chestLink?.classList.contains('tpi-btn-secondary')).toBe(true);
    expect(chest.querySelector('generic-badge')).toBeNull();
  });

  it('highlights the real auction, goal and chest of the course', () => {
    auctionsValue.set([
      { id: 'late', status: 'OPEN', endsAt: '2099-02-01T12:00:00', lot: { name: 'Tarde' } },
      {
        id: 'soon',
        status: 'OPEN',
        endsAt: '2099-01-01T12:00:00',
        bestBid: 120,
        lot: { name: 'Escudo raro', itemType: 'SHIELD' },
      },
      { id: 'gone', status: 'OPEN', endsAt: '2020-01-01T12:00:00', lot: { name: 'Vencida' } },
    ] as StudentAuctionItem[]);
    goalsValue.set({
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
    } as GoalPageResponse);
    chestsValue.set([
      { chestId: 1, name: 'Cofre caro', coinPrice: 300 },
      { chestId: 2, name: 'Cofre barato', coinPrice: 50 },
    ] as ChestStudentView[]);
    fixture.detectChanges();

    const [auction, goals, chest] = Array.from(
      element().querySelectorAll('app-market-section-card'),
    );
    const facts = (card: Element): string[] =>
      Array.from(card.querySelectorAll('.featured-facts li')).map(
        li => li.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      );
    expect(auction.querySelector('.featured-name')?.textContent?.trim()).toBe('Escudo raro');
    expect(auction.querySelector('.soon generic-item-icon')).not.toBeNull();
    expect(facts(auction)[0]).toBe('Oferta actual: 120');
    expect(facts(auction)[1]).toContain('Cierra el');
    expect(goals.querySelector('.featured-name')?.textContent?.trim()).toBe('Meta cercana');
    expect(goals.querySelector('generic-progress')).not.toBeNull();
    expect(facts(goals)[0]).toBe('800 de 1.000 (80%)');
    expect(facts(goals)[1]).toContain('Cierra el');
    expect(chest.querySelector('.featured-name')?.textContent?.trim()).toBe('Cofre barato');
    expect(chest.querySelector('.soon generic-item-icon')).not.toBeNull();
    expect(facts(chest)).toEqual(['50']);
  });

  it('asks for the single open goal closest to its target, sorted by the server', () => {
    expect(goalsQuery()).toEqual({ page: 0, size: 1, statuses: ['OPEN'], sort: 'PROGRESS' });
  });

  it('teases when the goal list is empty or its first goal is not open', () => {
    const [, goals] = Array.from(element().querySelectorAll('app-market-section-card'));
    goalsValue.set({ content: [] } as unknown as GoalPageResponse);
    fixture.detectChanges();
    expect(goals.querySelector('.featured-name')).toBeNull();

    goalsValue.set({
      content: [
        {
          goalId: 4,
          title: 'Meta cerrada',
          status: 'CLOSED',
          benefitType: 'ITEM',
          progressPercent: 100,
          confirmedAmount: 1000,
          targetAmount: 1000,
          closesAt: '2099-03-01T12:00:00',
        },
      ],
    } as unknown as GoalPageResponse);
    fixture.detectChanges();
    expect(goals.querySelector('.featured-name')).toBeNull();
    expect(goals.querySelector('.soon p')?.textContent).toContain('Juntá monedas');
  });

  it('keeps the same featured item across clock ticks so the card layout is not reset', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2099-01-01T10:00:00Z'));
      const live = TestBed.createComponent(MarketDashboardPageComponent);
      live.componentRef.setInput('courseId', 'c-1');
      auctionsValue.set([
        { id: 'soon', status: 'OPEN', endsAt: '2099-01-01T12:00:00', lot: { name: 'Escudo' } },
      ] as StudentAuctionItem[]);
      goalsValue.set({
        content: [
          {
            goalId: 2,
            title: 'Meta cercana',
            status: 'OPEN',
            benefitType: 'ITEM',
            progressPercent: 80,
            confirmedAmount: 800,
            targetAmount: 1000,
            closesAt: '2099-01-01T12:00:00',
          },
        ],
      } as GoalPageResponse);
      live.detectChanges();
      const [auctionCard, goalCard] = live.debugElement
        .queryAll(By.directive(MarketSectionCardComponent))
        .map(card => card.componentInstance as MarketSectionCardComponent);
      const auctionItem = auctionCard.featured();
      const goalItem = goalCard.featured();
      expect(auctionItem).not.toBeNull();
      expect(goalItem).not.toBeNull();

      vi.advanceTimersByTime(30_000);
      live.detectChanges();
      expect(auctionCard.featured()).toBe(auctionItem);
      expect(goalCard.featured()).toBe(goalItem);

      // Crossing the deadline still switches both cards to their teaser.
      vi.advanceTimersByTime(2 * 3_600_000);
      live.detectChanges();
      expect(auctionCard.featured()).toBeNull();
      expect(goalCard.featured()).toBeNull();
      live.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('puts focus on the card after pressing retry, since the button goes away', () => {
    chestsError.set(new Error('offline'));
    fixture.detectChanges();

    const [, , chest] = Array.from(element().querySelectorAll('app-market-section-card'));
    chest.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    expect(document.activeElement).toBe(chest.querySelector('section'));
  });

  it('names an auction without a name or an item type with the unnamed label', () => {
    auctionsValue.set([
      { id: 'bare', status: 'OPEN', endsAt: '2099-01-01T12:00:00', lot: { templateId: 'tpl-1' } },
    ] as StudentAuctionItem[]);
    fixture.detectChanges();

    const [auction] = Array.from(element().querySelectorAll('app-market-section-card'));
    expect(auction.querySelector('.featured-name')?.textContent?.trim()).toBe('Lote sin nombre');
  });

  it('teases instead of featuring a goal whose deadline already passed', () => {
    goalsValue.set({
      content: [
        {
          goalId: 3,
          title: 'Meta vencida',
          status: 'OPEN',
          benefitType: 'ITEM',
          progressPercent: 90,
          confirmedAmount: 900,
          targetAmount: 1000,
          closesAt: '2020-01-01T12:00:00',
        },
      ],
    } as GoalPageResponse);
    fixture.detectChanges();

    const [, goals] = Array.from(element().querySelectorAll('app-market-section-card'));
    expect(goals.querySelector('.featured-name')).toBeNull();
    expect(goals.querySelector('.soon p')?.textContent).toContain('Juntá monedas');
  });

  it('drops an auction from its card once the clock passes its deadline', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2099-01-01T11:59:00Z'));
      const live = TestBed.createComponent(MarketDashboardPageComponent);
      live.componentRef.setInput('courseId', 'c-1');
      auctionsValue.set([
        { id: 'soon', status: 'OPEN', endsAt: '2099-01-01T12:00:00', lot: { name: 'Escudo' } },
      ] as StudentAuctionItem[]);
      live.detectChanges();
      const card = (): Element =>
        (live.nativeElement as HTMLElement).querySelector('app-market-section-card')!;
      expect(card().querySelector('.featured-name')?.textContent?.trim()).toBe('Escudo');

      vi.advanceTimersByTime(65_000);
      live.detectChanges();
      expect(card().querySelector('.featured-name')).toBeNull();
      expect(card().querySelector('.soon p')?.textContent).toContain('la vas a encontrar acá');
      live.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws a skeleton in each section card while its data loads, then the real content', () => {
    setFeaturedLoading(true);
    fixture.detectChanges();

    const cards = Array.from(element().querySelectorAll('app-market-section-card'));
    for (const card of cards) {
      expect(card.querySelectorAll('generic-skeleton').length).toBeGreaterThan(0);
      expect(card.querySelector('a')).toBeNull();
    }

    setFeaturedLoading(false);
    fixture.detectChanges();
    for (const card of cards) {
      expect(card.querySelector('generic-skeleton')).toBeNull();
      expect(card.querySelector('a')).not.toBeNull();
    }
  });

  it('keeps the general description when a section has nothing to highlight', () => {
    const [auction] = Array.from(element().querySelectorAll('app-market-section-card'));
    expect(element().querySelector('.featured-name')).toBeNull();
    expect(auction.querySelector('.soon p')?.textContent).toContain('la vas a encontrar acá');
  });

  it('says a section failed to load instead of showing its description', () => {
    chestsValue.set([{ chestId: 2, name: 'Cofre barato', coinPrice: 50 }] as ChestStudentView[]);
    setFeaturedError(new Error('offline'));
    fixture.detectChanges();

    expect(element().querySelector('.featured-name')).toBeNull();
    for (const card of Array.from(element().querySelectorAll('app-market-section-card'))) {
      expect(card.querySelector('[role="alert"] p')?.textContent).toContain('No pudimos cargar');
      expect(card.querySelector('a')).not.toBeNull();
    }
  });

  it('draws the featured chest with the icon the professor picked', () => {
    const chestArt = (chest: Partial<ChestStudentView>): string => {
      chestsValue.set([
        { chestId: 2, name: 'Cofre barato', coinPrice: 50, ...chest },
      ] as ChestStudentView[]);
      fixture.detectChanges();
      const cards = element().querySelectorAll('app-market-section-card');
      return cards[cards.length - 1].querySelector('generic-item-icon svg')?.innerHTML ?? '';
    };
    const classic = chestArt({});

    expect(classic).not.toBe('');
    expect(chestArt({ iconShape: 3 })).not.toBe(classic);
    expect(chestArt({ iconVariant: 'emerald' })).not.toBe(classic);
  });

  it('fails one card while the other two keep showing their data', () => {
    auctionsValue.set([
      { id: 'soon', status: 'OPEN', endsAt: '2099-01-01T12:00:00', lot: { name: 'Escudo raro' } },
    ] as StudentAuctionItem[]);
    chestsValue.set([{ chestId: 2, name: 'Cofre barato', coinPrice: 50 }] as ChestStudentView[]);
    goalsError.set(new Error('offline'));
    fixture.detectChanges();

    const [auction, goals, chest] = Array.from(
      element().querySelectorAll('app-market-section-card'),
    );
    expect(auction.querySelector('.featured-name')?.textContent?.trim()).toBe('Escudo raro');
    expect(auction.querySelector('[role="alert"]')).toBeNull();
    expect(goals.querySelector('[role="alert"]')?.textContent).toContain('No pudimos cargar');
    expect(chest.querySelector('.featured-name')?.textContent?.trim()).toBe('Cofre barato');
    expect(chest.querySelector('[role="alert"]')).toBeNull();
  });

  it('reloads only the failed section when its retry button is pressed', () => {
    chestsError.set(new Error('offline'));
    goalsError.set(new Error('offline'));
    fixture.detectChanges();

    const [, goals, chest] = Array.from(element().querySelectorAll('app-market-section-card'));
    chest.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    expect(reloadChests).toHaveBeenCalledOnce();
    expect(reloadGoals).not.toHaveBeenCalled();
    goals.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    expect(reloadGoals).toHaveBeenCalledOnce();
    expect(reloadAuctions).not.toHaveBeenCalled();
  });

  it('announces the loading once for the three cards', () => {
    setFeaturedLoading(true);
    fixture.detectChanges();

    expect(element().querySelectorAll('[role="status"]').length).toBe(1);
  });

  it('reads a zoneless auction deadline as UTC whatever the zone of the machine', () => {
    // The specs have no Node typings and the runner is Node: switching TZ here changes how its
    // `Date` reads zoneless strings, which the machine's own zone would otherwise hide.
    const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
      .process.env;
    const zone = env['TZ'];
    // UTC-3: read as browser time, a zoneless deadline would land three hours later than it is.
    env['TZ'] = 'America/Argentina/Buenos_Aires';
    try {
      expect(new Date().getTimezoneOffset()).toBe(180);
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2099-01-01T12:00:00Z'));
      const live = TestBed.createComponent(MarketDashboardPageComponent);
      live.componentRef.setInput('courseId', 'c-1');
      auctionsValue.set([
        // Closed an hour ago in UTC, but still "open" for two more hours if read as UTC-3.
        { id: 'closed', status: 'OPEN', endsAt: '2099-01-01T11:00:00', lot: { name: 'Cerrada' } },
        { id: 'open', status: 'OPEN', endsAt: '2099-01-01T13:00:00', lot: { name: 'Abierta' } },
      ] as StudentAuctionItem[]);
      live.detectChanges();

      const name = (live.nativeElement as HTMLElement).querySelector('.featured-name');
      expect(name?.textContent?.trim()).toBe('Abierta');
      live.destroy();
    } finally {
      vi.useRealTimers();
      if (zone === undefined) delete env['TZ'];
      else env['TZ'] = zone;
    }
  });

  it('never shows the template id for a whitespace-only lot name', () => {
    auctionsValue.set([
      {
        id: 'blank',
        status: 'OPEN',
        endsAt: '2099-01-01T12:00:00',
        lot: { name: '   ', templateId: 'tpl-1', itemType: 'SHIELD' },
      },
    ] as StudentAuctionItem[]);
    fixture.detectChanges();

    const [auction] = Array.from(element().querySelectorAll('app-market-section-card'));
    expect(auction.querySelector('.featured-name')?.textContent?.trim()).toBe('Escudo');
  });

  it('shows the resources bar with the lives, shields and items values', () => {
    accountValue.set({ availableBalance: 75, currentLives: 4, maxLives: 5 } as BackendAccountState);
    inventoryValue.set({ items: [] });
    fixture.detectChanges();
    const bar = element().querySelector('app-market-resources-bar');
    expect(bar?.querySelector('.lives')?.textContent?.replace(/\s+/g, '')).toBe('4/5');
    expect(bar?.querySelector('.shields')?.textContent?.trim()).toBe('0');
    expect(bar?.querySelector('.items')?.textContent?.trim()).toBe('0');
  });

  it('does not request a personal account or inventory for staff', () => {
    student.set(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.account()).toBeUndefined();
    expect(element().querySelector('.resources')).toBeNull();
  });

  it('replaces the purchase storefront with the catalog management entry for a professor', () => {
    student.set(false);
    manager.set(true);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(CatalogStub))).toBeNull();
    expect(element().querySelector('.resources')).toBeNull();
    const link = element().querySelector<HTMLAnchorElement>('.manage-widget a');
    expect(link?.getAttribute('href')).toBe('/marketplace/manage/c-1');
    expect(link?.textContent?.trim()).toBe('Gestionar vitrina');
  });

  it('keeps the storefront and offers no management entry to a student', () => {
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(CatalogStub))).not.toBeNull();
    expect(element().querySelector('.manage-widget')).toBeNull();
  });

  it('shows neither the storefront nor the management entry when the viewer may do neither', () => {
    student.set(false);
    manager.set(false);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(CatalogStub))).toBeNull();
    expect(element().querySelector('.manage-widget')).toBeNull();
    expect(element().querySelector('a[href^="/marketplace/manage"]')).toBeNull();
    expect(element().querySelector('.dashboard')?.classList.contains('no-shop')).toBe(true);
  });
});
