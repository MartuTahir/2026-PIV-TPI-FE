import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { GenericPagination } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import type { CoinAdjustmentDraft } from '../../data-access/coin-adjustment';
import { argentinaDay } from '../../data-access/staff-economy';
import { StaffEconomyPageComponent } from './staff-economy-page.component';

/** Every figure is unique, so finding it on screen proves which answer it came from. */
const SUMMARY = {
  coins: { inCirculation: 111, earned: 112, spent: 113, reserved: 114, averagePerStudent: 115 },
  lives: { lostTotal: 121, averagePerStudent: 122, studentsWithoutLives: 123 },
  items: { available: 131, equipped: 132, reserved: 133, consumed: 134, revoked: 135 },
};
const STORE_SALES = { totalCoinsSpent: 141 };
const OFFER = {
  id: 1,
  itemType: 'SHIELD',
  name: 'Oferta',
  coinPrice: 7,
  unitsSold: 142,
  active: true,
  configuration: { effectSummary: 'x' },
};
const MOVEMENTS = {
  content: [
    {
      resource: 'COINS',
      studentId: 's1',
      coins: {
        id: 'c1',
        amount: -151,
        balanceAfter: 152,
        movementType: 'DIRECT_PURCHASE_DEBIT',
        sourceReferenceId: 'ORDER-1',
        description: 'internal',
        createdDatetime: '2026-10-08T21:47:00Z',
        reversionOfId: null,
        reversedByEntryId: null,
      },
      lives: null,
      item: null,
      requestedByRole: null,
    },
  ],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

describe('StaffEconomyPageComponent', () => {
  let fixture: ComponentFixture<StaffEconomyPageComponent>;
  let http: HttpTestingController;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const cards = (): string =>
    host().querySelector('app-staff-economy-summary')?.textContent?.replace(/\s+/g, ' ') ?? '';
  const totals = (): HTMLElement | null => host().querySelector('app-staff-economy-totals');
  const totalsText = (): string => totals()?.textContent?.replace(/\s+/g, ' ') ?? '';

  /** Lets the page render and ask. Not `whenStable`: these specs leave requests open on purpose. */
  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
  }

  /** Answers what is pending until nothing new is asked; what `reply` does not know stays open. */
  async function answer(reply: (url: string) => object | undefined): Promise<void> {
    for (let round = 0; round < 6; round++) {
      await settle();
      for (const request of http.match(() => true)) {
        const body = reply(request.request.url);
        if (body !== undefined && !request.cancelled) request.flush(body);
      }
    }
    await settle();
  }

  const backend = (url: string): object | undefined => {
    if (url.endsWith('/economy/movements')) return MOVEMENTS;
    if (url.endsWith('/economy/summary')) return SUMMARY;
    if (url.endsWith('/sales/summary')) return STORE_SALES;
    if (url.endsWith('/sales/history')) {
      return { content: [{ orderRef: 'order-1', itemName: 'Escudo de prueba', units: 2 }] };
    }
    if (url.includes('/catalog/manage')) {
      return {
        content: [OFFER],
        totalPages: 1,
        page: { number: 0, size: 100, totalElements: 1, totalPages: 1 },
      };
    }
    if (url.endsWith('/participants')) {
      return {
        content: [{ userId: 's1', fullName: 'Ana Real', studentNumber: '45678' }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      };
    }
    return undefined;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StaffEconomyPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideFakeI18n({ 'accounting.staffEconomy.legajo': 'Legajo {{ number }}' }),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StaffEconomyPageComponent);
    fixture.componentRef.setInput('courseId', 'c1');
  });

  it('shows no figure and no row of its own before the services answer', async () => {
    await settle();
    expect(cards()).not.toMatch(/\d/);
    expect(cards()).toContain('—');
    expect(totalsText()).not.toMatch(/\d/);
    expect(totalsText()).toContain('—');
    expect(host().querySelector('app-staff-movements-table')).toBeNull();
  });

  it('shows in each card exactly what the services answered', async () => {
    await answer(backend);
    for (const figure of [
      ...Object.values(SUMMARY.coins),
      ...Object.values(SUMMARY.lives),
      ...Object.values(SUMMARY.items),
      STORE_SALES.totalCoinsSpent,
      OFFER.unitsSold,
    ]) {
      expect(cards()).toContain(String(figure));
    }
  });

  it('never shows an id, wherever a service sends one', async () => {
    const id = '3cd62bbc-1f2a-4b3c-8d4e-5f6a7b8c9d0e';
    const anyId = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    const entry = MOVEMENTS.content[0];
    const coins = (over: object): object => ({
      ...entry,
      coins: { ...entry.coins, id, sourceReferenceId: id, description: id, ...over },
    });
    await answer(url => {
      if (url.endsWith('/economy/movements')) {
        return {
          ...MOVEMENTS,
          content: [
            coins({}),
            coins({
              id: `${id.slice(0, -1)}1`,
              movementType: 'COINS_REVERSAL',
              description: `Entrega ${id} duplicada`,
              reversionOfId: id,
            }),
            {
              ...entry,
              resource: 'ITEMS',
              coins: null,
              item: {
                id: `${id.slice(0, -1)}2`,
                itemInstanceId: id,
                itemName: id,
                itemType: 'SHIELD',
                movementType: 'ACQUIRED',
                remainingUsesAfter: 1,
                maxCharges: 1,
                challengeId: id,
                orderId: id,
                createdDatetime: '2026-10-08T21:47:00Z',
              },
            },
          ],
        };
      }
      if (url.endsWith('/participants')) {
        return {
          content: [{ userId: 's1', fullName: id, studentNumber: id }],
          page: 0,
          size: 100,
          totalElements: 1,
          totalPages: 1,
        };
      }
      if (url.endsWith('/sales/history')) {
        return { content: [{ orderRef: id, itemName: id, units: 2 }] };
      }
      return backend(url);
    });

    const buttons = (): HTMLButtonElement[] =>
      Array.from(host().querySelectorAll<HTMLButtonElement>('button.more'));
    // The item shares the order of the purchase, so the two are one row; its name is checked there.
    expect(buttons().length).toBe(2);
    for (let index = 0; index < 2; index++) {
      buttons()[index].click();
      await settle();
      const text = host().textContent ?? '';
      expect(text).not.toMatch(anyId);
      for (const element of Array.from(host().querySelectorAll('[title], [aria-label]'))) {
        expect(element.getAttribute('title') ?? '').not.toMatch(anyId);
        expect(element.getAttribute('aria-label') ?? '').not.toMatch(anyId);
      }
      if (index === 1) expect(text).toContain('Entrega … duplicada');
    }
  });

  describe('searching', () => {
    /** Types a search and lets the debounce apply it. */
    async function search(term: string): Promise<void> {
      const input = host().querySelector<HTMLInputElement>('generic-search-field input');
      if (!input) throw new Error('no search field');
      input.value = term;
      input.dispatchEvent(new Event('input'));
      await new Promise(resolve => setTimeout(resolve, 350));
      await settle();
    }
    const withoutRoster = (url: string): object | undefined =>
      url.endsWith('/participants') || url.endsWith('/economy/movements')
        ? undefined
        : backend(url);

    it('does not say "no movements" while the roster is still loading', async () => {
      await answer(withoutRoster);
      await search('ana');
      expect(host().querySelector('generic-empty-state')).toBeNull();
    });

    it('explains the failed roster instead of saying "no movements"', async () => {
      await settle();
      for (const request of http.match(r => r.url.endsWith('/participants'))) {
        request.flush({}, { status: 503, statusText: 'Unavailable' });
      }
      await settle();
      await search('ana');
      expect(host().querySelector('generic-empty-state')).toBeNull();
      expect(host().querySelector('generic-callout')).not.toBeNull();
    });

    it('says "no movements" once the roster answered and nobody matches', async () => {
      await answer(backend);
      await search('nadie');
      expect(host().querySelector('generic-empty-state')).not.toBeNull();
    });
  });

  it('shows the totals of the period from the summary, and the transactions listed', async () => {
    await answer(backend);
    const figures = Array.from(totals()?.querySelectorAll('li') ?? []).map(li =>
      li.textContent?.replace(/\s+/g, ' ').trim().split(' ').pop(),
    );
    // One transaction; 112 credited, 113 used: a net of −1.
    expect(figures).toEqual(['1', '+112', '−113', '−1']);
  });

  it('tells a failed summary in the totals bar and retries it', async () => {
    await settle();
    for (const request of http.match(r => r.url.endsWith('/economy/summary'))) {
      request.flush({}, { status: 503, statusText: 'Unavailable' });
    }
    await settle();
    expect(totals()?.querySelector('generic-callout')).not.toBeNull();
    expect(totals()?.querySelector('.totals')).toBeNull();

    totals()?.querySelector<HTMLButtonElement>('generic-callout generic-button button')?.click();
    await settle();
    expect(http.match(r => r.url.endsWith('/economy/summary')).length).toBe(1);
  });

  it('takes the coins of the catalog from the sales of Mercado, never from units by price', async () => {
    await answer(backend);
    expect(cards()).toContain('141');
    expect(cards()).not.toContain(String(OFFER.unitsSold * OFFER.coinPrice));
  });

  it('reads a dash, not an estimate, when Mercado does not answer with its sales', async () => {
    await answer(url => (url.endsWith('/sales/summary') ? undefined : backend(url)));
    expect(cards()).toContain(String(OFFER.unitsSold));
    expect(cards()).not.toContain(String(OFFER.unitsSold * OFFER.coinPrice));
  });

  it('fills a row with the student of the roster and the item of Mercado', async () => {
    await answer(backend);
    const table = host().querySelector('app-staff-movements-table');
    expect(table?.textContent).toContain('Ana Real');
    expect(table?.textContent).toContain('Legajo 45678');
    expect(table?.textContent).toContain('151');

    host().querySelector<HTMLButtonElement>('button.more')?.click();
    await settle();
    expect(table?.textContent).toContain('Escudo de prueba');
    expect(table?.textContent).toContain('152');
  });

  it('opens every movement of the student of a row in a panel, for the whole course', async () => {
    await answer(backend);
    host().querySelector<HTMLButtonElement>('button.more')?.click();
    await settle();
    host().querySelector<HTMLButtonElement>('.student-action button')?.click();
    await settle();

    const asked = http.match(
      request =>
        request.url.endsWith('/economy/movements') && request.params.get('student_id') === 's1',
    );
    expect(asked.length).toBe(1);
    // Whatever the period of the page: the panel tells the whole course of the student.
    expect(asked[0].request.params.has('from')).toBe(false);
    expect(asked[0].request.params.has('to')).toBe(false);

    asked[0].flush(MOVEMENTS);
    await answer(backend);
    const drawer = host().querySelector('generic-drawer');
    expect(drawer?.textContent).toContain('Ana Real');
    expect(drawer?.textContent).toContain('accounting.staffEconomy.history.subtitleWithNumber');
    const list = drawer?.querySelector('app-staff-movements-table');
    expect(list?.textContent).toContain('151');
    expect(list?.querySelector('[id="history-more-coins-c1"]')).not.toBeNull();

    // The close button of the panel takes it away, and the table behind it stays.
    drawer?.querySelector<HTMLButtonElement>('button[aria-label="common.actions.close"]')?.click();
    await settle();
    expect(drawer?.querySelector('app-staff-movements-table')).toBeNull();
    expect(host().querySelector('app-staff-movements-table')).not.toBeNull();
  });

  it('cuts pages of ten transactions, whatever ledgers each one wrote', async () => {
    // Twelve purchases, each a coins debit and the item it gave: 24 entries, 12 rows.
    const at = (index: number): string =>
      new Date(Date.UTC(2026, 9, 1, 0, 30 - index)).toISOString();
    const purchases = Array.from({ length: 12 }, (_, index) => [
      {
        ...MOVEMENTS.content[0],
        coins: {
          ...MOVEMENTS.content[0].coins,
          id: `c${index}`,
          sourceReferenceId: `order-${index}`,
          createdDatetime: at(index),
        },
      },
      {
        resource: 'ITEMS',
        studentId: 's1',
        coins: null,
        lives: null,
        item: {
          id: `i${index}`,
          itemInstanceId: `inst-${index}`,
          itemName: 'Escudo',
          itemType: 'SHIELD',
          movementType: 'ACQUIRED',
          remainingUsesAfter: 1,
          maxCharges: 1,
          challengeId: null,
          orderId: `ORDER-${index}`,
          createdDatetime: at(index),
        },
        requestedByRole: null,
      },
    ]).flat();
    await answer(url =>
      url.endsWith('/economy/movements')
        ? { content: purchases, page: 0, size: 100, totalElements: 24, totalPages: 1 }
        : backend(url),
    );
    const rows = (): number => host().querySelectorAll('button.more').length;
    expect(rows()).toBe(10);
    const pager = fixture.debugElement.query(By.directive(GenericPagination))
      .componentInstance as GenericPagination;
    expect(pager.total()).toBe(12);

    pager.page.set(1);
    await settle();
    expect(rows()).toBe(2);
  });

  it('does not cancel and repeat its first reads when the debounce applies unchanged filters', async () => {
    await settle();
    const isEconomy = (url: string): boolean =>
      url.endsWith('/economy/movements') || url.endsWith('/economy/summary');
    const first = http.match(request => isEconomy(request.url));
    expect(first.length).toBe(2);

    await new Promise(resolve => setTimeout(resolve, 350));
    await settle();

    expect(first.filter(request => request.cancelled).length).toBe(0);
    expect(http.match(request => isEconomy(request.url)).length).toBe(0);
  });

  it('asks every figure for the same course, and for the whole course by default', async () => {
    await settle();
    const urls = http.match(() => true).map(request => request.request);
    const movements = urls.find(request => request.url.endsWith('/economy/movements'));
    const summary = urls.find(request => request.url.endsWith('/economy/summary'));
    expect(movements?.url).toContain('/courses/c1/');
    // The whole course by default: a screen that opens on this month looks empty when it starts.
    // It reaches the end of today, the "to" day the bar shows.
    const tomorrow = new Date(`${argentinaDay(new Date())}T00:00:00Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    for (const request of [movements, summary]) {
      expect(request?.params.has('from')).toBe(false);
      expect(request?.params.get('to')).toBe(
        `${tomorrow.toISOString().slice(0, 10)}T00:00:00-03:00`,
      );
    }
  });

  describe('default dates', () => {
    const dateInputs = (): HTMLInputElement[] =>
      Array.from(host().querySelectorAll<HTMLInputElement>('generic-input input[type="date"]'));
    const clearButton = (): HTMLButtonElement | null =>
      host().querySelector<HTMLButtonElement>('generic-empty-state generic-button button');
    const noMovements = (url: string): object | undefined =>
      url.endsWith('/economy/movements')
        ? { ...MOVEMENTS, content: [], totalElements: 0 }
        : backend(url);

    afterEach(() => vi.useRealTimers());

    it('starts "to" on today in Argentina and leaves "from" empty', async () => {
      // 22:30 of November 3 in Argentina is already November 4 in UTC.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-11-04T01:30:00Z'));
      fixture.destroy();
      fixture = TestBed.createComponent(StaffEconomyPageComponent);
      fixture.componentRef.setInput('courseId', 'c1');
      await settle();

      expect(dateInputs().map(input => input.value)).toEqual(['', '2026-11-03']);
      const movements = http.match(request => request.url.endsWith('/economy/movements'))[0];
      expect(movements.request.params.has('from')).toBe(false);
      expect(movements.request.params.get('to')).toBe('2026-11-04T00:00:00-03:00');
    });

    it('does not count the default days as a filter, and clears back to them', async () => {
      await answer(noMovements);
      expect(host().querySelector('generic-empty-state')).not.toBeNull();
      expect(clearButton()).toBeNull();

      const to = dateInputs()[1];
      to.value = '2026-10-01';
      to.dispatchEvent(new Event('input'));
      await new Promise(resolve => setTimeout(resolve, 350));
      await answer(noMovements);
      clearButton()?.click();
      await settle();

      expect(dateInputs().map(input => input.value)).toEqual(['', argentinaDay(new Date())]);
      expect(clearButton()).toBeNull();
    });
  });
});

describe('StaffEconomyPageComponent credit adjustment', () => {
  let fixture: ComponentFixture<StaffEconomyPageComponent>;
  let http: HttpTestingController;
  const archived = signal(false);

  const POLICY = {
    allowed_targets: ['SINGLE', 'SELECTED'],
    debit_enabled: true,
    max_amount: 100,
    max_students: null,
    concepts: [
      {
        code: 'CLASS_PARTICIPATION',
        label: 'Participación en clase',
        operations: ['CREDIT'],
        requires_reason: false,
      },
    ],
  };
  const CONCEPT = {
    code: 'CLASS_PARTICIPATION',
    label: 'Participación en clase',
    operations: ['CREDIT' as const],
    requiresReason: false,
  };

  /** The page through the protected API the panel and the confirmation drive. */
  interface AdjustApi {
    canAdjust(): boolean;
    askConfirm(draft: CoinAdjustmentDraft): void;
    confirmGrant(): void;
    confirmMessage(): string;
    grantFailure(): { kind: string } | null;
    historyStudent: {
      (): { id: string } | null;
      set(value: { id: string; name: string; studentNumber: string | null }): void;
    };
    adjustHistoryStudent(): void;
    adjustOpen(): boolean;
    adjustPreselected(): readonly string[];
  }
  const page = (): AdjustApi => fixture.componentInstance as unknown as AdjustApi;

  const draft = (amount = 50.5): CoinAdjustmentDraft => ({
    mode: 'credit',
    recipients: { target: 'SELECTED', studentIds: ['s1', 's2'] },
    amount,
    concept: CONCEPT,
  });

  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
  }

  /** Answers the policy request, with its body or with a failure status. */
  async function answerPolicy(status = 200): Promise<void> {
    await settle();
    const request = http.expectOne(candidate => candidate.url.endsWith('/coin-grants/policy'));
    if (status === 200) request.flush(POLICY);
    else request.flush(null, { status, statusText: 'x' });
    await settle();
  }

  /** Confirms a draft and returns the grant it sent. */
  async function send(next: CoinAdjustmentDraft): Promise<TestRequest> {
    page().askConfirm(next);
    page().confirmGrant();
    await settle();
    return http.expectOne(request => request.url.endsWith('/coin-grants'));
  }

  const bodyOf = (request: TestRequest): Record<string, unknown> =>
    request.request.body as Record<string, unknown>;

  beforeEach(async () => {
    archived.set(false);
    await TestBed.configureTestingModule({
      imports: [StaffEconomyPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), isArchived: archived },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StaffEconomyPageComponent);
    fixture.componentRef.setInput('courseId', 'c1');
  });

  it('shows the adjustment when Accounting answers the policy', async () => {
    await answerPolicy();
    expect(page().canAdjust()).toBe(true);
  });

  it('hides it when the policy answers 403', async () => {
    await answerPolicy(403);
    expect(page().canAdjust()).toBe(false);
  });

  it('hides it on an archived cohort, without asking the policy', async () => {
    archived.set(true);
    await settle();
    expect(http.match(request => request.url.endsWith('/coin-grants/policy'))).toEqual([]);
    expect(page().canAdjust()).toBe(false);
  });

  it('goes from the history of a student to the adjustment, with that student picked', async () => {
    await answerPolicy();
    page().historyStudent.set({ id: 's1', name: 'Ana Real', studentNumber: null });
    page().adjustHistoryStudent();
    expect(page().historyStudent()).toBeNull();
    expect(page().adjustOpen()).toBe(true);
    expect(page().adjustPreselected()).toEqual(['s1']);
  });

  it('confirms with the label of the concept', async () => {
    await answerPolicy();
    page().askConfirm(draft());
    expect(page().confirmMessage()).toContain('accounting.coinAdjustment.confirm.message.credit');
  });

  it('retries a lost grant with the same grant id, and a changed one with a new id', async () => {
    await answerPolicy();
    const first = await send(draft());
    const id = bodyOf(first)['grantId'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect([
      bodyOf(first)['operation'],
      bodyOf(first)['concept'],
      bodyOf(first)['target'],
      bodyOf(first)['studentIds'],
      'reason' in bodyOf(first),
    ]).toEqual(['CREDIT', 'CLASS_PARTICIPATION', 'SELECTED', ['s1', 's2'], false]);
    first.flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(page().grantFailure()).toEqual({ kind: 'retry' });

    const retry = await send(draft());
    expect(bodyOf(retry)['grantId']).toBe(id);
    retry.flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    const changed = await send(draft(60));
    expect(bodyOf(changed)['grantId']).not.toBe(id);
  });

  it('reads the policy again when the cap was lowered under the panel', async () => {
    await answerPolicy();
    const grant = await send(draft());
    grant.flush(
      { status: 422, code: 'ACCOUNTING_COIN_GRANT_AMOUNT_LIMIT_EXCEEDED' },
      { status: 422, statusText: 'Unprocessable' },
    );
    await settle();
    expect(http.match(request => request.url.endsWith('/coin-grants/policy')).length).toBe(1);
  });
});
