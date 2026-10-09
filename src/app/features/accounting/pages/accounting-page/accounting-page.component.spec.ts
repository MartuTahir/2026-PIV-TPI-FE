import { HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';

import { GenericSelect, GenericTabs } from '@2026-p4-fe/ui';

import { ACCOUNTING_ROUTES } from '../../accounting.routes';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import type { AccountingHistoryQuery } from '../../data-access/accounting-http/accounting-api.service';
import type {
  BackendCoinsMovement,
  BackendHistoryPage,
  BackendLivesMovement,
} from '../../data-access/accounting-http/backend-accounting.dto';
import { USER_ACCOUNTING_MOCK } from '../../data-access/accounting.mock';
import type { CourseAccounting, UserAccounting } from '../../data-access/accounting.models';
import { AccountingService } from '../../data-access/accounting.service';
import { AccountingPageComponent } from './accounting-page.component';

interface State {
  loading?: boolean;
  error?: boolean;
}

const stubResource = <T>(value: T | undefined, state: State = {}): HttpResourceRef<T | undefined> =>
  ({
    value: () => value,
    isLoading: () => state.loading ?? false,
    error: () => (state.error ? new Error('boom') : undefined),
    reload: vi.fn<() => void>(),
  }) as unknown as HttpResourceRef<T | undefined>;

const movementsPage = <T>(content: T[], totalElements: number): BackendHistoryPage<T> => ({
  content,
  page: 0,
  size: 200,
  totalElements,
  totalPages: 1,
});

const coin = (id: string): BackendCoinsMovement => ({
  id,
  amount: 20,
  balanceAfter: 0,
  movementType: 'CHALLENGE_CREDIT',
  sourceReferenceId: null,
  description: 'Quiz',
  createdDatetime: '2026-10-07T10:00:00',
  reversionOfId: null,
  reversedByEntryId: null,
});

type CoinsPage = BackendHistoryPage<BackendCoinsMovement>;
type LivesPage = BackendHistoryPage<BackendLivesMovement>;

interface Options {
  coins?: CoinsPage;
  lives?: LivesPage;
  accounting?: State;
  /** State of the coins ledger request. */
  coinsState?: State;
  courses?: CourseAccounting[];
}

/** Queries the page asked the movements ledgers for, read lazily like the resources do. */
interface Asked {
  coins: () => AccountingHistoryQuery | undefined;
  lives: () => AccountingHistoryQuery | undefined;
}

interface Opened {
  host: HTMLElement;
  asked: Asked;
  harness: RouterTestingHarness;
  accounting: HttpResourceRef<UserAccounting | undefined>;
  coins: HttpResourceRef<CoinsPage | undefined>;
  lives: HttpResourceRef<LivesPage | undefined>;
}

async function open(url: string, options: Options = {}): Promise<Opened> {
  const asked = {} as Asked;
  const accounting = stubResource<UserAccounting>(
    options.accounting?.error
      ? undefined
      : { ...USER_ACCOUNTING_MOCK, courses: options.courses ?? USER_ACCOUNTING_MOCK.courses },
    options.accounting,
  );
  const coins = stubResource(options.coins ?? movementsPage([], 0), options.coinsState);
  const lives = stubResource(options.lives ?? movementsPage([], 0));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'accounting', children: ACCOUNTING_ROUTES }]),
      {
        provide: AccountingService,
        useValue: { userAccounting: accounting, equipItem: vi.fn(), unequipItem: vi.fn() },
      },
      {
        provide: AccountingApiService,
        useValue: {
          myCoinsMovementsResource: (
            query: Asked['coins'],
          ): HttpResourceRef<CoinsPage | undefined> => {
            asked.coins = query;
            return coins;
          },
          myLivesMovementsResource: (
            query: Asked['lives'],
          ): HttpResourceRef<LivesPage | undefined> => {
            asked.lives = query;
            return lives;
          },
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, AccountingPageComponent);
  harness.detectChanges();
  return { host: harness.routeNativeElement!, asked, harness, accounting, coins, lives };
}

