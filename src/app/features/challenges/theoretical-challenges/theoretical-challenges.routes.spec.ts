import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Route,
  convertToParamMap,
  provideRouter,
  Router,
  UrlTree,
} from '@angular/router';
import { Observable, of } from 'rxjs';

import { BreadcrumbPath } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import {
  CapabilityLoadState,
  UserCapabilitiesService,
} from '../../../core/services/user-capabilities.service';
import { fakeTokenStore, runCanMatchGuard } from '../../../testing/route-guard.testing';
import { cohortProfessorGuard } from '../../courses/data-access/cohort-professor.guard';
import { unsavedChangesGuard } from '../data-access/unsaved-changes.guard';
import { THEORETICAL_CHALLENGES_ROUTES } from './theoretical-challenges.routes';

/** HU86/HU87: the review of a generated draft. */
const DRAFT_REVIEW_PATH = 'generator/:cohortId/requests/:requestId';

const EXPECTED_TITLES: Record<string, string> = {
  generator: 'Generar preguntas con IA',
  'generator/:cohortId/requests/:requestId': 'Revisar preguntas generadas',
  quizzes: 'Mis desafíos teóricos',
  'authoring/:challengeId': 'Mi cuestionario',
  'attempts/:attemptId': 'Desafío teórico',
  'attempts/:attemptId/review': 'Mis respuestas',
  corrections: 'Corrección de preguntas abiertas',
  ':challengeId/rectify': 'Rectificar respuestas',
  'quizzes/:contentId/preview': 'Vista previa',
  integrity: 'Revisión de integridad',
  'integrity/:evaluationId': 'Detalle de integridad',
};

/**
 * Who each screen lets in: develop's role (the fallback while the snapshot is unknown) and the
 * catalogue code of the action the screen exists for (what decides once the snapshot is ready).
 */
const EXPECTED_GATES: Record<string, { role: Role; permission: string }> = {
  generator: { role: 'PROFESSOR', permission: 'llm.generation.write' },
  'generator/:cohortId/requests/:requestId': {
    role: 'PROFESSOR',
    permission: 'llm.generation.write',
  },
  quizzes: { role: 'PROFESSOR', permission: 'practical-challenge.challenge.write' },
  'quizzes/:contentId/preview': {
    role: 'PROFESSOR',
    permission: 'practical-challenge.challenge.write',
  },
  'authoring/:challengeId': {
    role: 'PROFESSOR',
    permission: 'practical-challenge.challenge.write',
  },
  'attempts/:attemptId': { role: 'STUDENT', permission: 'theoretical-challenge.attempt.write' },
  'attempts/:attemptId/review': {
    role: 'STUDENT',
    permission: 'theoretical-challenge.attempt.read',
  },
  corrections: { role: 'PROFESSOR', permission: 'theoretical-challenge.correction.write' },
  ':challengeId/rectify': {
    role: 'PROFESSOR',
    permission: 'theoretical-challenge.correction.write',
  },
  integrity: { role: 'PROFESSOR', permission: 'theoretical-challenge.integrity.write' },
  'integrity/:evaluationId': {
    role: 'PROFESSOR',
    permission: 'theoretical-challenge.integrity.write',
  },
};

const ROLES: readonly Role[] = ['STUDENT', 'PROFESSOR', 'GESTOR', 'ADMIN'];

/** Every route, whichever group it sits in. */
const flat = (routes: readonly Route[]): Route[] =>
  routes.flatMap(route => [route, ...flat(route.children ?? [])]);
const ROUTES = flat(THEORETICAL_CHALLENGES_ROUTES);
const SCREENS = ROUTES.filter(route => route.loadComponent);

/** A grouping route snapshot with the params of its child and the query params of the URL. */
const snapshot = (
  childParams: Record<string, string> = {},
  queryParams: Record<string, string> = {},
): ActivatedRouteSnapshot =>
  ({
    firstChild: { paramMap: convertToParamMap(childParams) },
    queryParamMap: convertToParamMap(queryParams),
  }) as unknown as ActivatedRouteSnapshot;

/** Where the crumb of a grouping route goes, whether its path is fixed or built from the route. */
const crumbOf = (group: Route, route: ActivatedRouteSnapshot): string => {
  const path = group.data?.['breadcrumbPath'] as BreadcrumbPath;
  return typeof path === 'function' ? path(route) : path;
};

