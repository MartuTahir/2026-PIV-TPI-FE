import { ApplicationRef, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccentService, AppearanceService } from '@2026-p4-fe/ui';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { suspendAccentInColorBlindMode } from './color-blind-accent';
import { VisionService } from './vision.service';

describe('suspendAccentInColorBlindMode (ui-kit#287)', () => {
  const root = document.documentElement;
  let accent: AccentService;
  let vision: VisionService;

  function flush(): void {
    TestBed.inject(ApplicationRef).tick();
  }

  function accentOnScreen(): string {
    return root.style.getPropertyValue('--accent-primary');
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    TestBed.inject(AppearanceService).appearance.set('arcade');
    accent = TestBed.inject(AccentService);
    vision = TestBed.inject(VisionService);
    runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      suspendAccentInColorBlindMode(),
    );
    accent.set('#10b981');
    flush();
  });

  afterEach(() => {
    vision.set('default');
    accent.reset();
    localStorage.clear();
  });

  it('keeps the custom accent while the color blind mode is off', () => {
    expect(accentOnScreen()).not.toBe('');
  });

  it('drops the custom accent in color blind mode but keeps it saved', () => {
    vision.set('colorblind');
    flush();

    expect(accentOnScreen()).toBe('');
    expect(root.style.getPropertyValue('--badge-bg')).toBe('');
    expect(accent.accent()).toBe('#10b981');
  });

  it('applies the saved accent again when the color blind mode goes off', () => {
    const shown = accentOnScreen();
    vision.set('colorblind');
    flush();

    vision.set('default');
    flush();

    expect(accentOnScreen()).toBe(shown);
    expect(accent.active()).toBe('#10b981');
  });

  it('keeps it dropped when the accent changes in color blind mode', () => {
    vision.set('colorblind');
    flush();

    accent.set('#ef4444');
    flush();

    expect(accentOnScreen()).toBe('');
    expect(accent.accent()).toBe('#ef4444');
  });
});
