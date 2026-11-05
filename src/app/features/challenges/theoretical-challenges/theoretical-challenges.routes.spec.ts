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

import { AuthService } from '../../../core/auth/auth.service';
import { BreadcrumbPath } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import {
  CapabilityLoadState,
  UserCapabilitiesService,
} from '../../../core/services/user-capabilities.service';
import { unsavedChangesGuard } from '../../../core/guards/unsaved-changes.guard';
import { fakeTokenStore, runCanMatchGuard } from '../../../testing/route-guard.testing';
import { cohortProfessorGuard } from '../../courses/data-access/cohort-professor.guard';
import { localRoleGuard, THEORETICAL_CHALLENGES_ROUTES } from './theoretical-challenges.routes';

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
  ':challengeId/rectify': 'Rectificar respuestas',
  'quizzes/:contentId/preview': 'Vista previa',
  'history/:challengeId': 'Historial del cuestionario',
  integrity: 'Revisión de integridad',
  'integrity/:evaluationId': 'Detalle de integridad',
  'recalculation-conflicts': 'Conflictos de recálculo',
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

/**
 * The screens gated by the catalogue code of their action: the role is the fallback while the
 * snapshot is unknown, the code decides once it is ready.
 */
const EXPECTED_GATES: Record<string, { role: Role; permission: string }> = {
  generator: { role: 'PROFESSOR', permission: 'llm.generation.write' },
  [DRAFT_REVIEW_PATH]: { role: 'PROFESSOR', permission: 'llm.generation.write' },
  'attempts/:attemptId': { role: 'STUDENT', permission: 'theoretical-challenge.attempt.write' },
  'attempts/:attemptId/review': {
    role: 'STUDENT',
    permission: 'theoretical-challenge.attempt.read',
  },
};

describe('theoretical screens gated by a catalogue code', () => {
  const tokenStore = fakeTokenStore();
  const snapshotState = signal<CapabilityLoadState>('ready');
  const grants = new Set<string>();

  beforeEach(() => {
    tokenStore.authenticated.set(true);
    snapshotState.set('ready');
    grants.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: tokenStore },
        {
          provide: UserCapabilitiesService,
          useValue: {
            state: snapshotState,
            has: (permission: string): boolean => grants.has(permission),
            ensureLoaded: (): Observable<CapabilityLoadState> => of(snapshotState()),
          },
        },
      ],
    });
  });

  for (const [path, { role, permission }] of Object.entries(EXPECTED_GATES)) {
    const guard = (): unknown =>
      runCanMatchGuard(ROUTES.find(route => route.path === path)?.canMatch?.[0]);

    it(`opens ${path} with ${permission} once the snapshot is ready`, () => {
      tokenStore.role.set(role);
      expect(guard() instanceof UrlTree).toBe(true);

      grants.add(permission);
      expect(guard()).toBe(true);
    });

    it(`falls back to the ${role} role for ${path} while the snapshot is unknown`, () => {
      snapshotState.set('error');
      tokenStore.role.set(role);
      expect(guard()).toBe(true);

      tokenStore.role.set(role === 'STUDENT' ? 'PROFESSOR' : 'STUDENT');
      expect(guard() instanceof UrlTree).toBe(true);
    });
  }
});

describe('theoretical challenge authorization', () => {
  const role = signal<Role | undefined>(undefined);
  const tokenStore = {
    hasAnyRole: (allowed: Role[]): boolean => {
      const current = role();
      return current !== undefined && allowed.includes(current);
    },
  };

  beforeEach(() => {
    role.set(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: TokenStoreService, useValue: tokenStore },
        // AuthService keeps the legacy role names; the guard must not read them.
        { provide: AuthService, useValue: { roles: signal('teacher') } },
      ],
    });
  });

  // Quien entra lo decide la capacidad `readTheoreticalChallenges` (tabla de permissions.service.spec.ts:
  // PROFESSOR, GESTOR y ADMIN); acá se verifica que el compositor y el historial la usen.
  it('protege el compositor y el historial con permissionGuard', () => {
    for (const path of ['authoring/:challengeId', 'history/:challengeId']) {
      const route = ROUTES.find(candidate => candidate.path === path);
      expect(route?.canMatch?.length).toBe(1);
      expect(route?.canActivate).toBeUndefined();
    }
  });

  for (const required of ['PROFESSOR', 'STUDENT'] as const) {
    it(`allows the ${required} role`, () => {
      role.set(required);
      expect(TestBed.runInInjectionContext(() => localRoleGuard(required)())).toBe(true);
    });

    for (const actual of [
      undefined,
      'ADMIN',
      required === 'PROFESSOR' ? 'STUDENT' : 'PROFESSOR',
    ] as const) {
      it(`denies ${actual ?? 'missing role'} when ${required} is required`, () => {
        role.set(actual);
        const result = TestBed.runInInjectionContext(() => localRoleGuard(required)());
        expect(result instanceof UrlTree).toBe(true);
        expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/dashboard');
      });
    }
  }

  for (const route of ROUTES.filter(route => route.loadComponent)) {
    it(`protects the mounted ${route.path} route`, () => {
      if (route.canMatch) {
        // A capability decides, see permissions.service.spec.ts.
        expect(route.canMatch.length).toBe(1);
        // HU123: the review of a request also checks the course, after the capability.
        expect(route.canActivate?.length).toBe(route.path === DRAFT_REVIEW_PATH ? 1 : undefined);
        return;
      }
      const required = 'PROFESSOR';
      expect(route.canActivate?.length).toBe(1);
      const guard = route.canActivate![0] as () => true | UrlTree;
      role.set(required);
      expect(TestBed.runInInjectionContext(guard)).toBe(true);
      role.set('STUDENT');
      expect(TestBed.runInInjectionContext(guard) instanceof UrlTree).toBe(true);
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
      route => route.redirectTo !== undefined && route.canActivate !== undefined,
    ).map(route => route.path);

    expect(guardedRedirects).toEqual([]);
  });

  it('lands the empty path and the old global queue on the challenge catalog, the queue now living in the course (HU36)', () => {
    const root = THEORETICAL_CHALLENGES_ROUTES.find(route => route.path === '');
    const queue = THEORETICAL_CHALLENGES_ROUTES.find(route => route.path === 'corrections');

    expect(root?.redirectTo).toBe('/challenges');
    expect(queue?.redirectTo).toBe('/challenges');
    expect(queue?.loadComponent).toBeUndefined();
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

  it('sends the shortcut to a new quiz to the challenge form, never to a made-up challenge', () => {
    const shortcut = ROUTES.find(route => route.path === 'quizzes/new');
    const authoring = ROUTES.find(route => route.path === 'authoring/:challengeId');

    expect(shortcut?.redirectTo).toBe('/challenges/new');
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

  it('starts the trail of the generator at its own group, not at the challenges of its URL', () => {
    const group = ROUTES.find(route =>
      route.children?.some(child => child.path === 'generator/:cohortId/requests/:requestId'),
    );

    expect(group?.data?.['breadcrumbRoot']).toBe(true);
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
