import { inject } from '@angular/core';
import { CanDeactivateFn, NavigationExtras, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';

/** A page that can hold unsaved work and knows how to ask before losing it. */
export interface LeaveConfirmable {
  /**
   * Tells whether the page can be left right away, or returns a Promise/Observable that resolves
   * once the user confirms or cancels leaving.
   *
   * When returning `false` synchronously, the page is responsible for showing its confirmation
   * and resuming navigation (using `targetUrl` and `extras`/`byHistory`). When returning a
   * `Promise<boolean>` or `Observable<boolean>`, the router itself waits for the confirmation,
   * avoiding duplicate history entries on popstate.
   *
   * @param targetUrl the URL the router was heading to.
   * @param byHistory whether the browser's Back or Forward button started the navigation.
   * @param extras the router navigation extras (state, replaceUrl, info, etc.).
   */
  canLeave(
    targetUrl: string,
    byHistory?: boolean,
    extras?: NavigationExtras,
  ): boolean | UrlTree | Promise<boolean | UrlTree> | Observable<boolean | UrlTree>;
}

/**
 * Holds back any navigation away from a page with unsaved work: the sidebar, the navbar and the
 * browser's Back button, not only the page's own actions. The page decides and confirms; this
 * guard asks it and supports synchronous decisions, Promises, and Observables.
 *
 * `nextState` is optional in the router's signature; without it there is no navigation to hold
 * back and resume, so the guard lets it through.
 */
export const unsavedChangesGuard: CanDeactivateFn<LeaveConfirmable> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) => {
  if (!nextState) {
    return true;
  }
  const currentNav = inject(Router).currentNavigation();
  const byHistory = currentNav?.trigger === 'popstate';
  const extras = currentNav?.extras;
  return component.canLeave(nextState.url, byHistory, extras);
};
