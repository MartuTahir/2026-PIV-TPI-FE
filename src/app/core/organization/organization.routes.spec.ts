import { Route } from '@angular/router';

import { AUTHENTICATED_SHELL_ROUTE } from '../routing/authenticated-shell.routes';
import { ORGANIZATION_ROUTES, PLATFORM_ROUTES } from './organization.routes';

function routeAt(routes: readonly Route[], path: string): Route {
  const route = routes.find(candidate => candidate.path === path);
  if (!route) throw new Error(`Route "${path}" is not defined`);
  return route;
}

describe('organization routes', () => {
  it('loads auth and existing application features inside the organization context', () => {
    const root = routeAt(ORGANIZATION_ROUTES, '');
    const children = root.children ?? [];

    expect(root.canActivate).toBeDefined();
    expect(root.canActivateChild).toBeDefined();
    expect(children.some(route => route.loadChildren !== undefined)).toBe(true);
    expect(children).toContain(AUTHENTICATED_SHELL_ROUTE);
    expect(children.map(route => route.path)).toContain('attendance');
    expect(children.map(route => route.path)).toContain('harbor');
  });

  it('routes platform sign-in separately and keeps its landing within the platform guard', () => {
    const root = routeAt(PLATFORM_ROUTES, '');
    const children = root.children ?? [];
    const landing = children.find(route => route.path === '' && route.pathMatch === 'full');

    expect(root.canActivate).toBeDefined();
    expect(landing?.canActivate).toBeDefined();
    expect(landing?.loadComponent).toBeDefined();
    expect(children.some(route => route.loadChildren !== undefined)).toBe(true);
  });
});
