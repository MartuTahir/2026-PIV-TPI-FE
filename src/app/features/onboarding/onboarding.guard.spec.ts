import { TestBed } from '@angular/core/testing';
import { UrlTree, provideRouter } from '@angular/router';

import { TokenStoreService } from '../../core/services/token-store.service';
import { onboardingGuard } from './onboarding.guard';

function setup(
  claims: Record<string, unknown> | null,
  onboardingPending: boolean,
  termsOwed = false,
): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: TokenStoreService,
        useValue: {
          claims: (): Record<string, unknown> | null => claims,
          onboardingPending: (): boolean => onboardingPending,
          termsReacceptanceRequired: (): boolean => termsOwed,
        },
      },
    ],
  });
}

function run(url: string): unknown {
  return TestBed.runInInjectionContext(() => onboardingGuard({} as never, { url } as never));
}

describe('onboardingGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lets a pending onboarding through', () => {
    setup({ onb: true }, true);

    expect(run('/onboarding/github')).toBe(true);
  });

  it('sends an account that still owes the terms to them first', () => {
    setup({ onb: true }, true, true);

    const result = run('/onboarding');

    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/accept-terms');
  });

  it('lets an unknown session through: the backend is the real gate', () => {
    setup(null, false);

    expect(run('/onboarding/github')).toBe(true);
  });

  it('sends a completed account to the dashboard', () => {
    setup({ onb: false }, false);

    const result = run('/onboarding/github');

    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/dashboard');
  });

  it('exempts the OAuth callback so a profile re-link can finish', () => {
    setup({ onb: false }, false);

    expect(run('/onboarding/github/callback?code=c&state=s')).toBe(true);
  });
});
