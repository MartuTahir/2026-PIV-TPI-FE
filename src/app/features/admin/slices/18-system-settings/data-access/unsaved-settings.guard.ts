import { CanDeactivateFn } from '@angular/router';

/** A page that can hold unsaved settings and knows how to ask before losing them. */
export interface LeaveConfirmable {
  /**
   * Tells whether the page can be left right away. When it cannot, the page shows its own
   * confirmation and resumes the navigation if the admin accepts it.
   * @param targetUrl the URL the router was heading to
   */
  canLeave(targetUrl: string): boolean;
}

/**
 * Holds back any navigation away from the settings while they have unsaved changes: the
 * sidebar, the tabs and the browser's Back button, not only the page's own actions. The page
 * decides and confirms; this guard only asks it.
 *
 * `nextState` is optional in the router's signature; without it there is no navigation to
 * hold back and resume, so the guard lets it through.
 */
export const unsavedSettingsGuard: CanDeactivateFn<LeaveConfirmable> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) => (nextState ? component.canLeave(nextState.url) : true);