describe('AccountingPageComponent', () => {
  describe('picked course', () => {
    const [first, second, third] = USER_ACCOUNTING_MOCK.courses;
    const crumb = (host: HTMLElement): string =>
      host.querySelector('app-economy-breadcrumb')?.textContent ?? '';
    const link = (host: HTMLElement, label: string): HTMLAnchorElement | undefined =>
      Array.from(host.querySelectorAll<HTMLAnchorElement>('app-economy-nav a')).find(a =>
        a.textContent?.includes(label),
      );
    const settle = async (harness: RouterTestingHarness): Promise<void> => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };

    it('opens the course named by the URL', async () => {
      const { host } = await open(`/accounting?course=${second.courseId}`);

      expect(crumb(host)).toContain(second.courseName);
    });

    it('opens the course named by the URL in the inventory too', async () => {
      const { host } = await open(`/accounting/inventory?course=${third.courseId}`);

      expect(crumb(host)).toContain(third.courseName);
    });

    it('falls back to the first course when the URL names an unknown one', async () => {
      const { host } = await open('/accounting?course=nope');

      expect(crumb(host)).toContain(first.courseName);
    });

    it('writes the course to the URL when the student picks another tab', async () => {
      const { host, harness } = await open('/accounting');

      harness.fixture.debugElement
        .query(By.directive(GenericTabs))
        .triggerEventHandler('tabChange', { id: third.courseId, label: third.courseName });
      await settle(harness);

      expect(TestBed.inject(Router).url).toContain(`course=${third.courseId}`);
      expect(crumb(host)).toContain(third.courseName);
    });

    it('keeps the course when the student opens the inventory from the wallet', async () => {
      const { host, harness } = await open(`/accounting?course=${second.courseId}`);

      Array.from(host.querySelectorAll<HTMLElement>('generic-button'))
        .find(button => button.textContent?.includes('Equipar ítems'))
        ?.click();
      await settle(harness);

      const url = TestBed.inject(Router).url;
      expect(url).toContain('/accounting/inventory');
      expect(url).toContain(`course=${second.courseId}`);
      expect(crumb(host)).toContain(second.courseName);
    });

    it('opens the market of the picked course from the inventory panel', async () => {
      const { host, harness } = await open(`/accounting?course=${second.courseId}`);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      Array.from(host.querySelectorAll<HTMLElement>('app-wallet-inventory-panel generic-button'))
        .find(button => button.textContent?.includes('Mercado'))
        ?.click();
      await settle(harness);

      expect(navigate).toHaveBeenCalledWith(['/marketplace/course', second.courseId]);
    });

    it('clears the resource filter when the course changes, also through browser back and forward', async () => {
      const { harness } = await open(`/accounting?course=${first.courseId}`);
      const resourceSelect = (): GenericSelect =>
        harness.fixture.debugElement.queryAll(By.directive(GenericSelect))[0]
          .componentInstance as GenericSelect;

      harness.fixture.debugElement
        .query(By.css('app-economy-stats'))
        .triggerEventHandler('filter', 'lives');
      harness.detectChanges();
      expect(resourceSelect().value()).toBe('lives');

      // A URL change that does not go through the course tabs, like the back button does.
      await TestBed.inject(Router).navigateByUrl(`/accounting?course=${second.courseId}`);
      await settle(harness);

      expect(resourceSelect().value()).toBe('all');
    });

    it('does not warn about truncation while the movements are reloading', async () => {
      const { host } = await open('/accounting', {
        coins: movementsPage([coin('a')], 350),
        coinsState: { loading: true },
      });

      expect(host.querySelector('.notice')).toBeNull();
    });

    it('keeps the course in the Billetera and Inventario tabs of the nav and breadcrumb', async () => {
      const { host } = await open(`/accounting?course=${second.courseId}`);

      expect(link(host, 'Billetera')?.getAttribute('href')).toContain(`course=${second.courseId}`);
      expect(link(host, 'Inventario')?.getAttribute('href')).toContain(`course=${second.courseId}`);

      const crumbLinks = host.querySelectorAll<HTMLAnchorElement>(
        'app-economy-breadcrumb generic-breadcrumb a',
      );
      for (const a of crumbLinks) {
        expect(a.getAttribute('href')).toContain(`course=${second.courseId}`);
      }
    });
  });

  describe('truncated movements', () => {
    it('warns with the count of movements actually loaded when cut by the backend', async () => {
      const items = Array.from({ length: 50 }, (_, i) => coin(String(i)));
      const { host } = await open('/accounting', {
        coins: movementsPage(items, 350),
      });

      expect(host.querySelector('.notice')?.textContent).toContain('50');
    });

    it('stays quiet when every movement of the period was loaded', async () => {
      const { host } = await open('/accounting', {
        coins: movementsPage([coin('a')], 1),
      });

      expect(host.querySelector('.notice')).toBeNull();
    });
  });

  describe('sections and states', () => {
    const [first] = USER_ACCOUNTING_MOCK.courses;
    const DAY = 24 * 60 * 60 * 1000;
    const daysAgo = (iso: string | undefined): number =>
      (Date.now() - new Date(iso ?? '').getTime()) / DAY;
    const button = (root: HTMLElement, label: string): HTMLElement | undefined =>
      Array.from(root.querySelectorAll<HTMLElement>('generic-button')).find(b =>
        b.textContent?.includes(label),
      );

    it('shows the wallet at /accounting', async () => {
      const { host } = await open('/accounting');

      expect(host.querySelector('app-economy-stats')).not.toBeNull();
      expect(host.querySelector('app-wallet-movements')).not.toBeNull();
      expect(host.querySelector('app-economy-inventory')).toBeNull();
    });

    it('shows the full inventory at /accounting/inventory', async () => {
      const { host } = await open('/accounting/inventory');

      expect(host.querySelector('app-economy-inventory')).not.toBeNull();
      expect(host.querySelector('app-wallet-movements')).toBeNull();
    });

    it('does not promise a tap-to-equip the inventory does not have', async () => {
      const { host } = await open('/accounting/inventory');

      expect(host.querySelector('generic-subtitle')?.textContent).not.toContain('Tocá');
      expect(host.querySelector('app-economy-inventory .hint')?.textContent).toContain('Arrastrá');
    });

    it('shows a spinner while the economy loads', async () => {
      const { host } = await open('/accounting', { accounting: { loading: true } });

      expect(host.querySelector('generic-spinner')).not.toBeNull();
      expect(host.querySelector('app-economy-nav')).toBeNull();
    });

    it('offers a retry when the economy fails to load', async () => {
      const { host, accounting } = await open('/accounting', { accounting: { error: true } });

      expect(host.textContent).toContain('No pudimos cargar tu economía');
      button(host, 'Reintentar')?.click();

      expect(accounting.reload).toHaveBeenCalledTimes(1);
    });

    it('says so when the student has no courses', async () => {
      const { host } = await open('/accounting', { courses: [] });

      expect(host.textContent).toContain('Sin cursos');
    });

    it('asks the ledgers for the picked course over the default three months', async () => {
      const { asked } = await open('/accounting');

      expect(asked.coins()?.courseId).toBe(first.courseId);
      expect(asked.coins()?.size).toBe(200);
      expect(asked.lives()?.courseId).toBe(first.courseId);
      expect(daysAgo(asked.coins()?.from)).toBeGreaterThan(85);
      expect(daysAgo(asked.coins()?.from)).toBeLessThan(95);
    });

    it('moves the requested window when the period changes', async () => {
      const { asked, harness } = await open('/accounting');

      harness.fixture.debugElement
        .queryAll(By.directive(GenericSelect))[1]
        .triggerEventHandler('valueChange', '1');
      harness.detectChanges();

      expect(daysAgo(asked.coins()?.from)).toBeGreaterThan(27);
      expect(daysAgo(asked.coins()?.from)).toBeLessThan(32);
    });

    it('reloads both ledgers from the retry of a failed movements request', async () => {
      const { host, coins, lives } = await open('/accounting', { coinsState: { error: true } });
      const movements = host.querySelector<HTMLElement>('app-wallet-movements')!;

      expect(movements.textContent).toContain('No pudimos cargar tus movimientos');
      button(movements, 'Reintentar')?.click();

      expect(coins.reload).toHaveBeenCalledTimes(1);
      expect(lives.reload).toHaveBeenCalledTimes(1);
    });
  });
});
