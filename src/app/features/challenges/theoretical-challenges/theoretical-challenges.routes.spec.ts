import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanMatchFn,
  PartialMatchRouteSnapshot,
  Route,
  convertToParamMap,
  provideRouter,
  Router,
  UrlTree,
} from '@angular/router';

import { BreadcrumbPath } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { UserCapabilitiesService } from '../../../core/services/user-capabilities.service';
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
  'teacher/attempts/:attemptId': 'Entrega del intento',
  corrections: 'Corrección de preguntas abiertas',
  ':challengeId/rectify': 'Rectificar respuestas',
  'quizzes/:contentId/preview': 'Vista previa',
  integrity: 'Revisión de integridad',
  'integrity/:evaluationId': 'Detalle de integridad',
  'recalculation-conflicts': 'Conflictos de recálculo',
};

/**
 * What each mounted screen asks: the role of the pack that holds it by default and the catalogue code
 * the backend checks on the endpoints the screen calls (`registry/generated/permissions.json`).
 */
const ACCESS: Record<string, { role: Role; code: string }> = {
  generator: { role: 'PROFESSOR', code: 'theoretical-challenge.item.write' },
  'generator/:cohortId/requests/:requestId': {
    role: 'PROFESSOR',
    code: 'theoretical-challenge.item.write',
  },
  quizzes: { role: 'PROFESSOR', code: 'theoretical-challenge.content.write' },
  'quizzes/:contentId/preview': { role: 'PROFESSOR', code: 'theoretical-challenge.content.write' },
  'authoring/:challengeId': { role: 'PROFESSOR', code: 'theoretical-challenge.content.write' },
  'attempts/:attemptId': { role: 'STUDENT', code: 'theoretical-challenge.attempt.write' },
  'attempts/:attemptId/review': { role: 'STUDENT', code: 'theoretical-challenge.attempt.read' },
  'teacher/attempts/:attemptId': {
    role: 'PROFESSOR',
    code: 'theoretical-challenge.correction.write',
  },
  corrections: { role: 'PROFESSOR', code: 'theoretical-challenge.correction.write' },
  ':challengeId/rectify': { role: 'PROFESSOR', code: 'theoretical-challenge.correction.write' },
  'recalculation-conflicts': { role: 'PROFESSOR', code: 'theoretical-challenge.correction.write' },
  integrity: { role: 'PROFESSOR', code: 'theoretical-challenge.integrity.read' },
  'integrity/:evaluationId': { role: 'PROFESSOR', code: 'theoretical-challenge.integrity.read' },
};

/** Every route, whichever group it sits in. */
const flat = (routes: readonly Route[]): Route[] =>
  routes.flatMap(route => [route, ...flat(route.children ?? [])]);
const ROUTES = flat(THEORETICAL_CHALLENGES_ROUTES);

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
  const role = signal<Role | undefined>(undefined);
  const organizationId = signal<string | null>('org-1');
  const state = signal<'loading' | 'ready' | 'error'>('error');
  const codes = signal<readonly string[]>([]);
  const tokenStore = {
    isAuthenticated: (): boolean => true,
    organizationId: (): string | null => organizationId(),
    hasAnyRole: (allowed: Role[]): boolean => {
      const current = role();
      return current !== undefined && allowed.includes(current);
    },
  };
  const capabilities = {
    state: (): 'loading' | 'ready' | 'error' => state(),
    has: (code: string): boolean => codes().includes(code),
  };

  beforeEach(() => {
    role.set(undefined);
    organizationId.set('org-1');
    state.set('error');
    codes.set([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: TokenStoreService, useValue: tokenStore },
        { provide: UserCapabilitiesService, useValue: capabilities },
      ],
    });
  });

  /** Runs the route guard the way the router does and says whether the screen is offered. */
  const matches = (route: Route): boolean | UrlTree =>
    TestBed.runInInjectionContext(() =>
      (route.canMatch![0] as CanMatchFn)(route, [], {} as PartialMatchRouteSnapshot),
    ) as boolean | UrlTree;

  for (const route of ROUTES.filter(route => route.loadComponent)) {
    it(`HU112 - ${route.path}: guarded by one capability, not by a role read in the guard`, () => {
      expect(ACCESS[route.path!]).toBeDefined();
      expect(route.canMatch?.length).toBe(1);
      // HU123: the review of a request also checks the course, after the capability.
      expect(route.canActivate?.length ?? 0).toBe(route.path === DRAFT_REVIEW_PATH ? 1 : 0);
    });

    it(`HU112 - ${route.path}: with the snapshot ready, the catalogue code decides`, () => {
      const { role: pack, code } = ACCESS[route.path!];
      role.set(pack);
      state.set('ready');

      codes.set([code]);
      expect(matches(route)).toBe(true);

      codes.set([]);
      const denied = matches(route);
      expect(denied instanceof UrlTree).toBe(true);
      expect(TestBed.inject(Router).serializeUrl(denied as UrlTree)).toBe('/dashboard');
    });

    it(`HU112 - ${route.path}: without a snapshot, the role of the pack keeps the access`, () => {
      const { role: pack } = ACCESS[route.path!];
      state.set('error');

      role.set(pack);
      expect(matches(route)).toBe(true);

      role.set(pack === 'STUDENT' ? 'PROFESSOR' : 'STUDENT');
      expect(matches(route) instanceof UrlTree).toBe(true);
    });

    it(`HU112 - ${route.path}: an account without organization is not offered the screen`, () => {
      const { role: pack, code } = ACCESS[route.path!];
      role.set(pack);
      state.set('ready');
      codes.set([code]);
      organizationId.set(null);

      expect(matches(route) instanceof UrlTree).toBe(true);
    });

    it(`resolves the ${route.path} route title to its translated heading`, () => {
      expect(typeof route.title).toBe('function');
      const resolved = TestBed.runInInjectionContext(() => (route.title as () => string)());
      expect(resolved.trim().length).toBeGreaterThan(0);
      expect(resolved).toBe(EXPECTED_TITLES[route.path!]);
    });
  }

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

    expect(review?.canActivate?.[0]).toBe(cohortProfessorGuard);
  });

  it('mounts the AI generator routes now that it is offered (HU85, HU86/HU87, HU120)', () => {
    const paths = ROUTES.map(route => route.path);

    expect(paths).toContain('generator');
    expect(paths).toContain('generator/:cohortId/requests/:requestId');
  });

  it('keeps the shortcut to a new quiz behind the capability guard of the authoring route', () => {
    const shortcut = ROUTES.find(route => route.path === 'quizzes/new');
    const authoring = ROUTES.find(route => route.path === 'authoring/:challengeId');

    expect(shortcut?.redirectTo).toMatch(/^authoring\//);
    expect(authoring?.canMatch?.length).toBe(1);
  });

  it('sends the crumb of each group to a screen the group contains', () => {
    const screens = new Set(ROUTES.filter(route => route.loadComponent).map(route => route.path));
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
