import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AutoDismiss } from './auto-dismiss';

describe('AutoDismiss', () => {
  const notice = signal<string | undefined>(undefined);
  let autoDismiss: AutoDismiss;

  beforeEach(() => {
    vi.useFakeTimers();
    notice.set(undefined);
    autoDismiss = TestBed.runInInjectionContext(() => new AutoDismiss(notice, 1000));
  });

  afterEach(() => vi.useRealTimers());

  function show(message: string | undefined): void {
    notice.set(message);
    TestBed.tick();
  }

  it('clears the notice once the delay passes', () => {
    show('failed');
    vi.advanceTimersByTime(999);
    expect(notice()).toBe('failed');

    vi.advanceTimersByTime(1);
    expect(notice()).toBeUndefined();
  });

  it('restarts the wait with a new notice', () => {
    show('failed');
    vi.advanceTimersByTime(900);
    show(undefined);
    show('failed again');
    vi.advanceTimersByTime(900);

    expect(notice()).toBe('failed again');
  });

  it('waits while paused and starts over on resume', () => {
    show('failed');
    autoDismiss.pause();
    TestBed.tick();
    vi.advanceTimersByTime(5000);
    expect(notice()).toBe('failed');

    autoDismiss.resume();
    TestBed.tick();
    vi.advanceTimersByTime(1000);
    expect(notice()).toBeUndefined();
  });

  it('closes on demand and leaves no timer behind when the page is destroyed', () => {
    show('failed');
    autoDismiss.dismiss();
    expect(notice()).toBeUndefined();

    show('failed');
    TestBed.resetTestingModule();
    expect(vi.getTimerCount()).toBe(0);
  });
});
