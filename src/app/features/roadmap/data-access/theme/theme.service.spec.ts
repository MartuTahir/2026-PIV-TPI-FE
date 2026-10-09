import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('Roadmap ThemeService', () => {
  const environmentStorageKey = 'educa_theme_env';
  const effectsStorageKey = 'educa_effects_on';

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(environmentStorageKey);
    localStorage.removeItem(effectsStorageKey);
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    localStorage.removeItem(environmentStorageKey);
    localStorage.removeItem(effectsStorageKey);
    document.documentElement.removeAttribute('data-theme');
  });

  for (const globalTheme of ['dark', 'light'] as const) {
    it(`preserves the global ${globalTheme} theme when instantiated`, () => {
      document.documentElement.dataset['theme'] = globalTheme;

      TestBed.inject(ThemeService);
      TestBed.flushEffects();

      expect(document.documentElement.dataset['theme']).toBe(globalTheme);
    });
  }

  it('keeps the roadmap environment preference independent from the global theme', () => {
    document.documentElement.dataset['theme'] = 'dark';
    const service = TestBed.inject(ThemeService);

    expect(service.environment()).toBe('tabletop');

    service.setEnvironment('arcade');

    expect(service.environment()).toBe('arcade');
    expect(localStorage.getItem(environmentStorageKey)).toBe('arcade');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('keeps roadmap effects configurable', () => {
    const service = TestBed.inject(ThemeService);

    expect(service.effects()).toBe(true);

    service.setEffects(false);

    expect(service.effects()).toBe(false);
    expect(localStorage.getItem(effectsStorageKey)).toBe('0');

    expect(service.toggleEffects()).toBe(true);
    expect(service.effects()).toBe(true);
    expect(localStorage.getItem(effectsStorageKey)).toBe('1');
  });
});
