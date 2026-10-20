import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { LeaveConfirmable, unsavedChangesGuard } from './unsaved-changes.guard';

function run(page: LeaveConfirmable, nextUrl?: string): unknown {
  const route = {} as ActivatedRouteSnapshot;
  const current = { url: '/edit' } as RouterStateSnapshot;
  const next = nextUrl === undefined ? undefined : ({ url: nextUrl } as RouterStateSnapshot);
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  return TestBed.runInInjectionContext(() => unsavedChangesGuard(page, route, current, next!));
}

describe('unsavedChangesGuard', () => {
  it('asks the page with the URL it is heading to', () => {
    const canLeave = vi.fn(() => false);

    expect(run({ canLeave }, '/courses')).toBe(false);
    expect(canLeave).toHaveBeenCalledWith('/courses', false);
  });

  it('lets the navigation through when the page can be left', () => {
    expect(run({ canLeave: () => true }, '/courses')).toBe(true);
  });

  it('does not ask the page when the router gives no next state', () => {
    const canLeave = vi.fn(() => false);

    expect(run({ canLeave }, undefined)).toBe(true);
    expect(canLeave).not.toHaveBeenCalled();
  });
});
