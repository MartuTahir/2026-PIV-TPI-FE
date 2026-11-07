import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { GenericPagination } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ExportService } from '../../../../core/services/export.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { argentinaDay } from '../../data-access/staff-economy';
import { StaffFiltersPanelComponent } from '../../ui/staff-filters-panel/staff-filters-panel.component';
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
  const exporter = { exportToCsv: vi.fn() };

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

  const filtersButton = (): HTMLButtonElement =>
    host().querySelector<HTMLButtonElement>('button.filters-button')!;
  const panel = (): DebugElement | null =>
    fixture.debugElement.query(By.directive(StaffFiltersPanelComponent));
  const chips = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('button.active-chip'));

  /** Opens the filters panel, where the period, the dates and the other filters are. */
  async function openFilters(): Promise<void> {
    if (!panel()) filtersButton().click();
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
        { provide: ExportService, useValue: exporter },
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

  describe('filters panel', () => {
    // A purchase of 151 coins and a challenge that gave 40.
    const credit = {
      ...MOVEMENTS.content[0],
      coins: {
        ...MOVEMENTS.content[0].coins,
        id: 'c2',
        amount: 40,
        balanceAfter: 192,
        movementType: 'CHALLENGE_CREDIT',
        sourceReferenceId: 'attempt-1',
        createdDatetime: '2026-10-09T10:00:00Z',
      },
    };
    const twoMovements = (url: string): object | undefined =>
      url.endsWith('/economy/movements')
        ? { ...MOVEMENTS, content: [...MOVEMENTS.content, credit], totalElements: 2 }
        : backend(url);
    const rows = (): number => host().querySelectorAll('button.more').length;
    const movementReads = (): number =>
      http.match(request => request.url.endsWith('/economy/movements')).length;
    const badge = (): string =>
      filtersButton().querySelector('generic-badge')?.textContent?.trim() ?? '';

    beforeEach(async () => {
      await answer(twoMovements);
      await openFilters();
    });

    it('opens and closes from "Filtros", which says so', async () => {
      expect(filtersButton().getAttribute('aria-expanded')).toBe('true');
      expect(filtersButton().getAttribute('aria-controls')).toBe('staff-filters-panel');
      expect(host().querySelector('#staff-filters-panel')).not.toBeNull();
      filtersButton().click();
      await settle();
      expect(filtersButton().getAttribute('aria-expanded')).toBe('false');
      expect(panel()).toBeNull();
    });

    it('moves the period out of the header and into the panel', () => {
      expect(host().querySelector('.head-row generic-select')).toBeNull();
      expect(host().querySelector('.head-row generic-button')).not.toBeNull();
      expect(panel()?.query(By.css('generic-filter-chips'))).not.toBeNull();
    });

    it('keeps only the debits without reading the movements again', async () => {
      expect(rows()).toBe(2);
      panel()?.triggerEventHandler('directionPick', 'debit');
      await settle();
      expect(rows()).toBe(1);
      expect(movementReads()).toBe(0);
    });

    it('filters by amount on what was read, and an invalid range filters nothing', async () => {
      panel()?.triggerEventHandler('amountChange', { bound: 'min', text: '100' });
      await settle();
      expect(rows()).toBe(1);
      expect(movementReads()).toBe(0);

      panel()?.triggerEventHandler('amountChange', { bound: 'max', text: '50' });
      await settle();
      expect(rows()).toBe(2);
      expect(host().querySelector('#staff-filters-panel')?.textContent).toContain(
        'accounting.staffEconomy.filters.amountOrder',
      );
      expect(chips().length).toBe(0);
    });

    it('counts the active filters on "Filtros" and lists each one as a chip', async () => {
      expect(badge()).toBe('');
      panel()?.triggerEventHandler('directionPick', 'credit');
      panel()?.triggerEventHandler('periodPick', 'days7');
      await answer(twoMovements);
      expect(badge()).toBe('2');
      expect(filtersButton().textContent).toContain('accounting.staffEconomy.filters.activeCount');
      expect(chips().map(chip => chip.textContent?.trim())).toEqual([
        'accounting.staffEconomy.period.days7',
        'accounting.staffEconomy.filters.direction.credit',
      ]);
      expect(chips()[0].getAttribute('aria-label')).toBe(
        'accounting.staffEconomy.filters.removeOne',
      );
    });

    it('removes one filter from its chip and moves the focus to the next one, then to "Filtros"', async () => {
      panel()?.triggerEventHandler('directionPick', 'debit');
      panel()?.triggerEventHandler('amountChange', { bound: 'max', text: '500' });
      await settle();
      expect(rows()).toBe(1);

      chips()[0].click();
      await settle();
      expect(rows()).toBe(2);
      expect(chips().length).toBe(1);
      expect(document.activeElement).toBe(chips()[0]);

      chips()[0].click();
      await settle();
      expect(chips().length).toBe(0);
      expect(document.activeElement).toBe(filtersButton());
    });

    it('clears every filter, and the panel stays open', async () => {
      panel()?.triggerEventHandler('directionPick', 'debit');
      panel()?.triggerEventHandler('filterPick', 'coins');
      panel()?.triggerEventHandler('amountChange', { bound: 'min', text: '1' });
      await answer(twoMovements);
      expect(chips().length).toBe(3);

      host().querySelector<HTMLButtonElement>('.active-filters generic-button button')!.click();
      await answer(twoMovements);
      expect(chips().length).toBe(0);
      expect(badge()).toBe('');
      expect(rows()).toBe(2);
      expect(panel()).not.toBeNull();
    });
  });

  describe('export', () => {
    const exportButton = (): HTMLButtonElement | null =>
      Array.from(
        host().querySelectorAll<HTMLButtonElement>('.filter-bar generic-button button'),
      ).find(button => button.textContent?.includes('accounting.staffEconomy.export.button')) ??
      null;

    beforeEach(() => exporter.exportToCsv.mockClear());

    it('exports every filtered transaction, not only the page, with translated headers', async () => {
      // Twelve purchases and one credit: the page shows ten, the debits are twelve.
      const purchases = Array.from({ length: 12 }, (_, index) => ({
        ...MOVEMENTS.content[0],
        coins: {
          ...MOVEMENTS.content[0].coins,
          id: `c${index}`,
          sourceReferenceId: `order-${index}`,
          createdDatetime: new Date(Date.UTC(2026, 9, 8, 21, 47 - index)).toISOString(),
        },
      }));
      const credit = {
        ...MOVEMENTS.content[0],
        coins: {
          ...MOVEMENTS.content[0].coins,
          id: 'credit',
          amount: 40,
          movementType: 'CHALLENGE_CREDIT',
          sourceReferenceId: 'attempt-1',
        },
      };
      await answer(url =>
        url.endsWith('/economy/movements')
          ? { content: [...purchases, credit], page: 0, size: 100, totalElements: 13 }
          : backend(url),
      );
      await openFilters();
      panel()?.triggerEventHandler('directionPick', 'debit');
      await settle();
      expect(host().querySelectorAll('button.more').length).toBe(10);

      exportButton()?.click();
      expect(exporter.exportToCsv).toHaveBeenCalledTimes(1);
      const [data, filename, columns] = exporter.exportToCsv.mock.calls[0] as [
        Record<string, unknown>[],
        string,
        { key: string; header: string }[],
      ];
      expect(data.length).toBe(12);
      expect(data[0]).toEqual({
        // 21:47 UTC is 18:47 in Argentina.
        date: '2026-10-08 18:47',
        student: 'Ana Real',
        legajo: '45678',
        type: 'accounting.staffEconomy.chip.purchase',
        movement: data[0]['movement'],
        amount: -151,
        balance: 152,
      });
      expect(columns.map(column => column.header)).toEqual([
        'accounting.staffEconomy.export.col.date',
        'accounting.staffEconomy.export.col.student',
        'accounting.staffEconomy.export.col.legajo',
        'accounting.staffEconomy.export.col.type',
        'accounting.staffEconomy.export.col.movement',
        'accounting.staffEconomy.export.col.amount',
        'accounting.staffEconomy.export.col.balance',
      ]);
      expect(filename).toBe(`coins-movimientos-${argentinaDay(new Date())}`);
      // Exporting reads nothing new.
      expect(http.match(request => request.url.endsWith('/economy/movements')).length).toBe(0);
    });

    it('cannot export without rows', async () => {
      await answer(url =>
        url.endsWith('/economy/movements')
          ? { ...MOVEMENTS, content: [], totalElements: 0 }
          : backend(url),
      );
      expect(exportButton()?.disabled).toBe(true);
      exportButton()?.click();
      expect(exporter.exportToCsv).not.toHaveBeenCalled();
    });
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
      await openFilters();

      expect(dateInputs().map(input => input.value)).toEqual(['', '2026-11-03']);
      const movements = http.match(request => request.url.endsWith('/economy/movements'))[0];
      expect(movements.request.params.has('from')).toBe(false);
      expect(movements.request.params.get('to')).toBe('2026-11-04T00:00:00-03:00');
    });

    it('does not count the default days as a filter, and clears back to them', async () => {
      await answer(noMovements);
      expect(host().querySelector('generic-empty-state')).not.toBeNull();
      expect(clearButton()).toBeNull();

      await openFilters();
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
