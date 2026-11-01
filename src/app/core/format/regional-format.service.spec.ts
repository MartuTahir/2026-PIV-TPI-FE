import '@angular/compiler';
import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { Injector } from '@angular/core';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSettingsService,
  SystemSettings,
} from '../config/system-settings';
import {
  SystemSettingsStub,
  createSystemSettingsStub,
} from '../config/system-settings/system-settings.testing';
import { RegionalFormatService } from './regional-format.service';

/** 20/10/2026 17:30 UTC, 14:30 in Córdoba. */
const INSTANT = '2026-10-20T17:30:00Z';

describe('RegionalFormatService', () => {
  let settings: SystemSettingsStub;
  let service: RegionalFormatService;

  const useSettings = (changes: Partial<SystemSettings>): void =>
    settings.settings.set({ ...DEFAULT_SYSTEM_SETTINGS, ...changes });

  beforeAll(() => registerLocaleData(localeEsAr, 'es-AR'));

  beforeEach(() => {
    settings = createSystemSettingsStub();
    const injector = Injector.create({
      providers: [{ provide: SystemSettingsService, useValue: settings }, RegionalFormatService],
    });
    service = injector.get(RegionalFormatService);
  });

  it('formats with the defaults while the settings have not arrived', () => {
    expect(service.dateTime(INSTANT)).toBe('20/10/2026 14:30');
    expect(service.date(INSTANT)).toBe('20/10/2026');
    expect(service.time(INSTANT)).toBe('14:30');
    expect(service.number(1234.5)).toBe('1.234,5');
    expect(service.numberLocale()).toBe('es-AR');
    expect(service.numberSeparators()).toEqual({
      thousand: '.',
      decimal: ',',
      csvDelimiter: ';',
    });
  });

  it('follows SYS-03 as soon as an ADMIN changes it (HU19, scenario 1)', () => {
    useSettings({ dateTimeFormat: 'yyyy-MM-dd HH:mm' });

    expect(service.dateTime(INSTANT)).toBe('2026-10-20 14:30');
    expect(service.date(INSTANT)).toBe('2026-10-20');
  });

  it('shows the time with the time part of SYS-03', () => {
    useSettings({ dateTimeFormat: 'dd/MM/yyyy hh:mm a', numberLocale: 'en-US' });

    expect(service.time(INSTANT)).toBe('02:30 PM');
  });

  it('moves the instant to the SYS-02 zone', () => {
    useSettings({ timeZone: 'UTC' });

    expect(service.dateTime(INSTANT)).toBe('20/10/2026 17:30');
  });

  it('uses the SYS-04 separators for numbers', () => {
    useSettings({ numberLocale: 'en-US' });

    expect(service.number(1234.5, '1.2-2')).toBe('1,234.50');
    expect(service.numberLocale()).toBe('en-US');
    expect(service.numberSeparators()).toEqual({
      thousand: ',',
      decimal: '.',
      csvDelimiter: ',',
    });
  });

  it('falls back to dd/MM/yyyy for the date when SYS-03 has no date part (HU19 CA3)', () => {
    useSettings({ dateTimeFormat: 'HH:mm' });

    expect(service.date(INSTANT)).toBe('20/10/2026');
  });
});
