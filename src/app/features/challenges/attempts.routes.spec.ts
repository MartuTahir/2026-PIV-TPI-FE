import { Route } from '@angular/router';

import { ATTEMPTS_ROUTES } from './attempts.routes';

/** Every route, whichever group it sits in. */
const flat = (routes: readonly Route[]): Route[] =>
  routes.flatMap(route => [route, ...flat(route.children ?? [])]);

describe('ATTEMPTS_ROUTES', () => {
  const screens = flat(ATTEMPTS_ROUTES).filter(route => route.loadComponent);

  it('has the list and the review of an attempt', () => {
    expect(screens.map(route => route.path)).toEqual(['', ':attemptId/review']);
  });

  it('keeps the guard of the student on every screen', () => {
    for (const route of screens) expect(route.canMatch?.length).toBe(1);
  });

  it('hangs the review from Mis intentos, whose crumb goes to the list', () => {
    const group = ATTEMPTS_ROUTES.find(route => route.children);

    expect(group?.title).toBeDefined();
    expect(group?.data?.['breadcrumbPath']).toBe('/attempts');
    expect(group?.children?.map(route => route.path)).toEqual(['', ':attemptId/review']);
  });
});
