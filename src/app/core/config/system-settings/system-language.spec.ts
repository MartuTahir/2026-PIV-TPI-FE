import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nPort, LangCode } from '../../i18n';
import { provideFakeI18n } from '../../i18n/i18n-testing';
import { SystemLanguage } from './system-settings.models';
import { SystemSettingsService } from './system-settings.service';
import { SystemSettingsStub, createSystemSettingsStub } from './system-settings.testing';
import { provideSystemLanguage } from './system-language';

interface Setup {
  i18n: I18nPort;
  settings: SystemSettingsStub;
}

/**
 * Boots the SYS-01 initializer over a fake i18n port and a settings stub.
 * @param language SYS-01 value the backend answers
 * @param options `loaded` false starts signed out (defaults); `active` is the language restored
 * at boot, as `provideI18n()` would from `tpi.lang`
 */
async function setup(
  language: SystemLanguage,
  options: { loaded?: boolean; active?: LangCode } = {},
): Promise<Setup> {
  const settings = createSystemSettingsStub({ language });
  settings.isLoaded.set(options.loaded ?? true);
  TestBed.configureTestingModule({
    providers: [
      provideFakeI18n(),
      { provide: SystemSettingsService, useValue: settings },
      provideSystemLanguage(),
    ],
  });
  const i18n = TestBed.inject(I18nPort);
  if (options.active) await i18n.setLang(options.active);
  await TestBed.inject(ApplicationInitStatus).donePromise;
  TestBed.tick();
  return { i18n, settings };
}

describe('provideSystemLanguage', () => {
  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('applies SYS-01 = en once the settings load when the person has no preference', async () => {
    // GIVEN / WHEN
    const { i18n } = await setup('en');

    // THEN
    expect(i18n.lang()).toBe('en');
  });

  it('keeps Spanish when SYS-01 = es and the person has no preference', async () => {
    // GIVEN
    const { i18n } = await setup('es');
    const change = vi.spyOn(i18n, 'setLang');

    // WHEN
    TestBed.tick();

    // THEN
    expect(i18n.lang()).toBe('es');
    expect(change).not.toHaveBeenCalled();
  });

  it('keeps the saved preference es over SYS-01 = en', async () => {
    // GIVEN
    localStorage.setItem('tpi.lang', 'es');

    // WHEN
    const { i18n } = await setup('en', { active: 'es' });

    // THEN
    expect(i18n.lang()).toBe('es');
  });

  it('keeps the saved preference en over SYS-01 = es', async () => {
    // GIVEN
    localStorage.setItem('tpi.lang', 'en');

    // WHEN
    const { i18n } = await setup('es', { active: 'en' });

    // THEN
    expect(i18n.lang()).toBe('en');
  });

  it('does not save SYS-01 as the person preference', async () => {
    // GIVEN / WHEN
    await setup('en');

    // THEN
    expect(localStorage.getItem('tpi.lang')).toBeNull();
  });

  it('waits for the settings: signed out it keeps the default, then applies SYS-01 when they arrive', async () => {
    // GIVEN
    const { i18n, settings } = await setup('en', { loaded: false });
    expect(i18n.lang()).toBe('es');

    // WHEN
    settings.isLoaded.set(true);
    TestBed.tick();

    // THEN
    expect(i18n.lang()).toBe('en');
  });

  it('does not override a later pick when the settings reload with the same SYS-01', async () => {
    // GIVEN
    const { i18n, settings } = await setup('en');
    await i18n.selectLang('es');

    // WHEN: a reload brings a new list with the same language
    settings.settings.update(current => ({ ...current, numberLocale: 'en-US' }));
    TestBed.tick();

    // THEN
    expect(i18n.lang()).toBe('es');
    expect(localStorage.getItem('tpi.lang')).toBe('es');
  });

  it('does not fight the admin preview on the settings screen while SYS-01 stays the same', async () => {
    // GIVEN
    const { i18n } = await setup('es');

    // WHEN: the settings screen previews English without saving
    await i18n.setLang('en');
    TestBed.tick();

    // THEN
    expect(i18n.lang()).toBe('en');
    expect(localStorage.getItem('tpi.lang')).toBeNull();
  });

  it('applies a saved SYS-01 to the session of whoever has no preference, without saving it', async () => {
    // GIVEN
    const { i18n, settings } = await setup('es');

    // WHEN
    await firstValueFrom(settings.update('SYS-01', 'en'));
    TestBed.tick();

    // THEN
    expect(i18n.lang()).toBe('en');
    expect(localStorage.getItem('tpi.lang')).toBeNull();
  });

  it('leaves the preference of whoever saves SYS-01 for their next visit', async () => {
    // GIVEN: an admin who picked Spanish previews and saves English
    localStorage.setItem('tpi.lang', 'es');
    const { i18n, settings } = await setup('es', { active: 'es' });
    await i18n.setLang('en');

    // WHEN
    await firstValueFrom(settings.update('SYS-01', 'en'));
    TestBed.tick();

    // THEN: the session shows the saved language and the preference is untouched
    expect(i18n.lang()).toBe('en');
    expect(localStorage.getItem('tpi.lang')).toBe('es');
  });

  it('applies SYS-01 only once per value, without repeated language changes', async () => {
    // GIVEN
    const { i18n, settings } = await setup('es');
    const change = vi.spyOn(i18n, 'setLang');

    // WHEN
    await firstValueFrom(settings.update('SYS-01', 'en'));
    TestBed.tick();
    settings.settings.update(current => ({ ...current, numberLocale: 'en-US' }));
    TestBed.tick();
    TestBed.tick();

    // THEN
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith('en');
  });
});
