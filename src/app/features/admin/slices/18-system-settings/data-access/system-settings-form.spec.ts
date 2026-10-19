import '@angular/compiler';
import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SYSTEM_SETTINGS,
  SUPPORTED_NUMBER_LOCALES,
  SystemSettings,
  toSystemSettings,
} from '../../../../../core/config/system-settings';

import {
  changedSettings,
  DATE_TIME_FORMATS,
  dirtyFields,
  formatDatePreview,
  formatNumberPreview,
  NUMBER_LOCALES,
  NUMBER_LOCALE_NAME_KEYS,
  ReportLimitsDraft,
  isDirty,
  rebaseDraft,
  toDraft,
  validateInstitutionalDomain,
  validateReportLimits,
  withCurrent,
  zoneOffset,
} from './system-settings-form';

registerLocaleData(localeEsAr, 'es-AR');

const limits = (minDays: string, defaultDays: string, maxDays: string): ReportLimitsDraft => ({
  minDays,
  defaultDays,
  maxDays,
});

describe('system settings form', () => {
  it('offers only the number locales the front can format, each with a name', () => {
    expect(NUMBER_LOCALES).toEqual(SUPPORTED_NUMBER_LOCALES);
    expect(Object.keys(NUMBER_LOCALE_NAME_KEYS).sort()).toEqual([...NUMBER_LOCALES].sort());
  });

  it('offers only date formats the front keeps once saved', () => {
    for (const pattern of DATE_TIME_FORMATS) {
      const saved = toSystemSettings([{ key: 'SYS-03', value: pattern, version: 1 }]);
      expect(saved.dateTimeFormat).toBe(pattern);
    }
  });

  it('starts the draft from the saved settings, with the limits as text', () => {
    expect(toDraft(DEFAULT_SYSTEM_SETTINGS)).toEqual({
      language: 'es',
      timeZone: 'America/Argentina/Cordoba',
      dateTimeFormat: 'dd/MM/yyyy HH:mm',
      numberLocale: 'es-AR',
      reportLimits: limits('7', '30', '180'),
      institutionalDomain: 'institucion.edu',
    });
  });

  it('keeps a saved value that is not among the offered ones first', () => {
    expect(withCurrent(['a', 'b'], 'b')).toEqual(['a', 'b']);
    expect(withCurrent(['a', 'b'], 'z')).toEqual(['z', 'a', 'b']);
  });

  it('reads the offset of a time zone and falls back to UTC for an unknown one', () => {
    expect(zoneOffset('America/Argentina/Cordoba')).toBe('-0300');
    expect(zoneOffset('UTC')).toBe('+0000');
    expect(zoneOffset('Mars/Olympus')).toBe('+0000');
  });

  it('previews a date in the chosen pattern and zone', () => {
    expect(formatDatePreview('dd/MM/yyyy HH:mm', 'America/Argentina/Cordoba', 'es-AR')).toBe(
      '25/10/2026 14:45',
    );
    expect(formatDatePreview('yyyy-MM-dd HH:mm', 'UTC', 'en-US')).toBe('2026-10-25 17:45');
  });

  it('previews a number in the chosen locale', () => {
    expect(formatNumberPreview('es-AR')).toBe('1.234.567,89');
    expect(formatNumberPreview('en-US')).toBe('1,234,567.89');
    expect(formatNumberPreview('not a locale!')).toBeNull();
  });

  it('accepts report limits in order and within range', () => {
    expect(validateReportLimits(limits('7', '30', '180'))).toEqual({});
    expect(validateReportLimits(limits('1', '1', '366'))).toEqual({});
  });

  it('rejects days that are not whole numbers between 1 and 366', () => {
    expect(validateReportLimits(limits('0', '30', '180')).minDays).toBe(
      'admin.settings.errors.days',
    );
    expect(validateReportLimits(limits('7', '7.5', '180')).defaultDays).toBe(
      'admin.settings.errors.days',
    );
    expect(validateReportLimits(limits('7', '30', '367')).maxDays).toBe(
      'admin.settings.errors.days',
    );
    expect(validateReportLimits(limits('', '30', '180')).minDays).toBe(
      'admin.settings.errors.days',
    );
  });

  it('rejects report limits out of order, on both fields of the broken rule', () => {
    expect(validateReportLimits(limits('10', '5', '180'))).toEqual({
      minDays: 'admin.settings.errors.minAboveDefault',
      defaultDays: 'admin.settings.errors.defaultBelowMin',
    });
    expect(validateReportLimits(limits('7', '200', '180'))).toEqual({
      defaultDays: 'admin.settings.errors.defaultAboveMax',
      maxDays: 'admin.settings.errors.maxBelowDefault',
    });
    expect(validateReportLimits(limits('90', '30', '60'))).toEqual({
      minDays: 'admin.settings.errors.minAboveMax',
      defaultDays: 'admin.settings.errors.defaultBelowMin',
      maxDays: 'admin.settings.errors.maxBelowMin',
    });
  });

  it('names the changed settings in the order the form shows them', () => {
    const draft = {
      ...toDraft(DEFAULT_SYSTEM_SETTINGS),
      numberLocale: 'en-US',
      timeZone: 'UTC',
      reportLimits: limits('7', '30', ' 180 '),
    };

    expect(dirtyFields(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual(['timeZone', 'numberLocale']);
    expect(
      dirtyFields({ ...draft, reportLimits: limits('7', '45', '180') }, DEFAULT_SYSTEM_SETTINGS),
    ).toEqual(['timeZone', 'numberLocale', 'reportLimits']);
  });

  it('reads the offset in force at a given instant', () => {
    expect(zoneOffset('Europe/Madrid', new Date(Date.UTC(2026, 6, 1)))).toBe('+0200');
    expect(zoneOffset('Europe/Madrid', new Date(Date.UTC(2026, 0, 15)))).toBe('+0100');
  });

  it('lists only the changed settings, with the limits as numbers', () => {
    const draft = {
      ...toDraft(DEFAULT_SYSTEM_SETTINGS),
      dateTimeFormat: 'yyyy-MM-dd HH:mm',
      reportLimits: limits('7', ' 14 ', '180'),
    };

    expect(changedSettings(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([
      { key: 'SYS-03', field: 'dateTimeFormat', value: 'yyyy-MM-dd HH:mm' },
      {
        key: 'SYS-05',
        field: 'reportLimits',
        value: { minDays: 7, defaultDays: 14, maxDays: 180 },
      },
    ]);
  });

  it('lists nothing and is not dirty when the draft matches the saved settings', () => {
    const draft = toDraft(DEFAULT_SYSTEM_SETTINGS);

    expect(changedSettings(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([]);
    expect(isDirty(draft, DEFAULT_SYSTEM_SETTINGS)).toBe(false);
    expect(isDirty({ ...draft, language: 'en' }, DEFAULT_SYSTEM_SETTINGS)).toBe(true);
    expect(
      isDirty({ ...draft, reportLimits: limits('7', '', '180') }, DEFAULT_SYSTEM_SETTINGS),
    ).toBe(true);
  });

  it('carries only the edited fields over to newly saved settings', () => {
    const draft = { ...toDraft(DEFAULT_SYSTEM_SETTINGS), dateTimeFormat: 'yyyy-MM-dd HH:mm' };
    const next: SystemSettings = {
      ...DEFAULT_SYSTEM_SETTINGS,
      numberLocale: 'en-US',
      language: 'en',
    };

    expect(rebaseDraft(draft, DEFAULT_SYSTEM_SETTINGS, next)).toEqual({
      ...toDraft(next),
      dateTimeFormat: 'yyyy-MM-dd HH:mm',
    });
    expect(rebaseDraft(toDraft(DEFAULT_SYSTEM_SETTINGS), DEFAULT_SYSTEM_SETTINGS, next)).toEqual(
      toDraft(next),
    );
  });

  it('reads a limit typed as "07" or " 30 " as the saved number, as the save does', () => {
    const draft = {
      ...toDraft(DEFAULT_SYSTEM_SETTINGS),
      reportLimits: limits('07', ' 30 ', '180'),
    };

    expect(dirtyFields(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([]);
    expect(changedSettings(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([]);
  });

  it('accepts a valid domain name with at least one dot', () => {
    expect(validateInstitutionalDomain('institucion.edu')).toBeNull();
    expect(validateInstitutionalDomain('frc.utn.edu.ar')).toBeNull();
    expect(validateInstitutionalDomain('my-school.org')).toBeNull();
  });

  it('rejects an empty or invalid domain name', () => {
    expect(validateInstitutionalDomain('')).toBe('admin.settings.errors.domainRequired');
    expect(validateInstitutionalDomain('   ')).toBe('admin.settings.errors.domainRequired');
    expect(validateInstitutionalDomain('nodots')).toBe('admin.settings.errors.domainInvalid');
    expect(validateInstitutionalDomain('user@domain.com')).toBe(
      'admin.settings.errors.domainInvalid',
    );
    expect(validateInstitutionalDomain('https://domain.com')).toBe(
      'admin.settings.errors.domainInvalid',
    );
    expect(validateInstitutionalDomain('192.168.1.1')).toBe('admin.settings.errors.domainInvalid');
    expect(validateInstitutionalDomain('dominio.123')).toBe('admin.settings.errors.domainInvalid');
  });

  it('treats uppercase and trimmed domain as clean if it matches saved value case-insensitively', () => {
    const draft = {
      ...toDraft(DEFAULT_SYSTEM_SETTINGS),
      institutionalDomain: '  INSTITUCION.EDU  ',
    };

    expect(dirtyFields(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([]);
    expect(changedSettings(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([]);
  });

  it('includes institutionalDomain in changedSettings and dirtyFields, normalized to lowercase', () => {
    const draft = {
      ...toDraft(DEFAULT_SYSTEM_SETTINGS),
      institutionalDomain: '  NUEVA-INSTITUCION.EDU  ',
    };

    expect(dirtyFields(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual(['institutionalDomain']);
    expect(changedSettings(draft, DEFAULT_SYSTEM_SETTINGS)).toEqual([
      {
        key: 'SYS-06',
        field: 'institutionalDomain',
        value: 'nueva-institucion.edu',
      },
    ]);
  });
});
