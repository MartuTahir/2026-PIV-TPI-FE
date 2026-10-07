import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { describe, expect, it, vi } from 'vitest';

import { DesktopAppLauncher } from './desktop-app-launcher.service';

describe('DesktopAppLauncher', () => {
  function launcherWith(assign: (url: string) => void): DesktopAppLauncher {
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { defaultView: { location: { assign } } } }],
    });
    return TestBed.inject(DesktopAppLauncher);
  }

  it('hands a pairing link to the operating system', () => {
    const assign = vi.fn();
    expect(launcherWith(assign).launch('tpi-assessment://pair?code=7KQ2-M9XP')).toBe(true);
    expect(assign).toHaveBeenCalledWith('tpi-assessment://pair?code=7KQ2-M9XP');
  });

  it('never navigates anywhere else', () => {
    const assign = vi.fn();
    expect(launcherWith(assign).launch('https://evil.example')).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});
