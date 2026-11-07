import { CanActivateFn, Route, Routes } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { routes } from '../../app.routes';
import { authGuard, platformGuard } from '../auth/auth.guard';
import { permissionGuardCapability } from '../guards/permission.guard';
import { organizationSessionGuard } from '../organization/organization-context.guard';

/**
 * Guards that turn an anonymous visitor away. `permissionGuard` is deliberately not one of them:
 * for an anonymous visitor it matches the route on purpose, so the shell's `authGuard` can build
 * the login `returnUrl` from the requested URL (see permission.guard.ts and guards.spec.ts).
 */
const AUTHENTICATION_GUARDS = new Map<CanActivateFn, string>([
  [authGuard, 'authGuard'],
  [platformGuard, 'platformGuard'],
  [organizationSessionGuard, 'organizationSessionGuard'],
]);

interface UnprotectedRoute {
  readonly path: string;
  readonly capability: string;
}

function authenticatedBy(route: Route): string[] {
  const guards = [...(route.canActivate ?? []), ...(route.canActivateChild ?? [])];
  return guards.flatMap(guard => {
    // Angular still types deprecated string guard names; only functions can be ours.
    if (typeof guard !== 'function') return [];
    const name = AUTHENTICATION_GUARDS.get(guard as CanActivateFn);
    return name === undefined ? [] : [name];
  });
}

function joinPath(parent: string, path: string): string {
  if (path === '') return parent || '/';
  const base = parent === '' || parent === '/' ? '' : parent;
  return `${base}/${path}`;
}

/** Lazy route files export a `Routes` array; the app has no `NgModule`-based `loadChildren`. */
async function childrenOf(route: Route): Promise<Routes> {
  const eager = route.children ?? [];
  if (!route.loadChildren) return eager;
  const loaded: unknown = await route.loadChildren();
  if (!Array.isArray(loaded)) {
    throw new Error(`Route "${route.path}" did not resolve to a Routes array.`);
  }
  return [...eager, ...(loaded as Routes)];
}

/**
 * Walks the real route tree from `app.routes.ts`, resolving every `loadChildren` the way the
 * router would, and collects each `permissionGuard` that has no authentication guard above it
 * (nor on its own route, where `canActivate` still protects it after `canMatch` matched).
 */
async function findUnprotectedRoutes(
  candidates: readonly Route[],
  ancestors: readonly string[],
  parentPath: string,
  found: UnprotectedRoute[] = [],
): Promise<UnprotectedRoute[]> {
  for (const route of candidates) {
    const path = joinPath(parentPath, route.path ?? '');
    const protection = [...ancestors, ...authenticatedBy(route)];
    for (const guard of route.canMatch ?? []) {
      const capability = permissionGuardCapability(guard);
      if (capability !== null && protection.length === 0) {
        found.push({ path, capability });
      }
    }
    found = await findUnprotectedRoutes(await childrenOf(route), protection, path, found);
  }
  return found;
}

describe('route authentication coverage', () => {
  it('never matches a permissionGuard route without an authentication guard above it', async () => {
    const unprotected = await findUnprotectedRoutes(routes, [], '/');

    expect(unprotected).toEqual([]);
  });

  it('actually reaches the capability-guarded routes (guards the test itself)', async () => {
    // If a future refactor stops resolving `loadChildren`, the walk above would pass vacuously.
    const seen = new Set<string>();
    const collect = async (candidates: readonly Route[]): Promise<void> => {
      for (const route of candidates) {
        for (const guard of route.canMatch ?? []) {
          const capability = permissionGuardCapability(guard);
          if (capability !== null) seen.add(capability);
        }
        await collect(await childrenOf(route));
      }
    };
    await collect(routes);

    // At least one capability from every route file named by the audit: the shell, admin,
    // platform, courses, challenges (attempts, practical and theoretical), profile, marketplace,
    // roadmap and the teacher panel. Exact counts are not pinned so a new screen does not break it.
    for (const expected of [
      'viewOwnWallet', // authenticated-shell.routes.ts
      'readUsers', // admin.routes.ts
      'readPlatformOrganizations', // platform.routes.ts
      'viewTeacherPanel', // courses.routes.ts
      'viewOwnAttempts', // attempts.routes.ts
      'authorChallenges', // challenges.routes.ts
      'viewAttemptEvidence', // practical-challenges.routes.ts
      'readTheoreticalChallenges', // theoretical-challenges.routes.ts
      'managePersonalAiKeys', // profile.routes.ts
      'manageCourseCatalog', // marketplace.routes.ts
      'editRoadmap', // roadmap.routes.ts
      'openTeacherPanel', // teacher-panel.routes.ts
    ]) {
      expect(seen.has(expected), `missing capability guard ${expected}`).toBe(true);
    }
  });
});
