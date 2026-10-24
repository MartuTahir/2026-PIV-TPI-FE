import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/auth/auth.service';
import { provideFakeI18n } from '../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../core/services/token-store.service';

import { AUTH_ROUTES } from './auth.routes';
import { InvitationPageComponent } from './pages/invitation-page/invitation-page.component';
import { AuthStage } from './ui/auth-stage/auth-stage';

function routeAt(path: string): Route {
  const route = AUTH_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Route "${path}" is not defined`);
  }
  return route;
}

describe('AUTH_ROUTES', () => {
  it('registers the invitation magic link as a public route without guards', () => {
    const invitation = routeAt('invitation');

    expect(invitation.canActivate).toBeUndefined();
    expect(invitation.canMatch).toBeUndefined();
  });

  it('lazy loads the invitation acceptance page', async () => {
    const loadComponent = routeAt('invitation').loadComponent;
    if (!loadComponent) {
      throw new Error('invitation is not lazy loaded');
    }

    expect((await loadComponent()) as Type<unknown>).toBe(InvitationPageComponent);
  });

  it('keeps the other public email links unguarded', () => {
    expect(routeAt('activate').canActivate).toBeUndefined();
    expect(routeAt('reset').canActivate).toBeUndefined();
  });

  for (const authenticated of [true, false]) {
    it(`opens password recovery with an ${authenticated ? 'active' : 'absent'} session`, async () => {
      TestBed.configureTestingModule({
        providers: [
          provideRouter(AUTH_ROUTES),
          provideFakeI18n(),
          { provide: AuthService, useValue: {} },
          {
            provide: TokenStoreService,
            useValue: { isAuthenticated: (): boolean => authenticated },
          },
        ],
      });
      const harness = await RouterTestingHarness.create();

      // The page renders inside the shared stage, which is the routed component.
      await harness.navigateByUrl('/forgot-password', AuthStage);

      expect(TestBed.inject(Router).url).toBe('/forgot-password');
      expect(harness.routeNativeElement?.querySelector('form')).not.toBeNull();
    });
  }
});
