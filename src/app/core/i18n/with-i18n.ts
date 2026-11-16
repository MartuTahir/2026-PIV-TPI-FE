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
    const dictionaries = inject(I18nPort)
      .loadScopes(scopes)
      .catch(() => undefined);
    const [loaded] = await Promise.all([load(), dictionaries]);
    return loaded;
  };
}
