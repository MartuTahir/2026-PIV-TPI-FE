import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { routes } from './app.routes';
import { provideSpanishI18n } from './core/i18n/i18n-testing';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';
import { TokenStoreService } from './core/services/token-store.service';

/**
 * Navigates the REAL route table, so wiring mistakes that unit-tested guards
 * cannot see show up here: an unmounted routes file, a redirect to a path that
 * does not exist, or a guard that drops a single-use token from an email link.
 * No router-outlet is rendered, so pages are resolved but never instantiated.
 */
async function navigateAs(
  authenticated: boolean,
  url: string,
  gates: { onboardingPending?: boolean; termsReacceptanceRequired?: boolean } = {},
): Promise<string> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(),
      provideHttpClientTesting(),
      // The section routes title the tab from the sidebar names, read through I18nPort.
      provideSpanishI18n(),
      {
        provide: TokenStoreService,
        useValue: {
          isAuthenticated: (): boolean => authenticated,
          roles: (): string[] => ['STUDENT'],
          isAdmin: (): boolean => false,
          hasAnyRole: (): boolean => false,
          accountStatus: (): string | null => (authenticated ? 'ACTIVE' : null),
          mustChangePassword: (): boolean => false,
          onboardingPending: (): boolean => gates.onboardingPending ?? false,
          termsReacceptanceRequired: (): boolean => gates.termsReacceptanceRequired ?? false,
          claims: (): Record<string, unknown> | null =>
            authenticated ? { onb: gates.onboardingPending ?? false } : null,
        },
      },
    ],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  return router.url;
}

/** Whether the route the router settled on renders inside the navbar shell. */
function shellMatched(): boolean {
  let route = TestBed.inject(Router).routerState.snapshot.root;
  for (;;) {
    if (route.component === MainLayoutComponent) return true;
    const child = route.firstChild;
    if (!child) return false;
    route = child;
  }
}

const AUTH_SCREENS = ['/login', '/verify-code', '/resend-activation'];
const PUBLIC_SCREENS = [
  '/forgot-password',
  '/activate?token=abc',
  '/reset?token=abc',
  '/secondary-email?token=abc',
];
const GATE_SCREENS = ['/account-pending', '/change-password', '/accept-terms'];
const GITHUB_RETURNS = [
  '/onboarding/github/callback?code=c&state=s',
  '/vinculacion/callback?code=c&state=s',
];

describe('app routes', () => {
  afterEach(() => TestBed.resetTestingModule());

  describe('anonymous visitor', () => {
    for (const url of AUTH_SCREENS) {
      it(`reaches the auth screen ${url}`, async () => {
        expect(await navigateAs(false, url)).toBe(url);
      });
    }

    for (const url of PUBLIC_SCREENS) {
      it(`reaches the public screen ${url} with its URL intact`, async () => {
        expect(await navigateAs(false, url)).toBe(url);
      });
    }

    for (const url of [...GATE_SCREENS, '/dashboard', '/attempts']) {
      it(`is sent to login from ${url}`, async () => {
        expect(await navigateAs(false, url)).toBe(
          `/login?returnUrl=${encodeURIComponent(url)}&reason=not-authenticated`,
        );
      });
    }

    it('sends the old attempt history path to its own screen', async () => {
      expect(await navigateAs(false, '/challenges/attempts')).toBe(
        `/login?returnUrl=${encodeURIComponent('/attempts')}&reason=not-authenticated`,
      );
    });

    for (const url of ['/register', '/register/confirmation']) {
      it(`has no self-registration: ${url} is an unknown path`, async () => {
        expect(await navigateAs(false, url)).toBe(url);
      });
    }

    it('stays on the not-found page for an unknown path', async () => {
      expect(await navigateAs(false, '/does-not-exist')).toBe('/does-not-exist');
    });

    it('sees the public not-found page, outside the shell', async () => {
      await navigateAs(false, '/does-not-exist');

      expect(shellMatched()).toBe(false);
    });
  });

  describe('authenticated visitor', () => {
    for (const url of ['/', ...AUTH_SCREENS]) {
      it(`is sent to the dashboard from ${url}`, async () => {
        expect(await navigateAs(true, url)).toBe('/dashboard');
      });
    }

    it('stays on the not-found page for an unknown path', async () => {
      expect(await navigateAs(true, '/does-not-exist')).toBe('/does-not-exist');
    });

    it('keeps the shell around the not-found page', async () => {
      await navigateAs(true, '/does-not-exist');

      expect(shellMatched()).toBe(true);
    });

    for (const url of ['/accounting', '/accounting/movements', '/accounting/inventory']) {
      it(`titles the tab of ${url} after its sidebar entry, as the other sections do`, async () => {
        expect(await navigateAs(true, url)).toBe(url);
        expect(TestBed.inject(Title).getTitle()).toBe('Inventario');
      });
    }

    for (const url of PUBLIC_SCREENS) {
      it(`still reaches the public screen ${url} with its URL intact`, async () => {
        expect(await navigateAs(true, url)).toBe(url);
      });
    }

    for (const url of GATE_SCREENS) {
      it(`reaches the gate screen ${url}`, async () => {
        expect(await navigateAs(true, url)).toBe(url);
      });
    }

    for (const url of GITHUB_RETURNS) {
      it(`returns from GitHub to ${url} during onboarding`, async () => {
        expect(await navigateAs(true, url, { onboardingPending: true })).toBe(url);
      });
    }

    it('is sent to /accept-terms when the active version blocks it', async () => {
      expect(await navigateAs(true, '/dashboard', { termsReacceptanceRequired: true })).toBe(
        '/accept-terms',
      );
    });

    it('cannot re-enter the onboarding flow once the backend closed it', async () => {
      expect(await navigateAs(true, '/onboarding/github', { onboardingPending: false })).toBe(
        '/dashboard',
      );
    });

    it('still processes the OAuth callback once onboarding is closed', async () => {
      const url = '/onboarding/github/callback?code=c&state=s';
      expect(await navigateAs(true, url, { onboardingPending: false })).toBe(url);
    });
  });
});
