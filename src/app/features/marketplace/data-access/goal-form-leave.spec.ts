import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { GoalFormLeave } from './goal-form-leave';

describe('GoalFormLeave', () => {
  const dirty = signal(false);
  let leave: GoalFormLeave;
  let router: Router;

  beforeEach(() => {
    dirty.set(false);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    router = TestBed.inject(Router);
    leave = TestBed.runInInjectionContext(() => new GoalFormLeave(() => dirty()));
  });

  function fireBeforeUnload(): Event {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  it('lets a clean form go without asking', () => {
    expect(leave.canLeave('/elsewhere')).toBe(true);
    expect(leave.pendingUrl()).toBeNull();
  });

  it('holds back a dirty form and remembers where it was heading', () => {
    dirty.set(true);

    expect(leave.canLeave('/elsewhere')).toBe(false);
    expect(leave.pendingUrl()).toBe('/elsewhere');
  });

  it('keeps the first held URL while the confirmation is open', () => {
    dirty.set(true);
    leave.canLeave('/first');
    leave.canLeave('/second');

    expect(leave.pendingUrl()).toBe('/first');
  });

  it('stays on the page and keeps the form when the user cancels', () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    dirty.set(true);
    leave.canLeave('/elsewhere');

    leave.stay();

    expect(leave.pendingUrl()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('resumes the held navigation when the user confirms, then asks again afterwards', async () => {
    let allowedDuringNavigation: boolean | undefined;
    vi.spyOn(router, 'navigateByUrl').mockImplementation(() => {
      allowedDuringNavigation = leave.canLeave('/elsewhere');
      return Promise.resolve(true);
    });
    dirty.set(true);
    leave.canLeave('/elsewhere');

    leave.confirm();
    await Promise.resolve();
    await Promise.resolve();

    expect(allowedDuringNavigation).toBe(true);
    expect(leave.canLeave('/other')).toBe(false);
  });

  describe('resuming a held navigation', () => {
    function navigationTriggeredBy(trigger: 'popstate' | 'imperative' | 'hashchange'): void {
      Object.defineProperty(router, 'currentNavigation', { value: () => ({ trigger }) });
    }

    async function confirmHeld(): Promise<ReturnType<typeof vi.fn>> {
      const navigate = vi.fn(() => Promise.resolve(true));
      vi.spyOn(router, 'navigateByUrl').mockImplementation(navigate);
      dirty.set(true);
      leave.canLeave('/marketplace/manage/C1/goals');
      leave.confirm();
      await Promise.resolve();
      return navigate;
    }

    it('replaces the history entry when the browser Back button was pressed', async () => {
      navigationTriggeredBy('popstate');

      const navigate = await confirmHeld();

      expect(navigate).toHaveBeenCalledWith('/marketplace/manage/C1/goals', { replaceUrl: true });
    });

    it('pushes a new entry for links, Cancel and menu navigations', async () => {
      navigationTriggeredBy('imperative');

      const navigate = await confirmHeld();

      expect(navigate).toHaveBeenCalledWith('/marketplace/manage/C1/goals', {
        replaceUrl: false,
      });
    });

    it('forgets a popstate once the user stays', async () => {
      navigationTriggeredBy('popstate');
      dirty.set(true);
      leave.canLeave('/first');
      leave.stay();

      navigationTriggeredBy('imperative');
      const navigate = await confirmHeld();

      expect(navigate).toHaveBeenCalledWith('/marketplace/manage/C1/goals', {
        replaceUrl: false,
      });
    });
  });

  it('leaves without asking after a successful save, even though the form is still dirty', async () => {
    const navigate = vi.spyOn(router, 'navigate').mockImplementation(() => {
      expect(leave.canLeave('/marketplace/manage/C1/goals')).toBe(true);
      return Promise.resolve(true);
    });
    dirty.set(true);

    leave.leaveAfterSave(['/marketplace/manage', 'C1', 'goals']);
    await Promise.resolve();

    expect(navigate).toHaveBeenCalledWith(['/marketplace/manage', 'C1', 'goals']);
  });

  it('asks the browser to confirm a reload only while the form is dirty', () => {
    TestBed.tick();
    expect(fireBeforeUnload().defaultPrevented).toBe(false);

    dirty.set(true);
    TestBed.tick();
    expect(fireBeforeUnload().defaultPrevented).toBe(true);

    dirty.set(false);
    TestBed.tick();
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });
});
