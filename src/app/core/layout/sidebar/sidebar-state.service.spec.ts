import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SIDEBAR_COLLAPSED_KEY, SidebarStateService } from './sidebar-state.service';

describe('SidebarStateService', () => {
  afterEach(() => {
    localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  const create = (): SidebarStateService => TestBed.inject(SidebarStateService);

  it('starts expanded on a first visit', () => {
    const state = create();

    expect(state.collapsed()).toBe(false);
    expect(state.width()).toBe('232px');
  });

  it('collapses and expands, remembering the choice in the browser', () => {
    const state = create();

    state.toggle();
    expect(state.collapsed()).toBe(true);
    expect(state.width()).toBe('64px');
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('1');

    state.toggle();
    expect(state.collapsed()).toBe(false);
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('0');
  });

  it('opens collapsed when the browser remembers it so', () => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, '1');

    expect(create().collapsed()).toBe(true);
  });

  it('keeps working when the browser blocks its storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    const state = create();
    expect(state.collapsed()).toBe(false);

    state.toggle();
    expect(state.collapsed()).toBe(true);
  });
});
