import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

const INTRO_SEGMENT = /\/challenges\/[^/]+\/intro$/;
const LAUNCH_SEGMENT = /\/challenges\/practical\/launch\/[^/]+$/;

/**
 * Path of a navigation, from the root. The router hands over the root snapshot of each state, so
 * the path is read down the primary children to the screen.
 * @param snapshot the root route snapshot of a router state
 * @returns the URL segments joined, with a leading slash
 */
function pathOf(snapshot: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let step: ActivatedRouteSnapshot | null = snapshot; step; step = step.firstChild) {
    parts.push(...step.url.map(part => part.path));
  }
  return '/' + parts.join('/');
}

/**
 * Whether a navigation is the one that animates: from the introduction of a challenge to the
 * launch wizard of a practical one. Every other navigation of the app stays as it was.
 * @param from route the student leaves
 * @param to route the student enters
 * @returns true for introduction → launch wizard
 */
export function isIntroToLaunch(from: ActivatedRouteSnapshot, to: ActivatedRouteSnapshot): boolean {
  return INTRO_SEGMENT.test(pathOf(from)) && LAUNCH_SEGMENT.test(pathOf(to));
}

/**
 * Router hook of `withViewTransitions`: the browser would animate every navigation, so all of them
 * but the introduction → launch wizard one are skipped. The names that pair the boxes up live in
 * the end of `src/styles.css`.
 * @param info the transition the router created
 */
export function limitViewTransition({ transition, from, to }: ViewTransitionInfo): void {
  if (!isIntroToLaunch(from, to)) {
    transition.skipTransition();
  }
}
