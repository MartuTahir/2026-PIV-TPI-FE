import { Provider, Signal, signal } from '@angular/core';
import { vi } from 'vitest';
import {
  CourseWallet,
  MarketHeaderDataService,
} from '../features/marketplace/data-access/market-header-data.service';

/**
 * Isolates page tests from the independently tested shared header HTTP boundary. `wallet` is
 * the account of whichever course the page opens: `undefined` loading, `null` failed.
 */
export function provideMarketHeaderTesting(
  wallet: Signal<CourseWallet | null | undefined> = signal(undefined),
  reloadAccount: () => void = vi.fn(),
): Provider {
  return {
    provide: MarketHeaderDataService,
    useValue: {
      assigned: { error: signal(undefined), reload: vi.fn() },
      courses: signal([]),
      openAccount: vi.fn(),
      walletOf: () => wallet(),
      reloadAccount,
    },
  };
}
