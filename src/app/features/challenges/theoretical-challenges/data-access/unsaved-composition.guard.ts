import { CanDeactivateFn } from '@angular/router';

/** A page that can hold unsaved work and knows how to ask before losing it. */
export interface LeaveConfirmable {
  /**
   * Tells whether the page can be left right away. When it cannot, the page
   * shows its own confirmation and resumes the navigation if it is accepted.
   * @param targetUrl the URL the router was heading to
   */
  canLeave(targetUrl: string): boolean;
}

/**
 * Holds back any navigation away from a page with unsaved work: the sidebar,
 * the navbar and the browser's Back button, not only the page's own actions.
 * The page decides and confirms; this guard only asks it.
 */
export const unsavedCompositionGuard: CanDeactivateFn<LeaveConfirmable> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) => component.canLeave(nextState.url);
