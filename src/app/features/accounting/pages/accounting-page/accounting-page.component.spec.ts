import { HttpResourceRef } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';

import { ACCOUNTING_ROUTES } from '../../accounting.routes';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import type { AccountingHistoryQuery } from '../../data-access/accounting-http/accounting-api.service';
import type {
  BackendCoinsMovement,
  BackendHistoryPage,
  BackendLivesMovement,
} from '../../data-access/accounting-http/backend-accounting.dto';
import { USER_ACCOUNTING_MOCK } from '../../data-access/accounting.mock';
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
}

/** Queries the page asked the movements ledgers for, read lazily like the resources do. */
interface Asked {
  coins: () => AccountingHistoryQuery | undefined;
  lives: () => AccountingHistoryQuery | undefined;
}

async function open(
  url: string,
  options: Options = {},
): Promise<{ host: HTMLElement; asked: Asked; harness: RouterTestingHarness }> {
  const asked = {} as Asked;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'accounting', children: ACCOUNTING_ROUTES }]),
      {
        provide: AccountingService,
        useValue: {
          userAccounting: stubResource(
            options.accounting?.error ? undefined : USER_ACCOUNTING_MOCK,
            options.accounting,
          ),
          equipItem: vi.fn(),
          unequipItem: vi.fn(),
        },
      },
      {
        provide: AccountingApiService,
        useValue: {
          myCoinsMovementsResource: (
            query: Asked['coins'],
          ): HttpResourceRef<CoinsPage | undefined> => {
            asked.coins = query;
            return stubResource(options.coins ?? movementsPage([], 0));
          },
          myLivesMovementsResource: (
            query: Asked['lives'],
          ): HttpResourceRef<LivesPage | undefined> => {
            asked.lives = query;
            return stubResource(options.lives ?? movementsPage([], 0));
          },
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, AccountingPageComponent);
  harness.detectChanges();
  return { host: harness.routeNativeElement!, asked, harness };
}

describe('AccountingPageComponent', () => {
  describe('truncated movements', () => {
    it('warns when a ledger has more movements than were loaded', async () => {
      const { host } = await open('/accounting', {
        coins: movementsPage([coin('a')], 350),
      });

      expect(host.querySelector('.notice')?.textContent).toContain('200');
    });

    it('stays quiet when every movement of the period was loaded', async () => {
      const { host } = await open('/accounting', {
        coins: movementsPage([coin('a')], 1),
      });

      expect(host.querySelector('.notice')).toBeNull();
    });
  });
});
