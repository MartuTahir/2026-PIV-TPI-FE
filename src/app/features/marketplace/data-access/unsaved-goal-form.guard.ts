import { CanDeactivateFn } from '@angular/router';

/** A goal page that can hold an unsaved form and knows how to ask before losing it. */
export interface GoalFormLeaveConfirmable {
  /**
   * Tells whether the page can be left right away. When it cannot, the page shows its own
   * confirmation and resumes the navigation if it is accepted.
   * @param targetUrl the URL the router was heading to
   */
  canLeave(targetUrl: string): boolean;
}

/**
 * Holds back any navigation away from the goal form while it has unsaved changes: links, the
 * Cancel action, the sidebar and the browser's Back button. The page decides and confirms;
 * this guard only asks it. Without a target state there is nothing to resume, so it lets go.
 */
export const unsavedGoalFormGuard: CanDeactivateFn<GoalFormLeaveConfirmable> = (
  component,
  _currentRoute,
  _currentState,
  nextState,
) => (nextState ? component.canLeave(nextState.url) : true);
