// @vitest-environment jsdom
import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DictionaryLoader } from './i18n-scopes.generated';
import { I18nPort } from './i18n.port';
import { provideI18n } from './provide-i18n';
import { DICTIONARY_SOURCE } from './transloco-dictionary.loader';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

const dictionary =
  (value: unknown): DictionaryLoader =>
  () =>
    Promise.resolve({ default: value });

describe('scope dictionaries', () => {
  let i18n: I18nPort;
  let loadCoursesEn: ReturnType<typeof vi.fn<DictionaryLoader>>;

  beforeEach(async () => {
    loadCoursesEn = vi.fn(dictionary({ courses: { title: 'Courses' } }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideI18n(),
        {
          provide: DICTIONARY_SOURCE,
          useValue: {
            core: {
              es: dictionary({ navbar: { home: 'Inicio' } }),
              en: dictionary({ navbar: { home: 'Home' } }),
              pt: dictionary({ navbar: { home: 'Início' } }),
            },
            scopes: {
              courses: {
                es: dictionary({ courses: { title: 'Cursos' } }),
                en: loadCoursesEn,
                pt: dictionary({ courses: { title: 'Cursos PT' } }),
              },
            },
          },
        },
      ],
    });
    i18n = TestBed.inject(I18nPort);
    await i18n.setLang('es');
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('reads the keys of a scope once it is loaded', async () => {
    expect(i18n.has('courses.title')).toBe(false);

    await i18n.loadScopes(['courses']);

    expect(i18n.t('courses.title')).toBe('Cursos');
    expect(i18n.t('navbar.home')).toBe('Inicio');
  });

  it('downloads a scope once, however many routes ask for it', async () => {
    await i18n.setLang('en');
    await Promise.all([i18n.loadScopes(['courses']), i18n.loadScopes(['courses'])]);

    expect(loadCoursesEn).toHaveBeenCalledOnce();
  });

  it('brings the loaded scopes along when the language changes', async () => {
    await i18n.loadScopes(['courses']);

    await i18n.setLang('en');

    expect(i18n.t('courses.title')).toBe('Courses');
    expect(i18n.t('navbar.home')).toBe('Home');
  });

  it('loads the scope of a key read before its route declared it', async () => {
    expect(i18n.t('courses.title')).toBe('courses.title');
    await vi.waitFor(() => expect(i18n.t('courses.title')).toBe('Cursos'));
  });

  it('asks again for a scope that failed to load', async () => {
    vi.useFakeTimers();
    try {
      loadCoursesEn.mockRejectedValueOnce(new Error('offline'));
      await i18n.setLang('en');
      await expect(i18n.loadScopes(['courses'])).rejects.toThrow('offline');

      await vi.advanceTimersByTimeAsync(3100);
      await i18n.loadScopes(['courses']);

      expect(i18n.t('courses.title')).toBe('Courses');
    } finally {
      vi.useRealTimers();
    }
  });

  it('retries a failed scope on its own for the translations on screen', async () => {
    vi.useFakeTimers();
    try {
      loadCoursesEn.mockRejectedValueOnce(new Error('offline'));
      await i18n.setLang('en');
      const title = i18n.translate('courses.title');
      await expect(i18n.loadScopes(['courses'])).rejects.toThrow('offline');
      expect(title()).toBe('courses.title');

      // Nobody asks again: the retry window closing alone must re-read the key and load the scope.
      await vi.advanceTimersByTimeAsync(3100);
      title();
      await vi.advanceTimersByTimeAsync(0);

      expect(loadCoursesEn).toHaveBeenCalledTimes(2);
      expect(title()).toBe('Courses');
    } finally {
      vi.useRealTimers();
    }
  });
});
