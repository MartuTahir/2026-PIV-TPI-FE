import { CanDeactivateFn } from '@angular/router';

/** A page that can hold corrections not yet published and asks before losing them. */
export interface CorrectionsLeaveConfirmable {
  /**
   * @param targetUrl the URL the router was heading to
   * @returns whether the page can be left right away; when it cannot, the page shows its own
   *   confirmation and resumes the navigation if the teacher accepts
   */
  canLeave(targetUrl: string): boolean;
}

/**
 * Holds back any navigation away from a run with corrections not yet published: the sidebar, the
 * navbar and the browser's Back button, not only the page's own links.
 */
export const pendingCorrectionsGuard: CanDeactivateFn<CorrectionsLeaveConfirmable> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) => component.canLeave(nextState.url);
