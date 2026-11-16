import { inject } from '@angular/core';

import { I18nPort } from './i18n.port';
import { I18nScope } from './i18n-scopes.generated';

/**
 * Wraps the loader of a lazy route (`loadChildren`, `loadComponent`) so the dictionaries the route
 * reads download together with its code, and the route activates once both are there: guards,
 * titles and the first render of the route find their texts.
 *
 * ```ts
 * loadChildren: withI18n(['courses'], () => import('./courses.routes').then(m => m.COURSES_ROUTES)),
 * ```
 *
 * `npm run check:i18n-scopes` verifies the scopes against what the route reads, and
 * `npm run i18n:scopes:fix` writes them. A dictionary that fails to load does not block the route:
 * the adapter asks for it again when one of its keys is read.
 *
 * @param scopes dictionaries the route reads beyond the core one
 * @param load the lazy import of the route
 * @returns a loader for the router; it must run in an injection context, as the router does
 */
export function withI18n<Loaded>(
  scopes: readonly I18nScope[],
  load: () => Promise<Loaded>,
): () => Promise<Loaded> {
  return async () => {
    // The router calls a loader in an injection context. Anywhere else (a spec reading what a route
    // loads) there is no port to ask, and the route code is all there is to load.
    const port = injectPort();
    const dictionaries = port ? port.loadScopes(scopes).catch(() => undefined) : undefined;
    const [loaded] = await Promise.all([load(), dictionaries]);
    return loaded;
  };
}

function injectPort(): I18nPort | null {
  try {
    return inject(I18nPort, { optional: true });
  } catch {
    return null;
  }
}
