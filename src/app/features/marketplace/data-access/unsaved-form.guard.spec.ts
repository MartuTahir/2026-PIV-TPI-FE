import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { FormLeaveConfirmable, unsavedFormGuard } from './unsaved-form.guard';

describe('unsavedFormGuard', () => {
  const route = {} as ActivatedRouteSnapshot;
  const current = { url: '/marketplace/manage/C1/goals/publish' } as RouterStateSnapshot;

  it('asks the page about the URL the router is heading to', () => {
    const page: FormLeaveConfirmable = { canLeave: vi.fn(() => false) };

    const result = unsavedFormGuard(page, route, current, {
      url: '/marketplace/manage/C1/goals',
    } as RouterStateSnapshot);

    expect(result).toBe(false);
    expect(page.canLeave).toHaveBeenCalledWith('/marketplace/manage/C1/goals');
  });

  it('lets the navigation through without asking when there is no next state', () => {
    const page: FormLeaveConfirmable = { canLeave: vi.fn(() => false) };

    expect(unsavedFormGuard(page, route, current, undefined as never)).toBe(true);
    expect(page.canLeave).not.toHaveBeenCalled();
  });
});
