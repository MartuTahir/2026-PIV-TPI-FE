import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { NEVER, Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GenericToast, ToastService as UiToastService } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { FakeI18nPort } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import {
<<<<<<< HEAD
  AuctionBidAttemptStatus,
=======
>>>>>>> origin/develop
  AuctionOwnBidResponse,
  StudentAuctionItem,
  AuctionBidStatus,
} from '../../data-access/course-auctions-student.models';
import { fakeHttpResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { StudentAuctionCardComponent } from '../../ui/student-auction-card/student-auction-card.component';
import {
  CourseAuctionsStudentPageComponent,
  isAuctionClosed,
} from './course-auctions-student-page.component';

describe('CourseAuctionsStudentPageComponent', () => {
  let fixture: ComponentFixture<CourseAuctionsStudentPageComponent>;

  const mockAuctions: StudentAuctionItem[] = [
    {
      id: 'auc-1',
      status: 'OPEN',
      mode: 'VISIBLE',
      startsAt: '2026-10-24T10:00:00Z',
      endsAt: '2026-10-25T18:00:00Z',
      bestBid: 45,
      inFinalPhase: false,
      baseAmount: 10,
      minIncrement: 5,
      lot: {
        templateId: 'shield-epic',
        itemType: 'SHIELD',
        name: 'Escudo Dorado',
        description: 'Protege contra fallos.',
      },
    },
    {
      id: 'auc-2',
      status: 'OPEN',
      mode: 'BLIND',
      startsAt: '2026-10-24T10:00:00Z',
      endsAt: '2026-10-25T20:00:00Z',
      bestBid: null,
      inFinalPhase: null,
      baseAmount: 20,
      minIncrement: null,
      lot: {
        templateId: 'boost-xp',
        itemType: 'BOOST_XP',
        name: 'Potenciador XP',
        description: 'Multiplica la experiencia.',
      },
    },
  ];

  // Throws on value() while in error, like the real httpResource.
  const auctionsResource = fakeHttpResource<StudentAuctionItem[] | undefined>(mockAuctions);
  const auctionsSignal = auctionsResource.value;

  let mockOwnBids: Record<
    string,
    { bidId: number; auctionId: string; amount: number; status: AuctionBidStatus }
  > = {
    'auc-1': { bidId: 1, auctionId: 'auc-1', amount: 45, status: 'ACTIVE' },
  };

  const mockAuctionService = {
    openAuctions: (): typeof auctionsResource => auctionsResource,
    getOwnBid: (): Observable<AuctionOwnBidResponse | null> =>
      of({
        bidId: 1,
        auctionId: 'auc-1',
        amount: 45,
        status: 'ACTIVE',
        createdAt: '2026-10-24T12:00:00Z',
      }),
    fetchOwnBids: (): Observable<{
      bids: Record<
        string,
        { bidId: number; auctionId: string; amount: number; status: AuctionBidStatus }
      >;
      hasErrors: boolean;
    }> =>
      of({
        bids: { ...mockOwnBids },
        hasErrors: false,
      }),
<<<<<<< HEAD
    placeBid: (): Observable<{ attemptId: number; status: AuctionBidAttemptStatus }> =>
      of({ attemptId: 10, status: 'PENDING' as const }),
    withdrawBid: (): Observable<{ bidId: number; status: 'WITHDRAWN' }> =>
      of({ bidId: 1, status: 'WITHDRAWN' as const }),
=======
>>>>>>> origin/develop
  };

  const mockContext = {
    courseName: (): ReturnType<typeof signal<string>> => signal('Programación IV'),
    canSeeOwnInventory: signal(true),
  };

  let wallet: { available: number; reserved: number } | undefined;
  const mockHeaderData = {
    accountErrorOf: (): boolean => false,
    accountOf: (): undefined => undefined,
    accountLoadingOf: (): boolean => false,
    walletOf: (): { available: number; reserved: number } | undefined => wallet,
    reloadAccount: vi.fn(),
    refreshOpenAccount: vi.fn(),
    courses: signal([]),
    assigned: { isLoading: signal(false) },
    openAccount: (): void => {
      /* noop */
    },
  };

  const mockToast = {
    show: vi.fn((): string => 'id-0'),
    success: vi.fn((): string => 'id-1'),
    info: vi.fn((): string => 'id-2'),
    error: vi.fn((): string => 'id-3'),
  };

  beforeEach(async () => {
    mockToast.show.mockClear();
    mockToast.success.mockClear();
    mockToast.info.mockClear();
    mockToast.error.mockClear();
    mockHeaderData.reloadAccount.mockClear();
    auctionsResource.reload.mockClear();
    wallet = { available: 200, reserved: 45 };
    auctionsSignal.set(mockAuctions);
    auctionsResource.isLoading.set(false);
    auctionsResource.error.set(undefined);
    mockOwnBids = {
      'auc-1': { bidId: 1, auctionId: 'auc-1', amount: 45, status: 'ACTIVE' },
    };
    await TestBed.configureTestingModule({
      imports: [CourseAuctionsStudentPageComponent],
      providers: [
        provideRouter([]),
        { provide: I18nPort, useValue: new FakeI18nPort() },
        { provide: CourseAuctionsStudentService, useValue: mockAuctionService },
        { provide: CourseMarketContextService, useValue: mockContext },
        { provide: MarketHeaderDataService, useValue: mockHeaderData },
        { provide: ToastService, useValue: mockToast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseAuctionsStudentPageComponent);
    fixture.componentRef.setInput('courseId', 'course-prog4');
    fixture.detectChanges();
  });

  it('renders page title and filter controls', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('marketplace.studentAuctions.title');
    // The scope and mode filters live in the frame's filters popover.
    expect(el.textContent).toContain('marketplace.professor.nav.filters');
    expect(el.querySelector('generic-search-field')).toBeTruthy();
  });

  it('renders auction cards for open auctions', () => {
    const el = fixture.nativeElement as HTMLElement;
    const cards = el.querySelectorAll('app-student-auction-card');
    expect(cards.length).toBe(2);
  });

  describe('empty state', () => {
    interface EmptyStatePage {
      setViewMode: (mode: 'cards' | 'list') => void;
      setSearch: (value: string) => void;
      setMode: (mode: string) => void;
    }
    const pageOf = (): EmptyStatePage => fixture.componentInstance as unknown as EmptyStatePage;
    const textOf = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

    afterEach(() => pageOf().setViewMode('cards'));

    it.each(['cards', 'list'] as const)('says the course has no auctions yet (%s view)', view => {
      auctionsSignal.set([]);
      pageOf().setViewMode(view);
      fixture.detectChanges();

      expect(textOf()).toContain('marketplace.studentAuctions.emptyTitle');
      expect(textOf()).not.toContain('marketplace.studentAuctions.noResults');
    });

    it.each(['cards', 'list'] as const)(
      'keeps the filters message when the search hides every auction (%s view)',
      view => {
        pageOf().setViewMode(view);
        pageOf().setSearch('sin coincidencias');
        fixture.detectChanges();

        expect(textOf()).toContain('marketplace.studentAuctions.noResults');
        expect(textOf()).not.toContain('marketplace.studentAuctions.emptyTitle');
      },
    );

    it('keeps the filters message when the mode filter hides every auction', () => {
      auctionsSignal.set([mockAuctions[0]]); // only a VISIBLE auction
      pageOf().setViewMode('cards');
      pageOf().setMode('BLIND');
      fixture.detectChanges();

      expect(textOf()).toContain('marketplace.studentAuctions.noResults');
      expect(textOf()).not.toContain('marketplace.studentAuctions.emptyTitle');
    });
  });

  it('correctly identifies closed auctions', () => {
    const openItem: StudentAuctionItem = {
      id: 'open-1',
      status: 'OPEN',
      mode: 'VISIBLE',
      endsAt: '2099-01-01T00:00:00Z',
    };
    expect(isAuctionClosed(openItem, Date.now())).toBe(false);

    const pastItem: StudentAuctionItem = {
      id: 'past-1',
      status: 'OPEN',
      mode: 'VISIBLE',
      endsAt: '2020-01-01T00:00:00Z',
    };
    expect(isAuctionClosed(pastItem, Date.now())).toBe(true);

    const cancelledItem: StudentAuctionItem = {
      id: 'cancel-1',
      status: 'CANCELLED',
      mode: 'VISIBLE',
      endsAt: '2099-01-01T00:00:00Z',
    };
    expect(isAuctionClosed(cancelledItem, Date.now())).toBe(true);
  });

  it('orders auctions with own bids first alphabetically, followed by other open auctions, and closed auctions last', () => {
    const comp = fixture.componentInstance;
    const auctionsSignal = mockAuctionService.openAuctions().value;

    const list: StudentAuctionItem[] = [
      {
        id: 'closed-item',
        status: 'OPEN',
        mode: 'VISIBLE',
        endsAt: '2020-01-01T00:00:00Z',
        lot: { name: 'A-Poción Pasada', itemType: 'LIFE', templateId: 't-1' },
      },
      {
        id: 'open-no-bid',
        status: 'OPEN',
        mode: 'VISIBLE',
        endsAt: '2099-01-01T00:00:00Z',
        lot: { name: 'Espada Luminosa', itemType: 'SHIELD', templateId: 't-2' },
      },
      {
        id: 'bid-z',
        status: 'OPEN',
        mode: 'VISIBLE',
        endsAt: '2099-01-01T00:00:00Z',
        lot: { name: 'Zafiro Mágico', itemType: 'BOOST_XP', templateId: 't-3' },
      },
      {
        id: 'bid-a',
        status: 'OPEN',
        mode: 'VISIBLE',
        endsAt: '2099-01-01T00:00:00Z',
        lot: { name: 'Armadura Antigua', itemType: 'SHIELD', templateId: 't-4' },
      },
    ];

    mockOwnBids = {
      'bid-z': { bidId: 2, auctionId: 'bid-z', amount: 100, status: 'ACTIVE' },
      'bid-a': { bidId: 3, auctionId: 'bid-a', amount: 50, status: 'ACTIVE' },
    };
    auctionsSignal.set(list);
    fixture.detectChanges();

    const target = comp as unknown as {
      shown: () => StudentAuctionItem[];
    };
    const shown = target.shown();
    expect(shown.map(a => a.id)).toEqual(['bid-a', 'bid-z', 'open-no-bid', 'closed-item']);
  });

  it('sums the coins held by own bids, an outbid one included, but not a hold still requested nor a settled win', () => {
    mockOwnBids = {
      'won-closed': { bidId: 4, auctionId: 'won-closed', amount: 80, status: 'WINNING' },
      'open-no-bid': { bidId: 1, auctionId: 'open-no-bid', amount: 100, status: 'ACTIVE' },
      'bid-z': { bidId: 2, auctionId: 'bid-z', amount: 50, status: 'OUTBID' },
      'bid-a': { bidId: 3, auctionId: 'bid-a', amount: 30, status: 'HOLD_REQUESTED' },
    };
    auctionsSignal.set(
      ['open-no-bid', 'bid-z', 'bid-a', 'won-closed'].map(id => ({
        id,
        status: 'OPEN',
        mode: 'VISIBLE',
        endsAt: '2099-01-01T00:00:00Z',
        lot: { name: id, itemType: 'SHIELD', templateId: 't-' + id },
      })),
    );
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as { reservedInBids: () => number };
    expect(comp.reservedInBids()).toBe(150);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.stat-chip.active'),
    ).not.toBeNull();
  });

  it('keeps the auctions and the bids count on screen while the auctions reload after a bid', () => {
    const el = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { myBidsCount: () => number };
    expect(comp.myBidsCount()).toBe(1);

    auctionsResource.isLoading.set(true);
    fixture.detectChanges();
    expect(el.querySelector('generic-skeleton')).toBeNull();
    expect(el.querySelectorAll('app-student-auction-card').length).toBe(2);
    expect(
      el
        .querySelector('section.results[aria-labelledby="auctions-count"]')
        ?.getAttribute('aria-busy'),
    ).toBe('true');

    // The new list arrives; its own bids are still on their way.
    const pending = vi.spyOn(mockAuctionService, 'fetchOwnBids').mockReturnValue(NEVER);
    auctionsSignal.set([...mockAuctions]);
    auctionsResource.isLoading.set(false);
    fixture.detectChanges();
    expect(comp.myBidsCount()).toBe(1);
    pending.mockRestore();
  });

  it('hands each card its course, the page clock and the own bid of its auction', () => {
    const cards = fixture.debugElement
      .queryAll(By.directive(StudentAuctionCardComponent))
      .map(card => card.componentInstance as StudentAuctionCardComponent);

    expect(cards.map(card => card.courseId())).toEqual(['course-prog4', 'course-prog4']);
    expect(cards.map(card => card.myBid())).toEqual([45, undefined]);
    expect(cards.every(card => card.now() > 0)).toBe(true);
  });

  it('shows the key of the stage colours above the results, in order', () => {
    const items = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.legend .legend-item'),
    );

    expect(items.map(item => item.getAttribute('data-stage'))).toEqual([
      'green',
      'yellow',
      'red',
      'bordo',
      'closed',
    ]);
    expect(items[0]?.textContent).toContain('marketplace.studentAuctions.legend.green');
  });

  it('draws the auctions as horizontal rows in the list view', () => {
    (fixture.componentInstance as unknown as { setViewMode: (mode: string) => void }).setViewMode(
      'list',
    );
    fixture.detectChanges();

    const rows = fixture.debugElement
      .queryAll(By.directive(StudentAuctionCardComponent))
      .map(card => (card.componentInstance as StudentAuctionCardComponent).layout());
    expect(rows).toEqual(['row', 'row']);
    expect((fixture.nativeElement as HTMLElement).querySelector('.list-head')).toBeNull();
    localStorage.removeItem('tpi.view.marketplace.auctions-student');
  });

  it('shows the error state when the auctions fail to load', () => {
    auctionsResource.error.set(new Error('market down'));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-error-state')).not.toBeNull();
    expect(el.querySelector('app-student-auction-card')).toBeNull();
  });

  it('fills the viewport height with market-fixed-viewport layout without a reserve callout in the aside', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.getAttribute('data-market-viewport')).toBe('');
    const page = el.querySelector('.auctions-page');
    expect(page).toBeTruthy();
    expect(page?.hasAttribute('fitfill')).toBe(true);

    const callout = el.querySelector('aside.filters generic-callout');
    expect(callout).toBeNull();
  });

  it('shows the coin reservation notice once on page entry as a 10s info toast and does not re-show on filter or view changes', () => {
    expect(mockToast.show).toHaveBeenCalledTimes(1);
    expect(mockToast.show).toHaveBeenCalledWith(
      'info',
      'marketplace.studentAuctions.reservedTitle',
      'marketplace.studentAuctions.reservedNote',
      10_000,
    );

    const target = fixture.componentInstance as unknown as {
      setScope: (scope: string) => void;
      setMode: (mode: string) => void;
      setSearch: (val: string) => void;
      setViewMode: (mode: 'cards' | 'list') => void;
      clearFilters: () => void;
    };

    target.setScope('MINE');
    target.setMode('VISIBLE');
    target.setSearch('Escudo');
    target.setViewMode('list');
    target.clearFilters();
    fixture.detectChanges();

    expect(mockToast.show).toHaveBeenCalledTimes(1);
  });

  it('auto-dismisses the reserve toast after 10 seconds, pauses on hover/focus, and allows user dismissal', () => {
    vi.useFakeTimers();
    try {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [CourseAuctionsStudentPageComponent, GenericToast],
        providers: [
          provideRouter([]),
          { provide: I18nPort, useValue: new FakeI18nPort() },
          { provide: CourseAuctionsStudentService, useValue: mockAuctionService },
          { provide: CourseMarketContextService, useValue: mockContext },
          { provide: MarketHeaderDataService, useValue: mockHeaderData },
          ToastService,
          UiToastService,
        ],
      });

      const toastFixture = TestBed.createComponent(GenericToast);
      const pageFixture = TestBed.createComponent(CourseAuctionsStudentPageComponent);
      pageFixture.componentRef.setInput('courseId', 'course-prog4');
      pageFixture.detectChanges();
      toastFixture.detectChanges();

      const uiToast = TestBed.inject(UiToastService);
      expect(uiToast.toasts().length).toBe(1);
      expect(uiToast.toasts()[0].tone).toBe('info');
      expect(uiToast.toasts()[0].duration).toBe(10_000);
      expect(uiToast.toasts()[0].message).toBe(
        'marketplace.studentAuctions.reservedTitle. marketplace.studentAuctions.reservedNote',
      );

      // Advance 6 seconds: still visible
      vi.advanceTimersByTime(6_000);
      expect(uiToast.toasts().length).toBe(1);

      const toastHost = toastFixture.nativeElement as HTMLElement;

      // Pause on hover (WCAG 2.2.1): timer should not expire while hovered
      const region = toastHost.querySelector<HTMLElement>('.tpi-toast-container')!;
      region.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(10_000);
      expect(uiToast.toasts().length).toBe(1);

      // Resume on mouseleave: remaining ~4 seconds should auto-dismiss it
      region.dispatchEvent(new MouseEvent('mouseleave'));
      vi.advanceTimersByTime(4_000);
      expect(uiToast.toasts().length).toBe(0);

      // Re-create page to verify manual dismissal via the close button
      const secondPage = TestBed.createComponent(CourseAuctionsStudentPageComponent);
      secondPage.componentRef.setInput('courseId', 'course-prog4');
      secondPage.detectChanges();
      toastFixture.detectChanges();
      expect(uiToast.toasts().length).toBe(1);

      const closeBtn = toastHost.querySelector<HTMLButtonElement>('.tpi-toast button.close')!;
      expect(closeBtn).toBeTruthy();
      closeBtn.click();
      toastFixture.detectChanges();
      expect(uiToast.toasts().length).toBe(0);

      secondPage.destroy();
      toastFixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('triggers headerData.reloadAccount() when a bid stays PENDING for longer than 6s and then confirms', () => {
    vi.useFakeTimers();
    try {
      let callCount = 0;
      vi.spyOn(mockAuctionService, 'getOwnBid').mockImplementation(() => {
        callCount++;
        // First 5 polls (at 800ms, 1800ms, 2800ms, 4800ms, 6800ms) return PENDING (HOLD_REQUESTED).
        // On 6th poll (at 9800ms, well past 6s), it returns confirmed ACTIVE.
        if (callCount < 6) {
          return of({
            bidId: 1,
            auctionId: 'auc-1',
            amount: 50,
            status: 'HOLD_REQUESTED' as const,
            createdAt: '2026-10-24T12:00:00Z',
          });
        }
        return of({
          bidId: 1,
          auctionId: 'auc-1',
          amount: 50,
          status: 'ACTIVE' as const,
          createdAt: '2026-10-24T12:00:00Z',
        });
      });

      const card = fixture.debugElement.query(By.directive(StudentAuctionCardComponent));
      card.triggerEventHandler('bid', 50);

      // Initial placeBid call: info toast shown, reloadAccount NOT yet called
      expect(mockToast.info).toHaveBeenCalledWith(
        'marketplace.studentAuctions.bidPendingTitle',
        'marketplace.studentAuctions.bidPendingDetail',
      );
      expect(mockHeaderData.reloadAccount).not.toHaveBeenCalled();

      // Advance through 6.5s (poll 1 at 800ms, poll 2 at 1800ms, poll 3 at 2800ms, poll 4 at 4800ms)
      // At 6.5s, 4 polls occurred, bid is still pending, reloadAccount must NOT have been called.
      vi.advanceTimersByTime(6500);
      expect(callCount).toBe(4);
      expect(mockHeaderData.reloadAccount).not.toHaveBeenCalled();

      // At 6.8s (poll 5), still pending:
      vi.advanceTimersByTime(300);
      expect(callCount).toBe(5);
      expect(mockHeaderData.reloadAccount).not.toHaveBeenCalled();

      // Next poll interval is 3000ms (at 9.8s). Advance 3000ms:
      vi.advanceTimersByTime(3000);
      expect(callCount).toBe(6);

      // Now confirmed! reloadAccount and auctionsResource.reload must be called
      expect(mockHeaderData.reloadAccount).toHaveBeenCalledTimes(1);
      expect(auctionsResource.reload).toHaveBeenCalledTimes(1);
      expect(mockToast.success).toHaveBeenCalledWith(
        'marketplace.studentAuctions.bidSuccessTitle',
        'marketplace.studentAuctions.bidSuccessDetail',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops polling and gives up after the polling window (~30s) when bid remains PENDING', () => {
    vi.useFakeTimers();
    try {
      const getOwnBidSpy = vi.spyOn(mockAuctionService, 'getOwnBid').mockReturnValue(
        of({
          bidId: 1,
          auctionId: 'auc-1',
          amount: 50,
          status: 'HOLD_REQUESTED' as const,
          createdAt: '2026-10-24T12:00:00Z',
        }),
      );

      const card = fixture.debugElement.query(By.directive(StudentAuctionCardComponent));
      card.triggerEventHandler('bid', 50);

      expect(mockHeaderData.reloadAccount).not.toHaveBeenCalled();

      // Advance through the entire ~30s window (29,800ms)
      vi.advanceTimersByTime(30_000);

      // It should have given up and called reloadAccount & info toast
      expect(mockToast.info).toHaveBeenCalledWith(
        'marketplace.studentAuctions.bidPendingHoldTitle',
        'marketplace.studentAuctions.bidPendingHoldDetail',
      );
      expect(mockHeaderData.reloadAccount).toHaveBeenCalledTimes(1);

      const callsAfterWindow = getOwnBidSpy.mock.calls.length;
      expect(callsAfterWindow).toBe(10); // initial 800ms + 9 retries

      // Advancing further should NOT trigger any new polls
      vi.advanceTimersByTime(30_000);
      expect(getOwnBidSpy.mock.calls.length).toBe(callsAfterWindow);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reloads account and auctions when the first response has status REJECTED', () => {
    vi.spyOn(mockAuctionService, 'placeBid').mockReturnValueOnce(
      of({ attemptId: 10, status: 'REJECTED' as const }),
    );

    const card = fixture.debugElement.query(By.directive(StudentAuctionCardComponent));
    card.triggerEventHandler('bid', 50);

    expect(mockToast.error).toHaveBeenCalledWith(
      'marketplace.studentAuctions.bidErrorTitle',
      'marketplace.studentAuctions.bidErrorDetail',
    );
    expect(mockHeaderData.reloadAccount).toHaveBeenCalledTimes(1);
    expect(auctionsResource.reload).toHaveBeenCalledTimes(1);
  });

  it('stops pending poll timer and avoids firing requests when component is destroyed', () => {
    vi.useFakeTimers();
    try {
      const getOwnBidSpy = vi.spyOn(mockAuctionService, 'getOwnBid').mockReturnValue(
        of({
          bidId: 1,
          auctionId: 'auc-1',
          amount: 50,
          status: 'HOLD_REQUESTED' as const,
          createdAt: '2026-10-24T12:00:00Z',
        }),
      );

      const card = fixture.debugElement.query(By.directive(StudentAuctionCardComponent));
      card.triggerEventHandler('bid', 50);

      // Advance to 800ms: poll 1 executes
      vi.advanceTimersByTime(800);
      expect(getOwnBidSpy).toHaveBeenCalledTimes(1);

      // Now a timer is scheduled for 1000ms later (at 1800ms).
      // Advance to 1200ms (timer is pending)
      vi.advanceTimersByTime(400);

      // Destroy the fixture
      fixture.destroy();

      // Advance time by 30 seconds
      vi.advanceTimersByTime(30_000);

      // No additional poll should have fired
      expect(getOwnBidSpy).toHaveBeenCalledTimes(1);
      expect(mockHeaderData.reloadAccount).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('isAuctionClosed with an end sent without offset', () => {
  const auction = (endsAt: string): StudentAuctionItem => ({
    id: 'a',
    status: 'OPEN',
    mode: 'VISIBLE',
    endsAt,
  });
  const now = Date.parse('2026-11-07T04:00:00Z');

  it('reads the end as UTC: closed once it passed in UTC, though not yet in Argentina', () => {
    // 02:42Z is 23:42 in Argentina the day before, 04:00Z is 01:00 there.
    expect(isAuctionClosed(auction('2026-11-07T02:42:26'), now)).toBe(true);
  });

  it('stays open before the UTC end', () => {
    expect(isAuctionClosed(auction('2026-11-07T05:00:00'), now)).toBe(false);
  });

  it('answers the same with an explicit offset', () => {
    expect(isAuctionClosed(auction('2026-11-07T02:42:26Z'), now)).toBe(true);
    expect(isAuctionClosed(auction('2026-11-07T05:00:00Z'), now)).toBe(false);
  });
});