describe('theoretical challenge authorization', () => {
  const tokenStore = fakeTokenStore();
  const snapshotState = signal<CapabilityLoadState>('error');
  const grants = new Set<string>();
  const capabilities = {
    state: snapshotState,
    has: (permission: string): boolean => grants.has(permission),
    ensureLoaded: (): Observable<CapabilityLoadState> => of(snapshotState()),
  };

  /** Runs the only `canMatch` guard of a screen and says whether it lets the session in. */
  const lets = (route: Route): boolean => {
    expect(route.canMatch?.length).toBe(1);
    const result = runCanMatchGuard(route.canMatch![0]);
    if (result === true) return true;
    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/dashboard');
    return false;
  };

  beforeEach(() => {
    tokenStore.role.set(undefined);
    tokenStore.authenticated.set(true);
    snapshotState.set('error');
    grants.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: TokenStoreService, useValue: tokenStore },
        { provide: UserCapabilitiesService, useValue: capabilities },
      ],
    });
  });

  it('gates every screen it mounts, and only those', () => {
    expect(SCREENS.map(route => route.path).sort()).toEqual(Object.keys(EXPECTED_GATES).sort());
  });

  for (const route of SCREENS) {
    const gate = EXPECTED_GATES[route.path!];

    it(`keeps the ${route.path} route for the ${gate.role} role of develop while the snapshot is unknown`, () => {
      for (const role of ROLES) {
        tokenStore.role.set(role);
        expect(lets(route)).toBe(role === gate.role);
      }
    });

    it(`opens the ${route.path} route with ${gate.permission} once the snapshot is ready`, () => {
      tokenStore.role.set(gate.role);
      snapshotState.set('ready');
      expect(lets(route)).toBe(false);

      grants.add(gate.permission);
      expect(lets(route)).toBe(true);
    });

    it(`resolves the ${route.path} route title to its translated heading`, () => {
      expect(typeof route.title).toBe('function');
      const resolved = TestBed.runInInjectionContext(() => (route.title as () => string)());
      expect(resolved.trim().length).toBeGreaterThan(0);
      expect(resolved).toBe(EXPECTED_TITLES[route.path!]);
    });
  }

  it('hands an anonymous visitor to the auth guard so the deep link survives login', () => {
    tokenStore.authenticated.set(false);

    for (const route of SCREENS) expect(runCanMatchGuard(route.canMatch![0])).toBe(true);
  });

  it('no longer gates any screen by role alone in canActivate', () => {
    const roleGated = SCREENS.filter(route =>
      (route.canActivate ?? []).some(guard => guard !== cohortProfessorGuard),
    ).map(route => route.path);

    expect(roleGated).toEqual([]);
  });

  it('never puts a guard on a redirect, which the router rejects for the whole slice (NG04014)', () => {
    const guardedRedirects = ROUTES.filter(
      route =>
        route.redirectTo !== undefined &&
        (route.canActivate !== undefined || route.canMatch !== undefined),
    ).map(route => route.path);

    expect(guardedRedirects).toEqual([]);
  });

  it('lands the empty path on the pending corrections, the only tab left (HU36)', () => {
    const root = THEORETICAL_CHALLENGES_ROUTES.find(route => route.path === '');

    expect(root?.redirectTo).toBe('corrections');
  });

  it('lets into the review of a request only a professor of its course (HU123)', () => {
    const review = ROUTES.find(route => route.path === DRAFT_REVIEW_PATH);

    expect(review?.canActivate).toEqual([cohortProfessorGuard]);
  });

  it('mounts the AI generator routes now that it is offered (HU85, HU86/HU87, HU120)', () => {
    const paths = ROUTES.map(route => route.path);

    expect(paths).toContain('generator');
    expect(paths).toContain('generator/:cohortId/requests/:requestId');
  });

  it('keeps the shortcut to a new quiz behind the guard of the authoring route', () => {
    const shortcut = ROUTES.find(route => route.path === 'quizzes/new');
    const authoring = ROUTES.find(route => route.path === 'authoring/:challengeId');

    expect(shortcut?.redirectTo).toMatch(/^authoring\//);
    expect(authoring?.canMatch?.length).toBe(1);
  });

  it('sends the crumb of each group to a screen the group contains', () => {
    const screens = new Set(SCREENS.map(route => route.path));
    const groups = ROUTES.filter(route => route.data?.['breadcrumbPath'] !== undefined);

    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const target = crumbOf(group, snapshot())
        .replace('/challenges/theoretical/', '')
        .split('?')[0];
      expect(screens.has(target)).toBe(true);
    }
  });

  it('sends the crumb of the generator group to the generator of the same course (HU120)', () => {
    const group = ROUTES.find(route =>
      route.children?.some(child => child.path === 'generator/:cohortId/requests/:requestId'),
    )!;

    // From the review of a request, the course is the one of its route.
    expect(crumbOf(group, snapshot({ cohortId: 'c-7' }))).toBe(
      '/challenges/theoretical/generator?course=c-7',
    );
    // From the generator itself, the course is the one it opened with.
    expect(crumbOf(group, snapshot({}, { course: 'c-7' }))).toBe(
      '/challenges/theoretical/generator?course=c-7',
    );
  });

  it('asks before leaving a quiz being composed with unsaved changes', () => {
    const route = ROUTES.find(candidate => candidate.path === 'authoring/:challengeId');

    expect(route?.canDeactivate).toEqual([unsavedChangesGuard]);
  });

  it('HU111 - keeps the question bank and its editor only inside the course', () => {
    const paths = ROUTES.map(route => route.path);

    expect(paths).not.toContain('bank');
    expect(paths).not.toContain('questions/new');
    expect(paths).not.toContain('questions/:itemId/edit');
  });
});
