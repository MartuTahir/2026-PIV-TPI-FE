import { Route } from '@angular/router';

import { IA_GOVERNANCE_ROUTES } from './ia-governance.routes';

/** Screens of the console, with the title they inherit from the routes above them. */
function screens(routes: readonly Route[], inherited = false): Route[] {
  return routes.flatMap(route => {
    const titled = inherited || route.title !== undefined;
    return [
      ...(route.loadComponent ? [{ ...route, data: { titled } }] : []),
      ...screens(route.children ?? [], titled),
    ];
  });
}

describe('IA_GOVERNANCE_ROUTES', () => {
  it('gives every screen a breadcrumb, so the top bar is never empty', () => {
    const found = screens(IA_GOVERNANCE_ROUTES);

    expect(found.map(route => route.path)).toEqual(['calibration/:courseId']);
    expect(found.every(route => route.data?.['titled'] === true)).toBe(true);
  });

  it('keeps the paths notifications-service stamps into alerts', () => {
    const children = IA_GOVERNANCE_ROUTES[0].children ?? [];

    expect(children.map(route => route.path)).toContain('calibration/:courseId');
    // The alerts list is gone; its old links open the notifications, where the alerts arrive
    expect(children.find(route => route.path === 'alerts')?.redirectTo).toBe('/notifications');
  });
});
