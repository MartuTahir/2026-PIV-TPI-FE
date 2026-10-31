import { TestBed } from '@angular/core/testing';
import { UrlTree, provideRouter } from '@angular/router';

import { TokenStoreService } from '../../core/services/token-store.service';
import { onboardingGuard } from './onboarding.guard';

function setup(claims: Record<string, unknown> | null, onboardingPending: boolean): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: TokenStoreService,
        useValue: {
          claims: (): Record<string, unknown> | null => claims,
          onboardingPending: (): boolean => onboardingPending,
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

  it('returns a completed organization account to its scoped dashboard', () => {
    setup({ onb: false }, false);

    const result = run('/o/tup/onboarding/github');

    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/o/tup/dashboard');
  });

  it('returns a completed platform account to the platform home', () => {
    setup({ onb: false }, false);

    const result = run('/platform/onboarding');

    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/platform');
  });

  it('exempts the OAuth callback so a profile re-link can finish', () => {
    setup({ onb: false }, false);

    expect(run('/onboarding/github/callback?code=c&state=s')).toBe(true);
  });
});
