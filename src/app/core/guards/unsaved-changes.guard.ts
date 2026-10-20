import { inject } from '@angular/core';
import { CanDeactivateFn, Router } from '@angular/router';

/** A page that can hold unsaved work and knows how to ask before losing it. */
export interface LeaveConfirmable {
  /**
   * Tells whether the page can be left right away. When it cannot, the page shows its own
   * confirmation (`GenericConfirmModal`) and resumes the navigation if it is accepted.
   *
   * @param targetUrl the URL the router was heading to.
   * @param byHistory whether the browser's Back or Forward button started the navigation.
   */
  canLeave(targetUrl: string, byHistory?: boolean): boolean;
}

/**
 * Holds back any navigation away from a page with unsaved work: the sidebar, the navbar and the
 * browser's Back button, not only the page's own actions. The page decides and confirms; this
 * guard only asks it.
 *
 * `nextState` is optional in the router's signature; without it there is no navigation to hold
 * back and resume, so the guard lets it through.
 */
export const unsavedChangesGuard: CanDeactivateFn<LeaveConfirmable> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) =>
  nextState
    ? component.canLeave(nextState.url, inject(Router).currentNavigation()?.trigger === 'popstate')
    : true;
