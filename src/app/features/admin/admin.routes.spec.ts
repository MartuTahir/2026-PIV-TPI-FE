import { Route } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { AdminRoutePlaceholderComponent } from './slices/08-resilience-error-api/ui/admin-route-placeholder.component';
import { ADMIN_ROUTES } from './admin.routes';

const REAL_ROUTE_PATHS = ['', 'parameters', 'llm/providers'];

const PLACEHOLDER_ROUTES: readonly (readonly [string, string])[] = [
  ['parameters/:key/history', 'Historial del parámetro'],
  ['users', 'Administradores'],
  ['audit', 'Auditoría'],
  ['llm/models', 'Modelos LLM'],
  ['llm/golden-set/cases', 'Casos del golden set'],
  ['llm/golden-set/runs', 'Corridas del golden set'],
  ['ingestion', 'Monitor de ingesta'],
  ['contracts', 'Contratos de lectura'],
];

const REDIRECT_ROUTES: readonly (readonly [string, string])[] = [
  ['llm-providers', 'llm/providers'],
  ['calibration', 'llm/golden-set/runs'],
];

function findRoute(path: string): Route {
  const route = ADMIN_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Expected ADMIN_ROUTES to contain a route for path "${path}"`);
  }
  return route;
}

describe('ADMIN_ROUTES', () => {
  it.each([
    ...REAL_ROUTE_PATHS,
    ...PLACEHOLDER_ROUTES.map(([path]) => path),
    ...REDIRECT_ROUTES.map(([path]) => path),
  ])('defines a route for "%s"', path => {
    expect(ADMIN_ROUTES.some(route => route.path === path)).toBe(true);
  });

  it.each(REDIRECT_ROUTES)('redirects "%s" to "%s" with a full path match', (path, target) => {
    const route = findRoute(path);

    expect(route.redirectTo).toBe(target);
    expect(route.pathMatch).toBe('full');
  });

  it.each([...REAL_ROUTE_PATHS, ...PLACEHOLDER_ROUTES.map(([path]) => path)])(
    'lazy-loads "%s" via loadComponent instead of an eager component',
    path => {
      const route = findRoute(path);

      expect(route.loadComponent).toBeTypeOf('function');
      expect(route.component).toBeUndefined();
      expect(route.redirectTo).toBeUndefined();
    },
  );

  it.each(PLACEHOLDER_ROUTES)(
    'resolves "%s" to the shared placeholder with a non-empty section title',
    async (path, expectedTitle) => {
      const route = findRoute(path);

      const resolvedComponent = await route.loadComponent?.();
      expect(resolvedComponent).toBe(AdminRoutePlaceholderComponent);

      const sectionTitle: unknown = route.data?.['sectionTitle'];
      expect(typeof sectionTitle).toBe('string');
      expect((sectionTitle as string).length).toBeGreaterThan(0);
      expect(sectionTitle).toBe(expectedTitle);
    },
  );

  it('orders "parameters/:key/history" before "parameters" so the static route never shadows it', () => {
    const historyIndex = ADMIN_ROUTES.findIndex(route => route.path === 'parameters/:key/history');
    const parametersIndex = ADMIN_ROUTES.findIndex(route => route.path === 'parameters');

    expect(historyIndex).toBeGreaterThanOrEqual(0);
    expect(parametersIndex).toBeGreaterThanOrEqual(0);
    expect(historyIndex).toBeLessThan(parametersIndex);
  });
});
