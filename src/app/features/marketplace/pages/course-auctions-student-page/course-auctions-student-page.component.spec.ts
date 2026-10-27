import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { NEVER, Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nPort } from '../../../../core/i18n';
import { FakeI18nPort } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { StudentAuctionItem } from '../../data-access/course-auctions-student.models';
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
    { bidId: number; auctionId: string; amount: number; status: 'ACTIVE' }
  > = {
    'auc-1': { bidId: 1, auctionId: 'auc-1', amount: 45, status: 'ACTIVE' },
  };

  const mockAuctionService = {
    openAuctions: (): typeof auctionsResource => auctionsResource,
    getOwnBid: (): Observable<{
      bidId: number;
      auctionId: string;
      amount: number;
      status: 'ACTIVE';
    } | null> => of({ bidId: 1, auctionId: 'auc-1', amount: 45, status: 'ACTIVE' as const }),
    fetchOwnBids: (): Observable<{
      bids: Record<string, { bidId: number; auctionId: string; amount: number; status: 'ACTIVE' }>;
      hasErrors: boolean;
    }> =>
      of({
        bids: { ...mockOwnBids },
        hasErrors: false,
      }),
    placeBid: (): Observable<{ attemptId: number; status: 'PENDING' }> =>
      of({ attemptId: 10, status: 'PENDING' as const }),
    withdrawBid: (): Observable<{ bidId: number; status: 'WITHDRAWN' }> =>
      of({ bidId: 1, status: 'WITHDRAWN' as const }),
  };

  const mockContext = {
    courseName: (): ReturnType<typeof signal<string>> => signal('Programación IV'),
    canSeeOwnInventory: signal(true),
  };

  let wallet: { available: number; reserved: number } | undefined;
  const mockHeaderData = {
    walletOf: (): { available: number; reserved: number } | undefined => wallet,
    reloadAccount: (): void => {
      /* noop */
    },
    courses: signal([]),
    assigned: { isLoading: signal(false) },
    openAccount: (): void => {
      /* noop */
    },
  };

  const mockToast = {
    success: (): string => 'id-1',
    info: (): string => 'id-2',
    error: (): string => 'id-3',
  };

  beforeEach(async () => {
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
    expect(el.textContent).toContain('marketplace.studentAuctions.scopeLabel');
    expect(el.textContent).toContain('marketplace.studentAuctions.modeLabel');
    expect(el.querySelector('generic-input[name="auction-search"]')).toBeTruthy();
    expect(el.textContent).toContain('marketplace.studentAuctions.clearFilters');
  });

  it('renders auction cards for open auctions', () => {
    const el = fixture.nativeElement as HTMLElement;
    const cards = el.querySelectorAll('app-student-auction-card');
    expect(cards.length).toBe(2);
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

  it('keeps the auctions and the bids count on screen while the auctions reload after a bid', () => {
    const el = fixture.nativeElement as HTMLElement;
    const comp = fixture.componentInstance as unknown as { myBidsCount: () => number };
    expect(comp.myBidsCount()).toBe(1);

    auctionsResource.isLoading.set(true);
    fixture.detectChanges();
    expect(el.querySelector('generic-skeleton')).toBeNull();
    expect(el.querySelectorAll('app-student-auction-card').length).toBe(2);
    expect(el.querySelector('section.results')?.getAttribute('aria-busy')).toBe('true');

    // The new list arrives; its own bids are still on their way.
    const pending = vi.spyOn(mockAuctionService, 'fetchOwnBids').mockReturnValue(NEVER);
    auctionsSignal.set([...mockAuctions]);
    auctionsResource.isLoading.set(false);
    fixture.detectChanges();
    expect(comp.myBidsCount()).toBe(1);
    pending.mockRestore();
  });

  it('hands the cards an unknown balance, not 0, while the wallet loads', async () => {
    TestBed.resetTestingModule();
    wallet = undefined;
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
    const loading = TestBed.createComponent(CourseAuctionsStudentPageComponent);
    loading.componentRef.setInput('courseId', 'course-prog4');
    loading.detectChanges();

    const balances = loading.debugElement
      .queryAll(By.directive(StudentAuctionCardComponent))
      .map(card => (card.componentInstance as StudentAuctionCardComponent).balance());
    expect(balances).toEqual([null, null]);
    expect((loading.nativeElement as HTMLElement).textContent).not.toContain(
      'marketplace.studentAuctions.notEnough',
    );
  });

  it('shows the error state when the auctions fail to load', () => {
    auctionsResource.error.set(new Error('market down'));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-error-state')).not.toBeNull();
    expect(el.querySelector('app-student-auction-card')).toBeNull();
  });

  it('fills the viewport height with market-fixed-viewport layout and compact notice', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.getAttribute('data-market-viewport')).toBe('');
    const page = el.querySelector('.auctions-page');
    expect(page).toBeTruthy();
    expect(page?.hasAttribute('fitfill')).toBe(true);

    const callout = el.querySelector('aside.filters generic-callout');
    expect(callout?.getAttribute('density')).toBe('compact');
    expect(callout?.getAttribute('tone')).toBe('info');
  });
});
