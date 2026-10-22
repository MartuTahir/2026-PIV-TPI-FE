import { TestBed } from '@angular/core/testing';
import { Route, provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { CHALLENGES_ROUTES } from './challenges.routes';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { ChallengeListPageComponent } from './pages/challenge-list-page/challenge-list-page.component';

/** Every route, whichever group it sits in. */
const flat = (routes: readonly Route[]): Route[] =>
  routes.flatMap(route => [route, ...flat(route.children ?? [])]);
const ROUTES = flat(CHALLENGES_ROUTES);

describe('CHALLENGES_ROUTES titles', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideSpanishI18n()],
    });
  });

  it('keeps the catalog root and detail paths unchanged', () => {
    const catalog = ROUTES.find(route => route.path === '' && route.pathMatch === 'full');
    const detail = ROUTES.find(route => route.path === ':challengeId');

    expect(catalog?.component).toBe(ChallengeListPageComponent);
    expect(detail?.component).toBe(ChallengeDetailPageComponent);
  });

  it('offers no placeholder solve screen: students solve from the practical and theoretical flows', () => {
    expect(ROUTES.some(route => route.path === ':challengeId/submit')).toBe(false);
  });

  it('titles the catalog root with the localized catalog name', () => {
    const route = ROUTES.find(candidate => candidate.path === '' && candidate.pathMatch === 'full');

    expect(typeof route?.title).toBe('function');
    const title = TestBed.runInInjectionContext(() => (route?.title as () => string)());
    expect(title).toBe('Catálogo de desafíos');
  });

  it('titles the challenge detail with the localized edit name', () => {
    const route = ROUTES.find(candidate => candidate.path === ':challengeId');

    expect(typeof route?.title).toBe('function');
    const title = TestBed.runInInjectionContext(() => (route?.title as () => string)());
    expect(title).toBe('Edición de desafío');
  });

  it('gives every screen a breadcrumb title, its own or the one of the group it hangs from', () => {
    const untitled = (routes: readonly Route[], inherited = false, prefix = ''): string[] =>
      routes.flatMap(route => {
        const path = [prefix, route.path].filter(Boolean).join('/');
        const titled = inherited || route.title !== undefined;
        const own = (route.component || route.loadComponent) && !titled ? [path] : [];
        return [...own, ...untitled(route.children ?? [], titled, path)];
      });

    expect(untitled(CHALLENGES_ROUTES)).toEqual([]);
  });
});
