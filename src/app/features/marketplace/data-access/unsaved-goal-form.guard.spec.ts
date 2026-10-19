import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { GoalFormLeaveConfirmable, unsavedGoalFormGuard } from './unsaved-goal-form.guard';

describe('unsavedGoalFormGuard', () => {
  const route = {} as ActivatedRouteSnapshot;
  const current = { url: '/marketplace/manage/C1/goals/publish' } as RouterStateSnapshot;

  it('asks the page about the URL the router is heading to', () => {
    const page: GoalFormLeaveConfirmable = { canLeave: vi.fn(() => false) };

    const result = unsavedGoalFormGuard(page, route, current, {
      url: '/marketplace/manage/C1/goals',
    } as RouterStateSnapshot);

    expect(result).toBe(false);
    expect(page.canLeave).toHaveBeenCalledWith('/marketplace/manage/C1/goals');
  });

  it('lets the navigation through without asking when there is no next state', () => {
    const page: GoalFormLeaveConfirmable = { canLeave: vi.fn(() => false) };

    expect(unsavedGoalFormGuard(page, route, current, undefined as never)).toBe(true);
    expect(page.canLeave).not.toHaveBeenCalled();
  });
});
