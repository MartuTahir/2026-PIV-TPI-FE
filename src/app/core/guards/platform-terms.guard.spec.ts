import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { UrlTree, provideRouter } from '@angular/router';

import { ToastService } from '../services/toast.service';
import { TokenStoreService } from '../services/token-store.service';
import { platformTermsGuard } from './platform-terms.guard';

function run(termsOwed: boolean): unknown {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: TokenStoreService,
        useValue: { termsReacceptanceRequired: (): boolean => termsOwed },
      },
      { provide: ToastService, useValue: { toasts: (): unknown[] => [], info: vi.fn() } },
    ],
  });
  return TestBed.runInInjectionContext(() => platformTermsGuard({} as never, {} as never));
}

describe('platformTermsGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lets an account with no terms owed into the console', () => {
    expect(run(false)).toBe(true);
  });

  it('sends a platform account that owes the terms to the platform terms screen', () => {
    const result = run(true);

    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/platform/accept-terms');
  });
});
