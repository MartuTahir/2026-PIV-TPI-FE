/**
 * Screens of the "Consumo de IA" tab of the Backoffice AI group. The tab is one section of
 * `backoffice-catalog` (like Calibración); these screens hang from it and are switched with the
 * sub-tabs of `AiConsumptionLayoutComponent`.
 */

/** Route of the tab: the summary lives here and the other screens below it. */
export const AI_CONSUMPTION_ROUTE = '/admin/llm/consumption';

/** One screen of the tab. */
export interface AiConsumptionScreen {
  id: string;
  /** Path below `AI_CONSUMPTION_ROUTE`; empty for the summary. */
  path: string;
  /** Translation key of the name of its sub-tab. */
  labelKey: string;
}

const NAV = 'admin.aiConsumption.nav';

/** Screens in the order of the sub-tabs. */
export const AI_CONSUMPTION_SCREENS: readonly AiConsumptionScreen[] = [
  { id: 'summary', path: '', labelKey: `${NAV}.summary` },
  { id: 'providers', path: 'providers', labelKey: `${NAV}.providers` },
  { id: 'domains', path: 'domains', labelKey: `${NAV}.domains` },
  { id: 'timeseries', path: 'timeseries', labelKey: `${NAV}.timeseries` },
  { id: 'users', path: 'users', labelKey: `${NAV}.users` },
];

/**
 * Full route of a screen.
 *
 * @param screen screen of the tab.
 * @returns its absolute route.
 */
export function screenRoute(screen: AiConsumptionScreen): string {
  return screen.path ? `${AI_CONSUMPTION_ROUTE}/${screen.path}` : AI_CONSUMPTION_ROUTE;
}

/**
 * Screen a URL belongs to. A screen also owns the routes below it (a domain detail belongs to
 * Dominios); the summary only owns its own route.
 *
 * @param url current URL, with or without query and fragment.
 * @returns the screen, or undefined when the URL is outside the tab.
 */
export function activeScreenOf(url: string): AiConsumptionScreen | undefined {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, '');
  return AI_CONSUMPTION_SCREENS.find(screen => {
    const route = screenRoute(screen);
    return path === route || (screen.path !== '' && path.startsWith(`${route}/`));
  });
}
