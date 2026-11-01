import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { LeaveConfirmable, unsavedSettingsGuard } from './unsaved-settings.guard';

describe('unsavedSettingsGuard', () => {
  const route = {} as ActivatedRouteSnapshot;
  const current = { url: '/admin/settings' } as RouterStateSnapshot;

  it('asks the page about the URL the router is heading to', () => {
    const page: LeaveConfirmable = { canLeave: vi.fn(() => false) };

    const result = unsavedSettingsGuard(page, route, current, {
      url: '/admin/parameters',
    } as RouterStateSnapshot);

    expect(result).toBe(false);
    expect(page.canLeave).toHaveBeenCalledWith('/admin/parameters', false, undefined);
  });

  it('lets the navigation through without asking when there is no next state', () => {
    const page: LeaveConfirmable = { canLeave: vi.fn(() => false) };

    expect(unsavedSettingsGuard(page, route, current, undefined as never)).toBe(true);
    expect(page.canLeave).not.toHaveBeenCalled();
  });
});
