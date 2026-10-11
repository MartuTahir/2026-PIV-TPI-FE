import { Type } from '@angular/core';
import { Route } from '@angular/router';

import { AUTH_ROUTES } from './auth.routes';
import { InvitationPageComponent } from './pages/invitation-page/invitation-page.component';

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
});
