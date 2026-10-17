import { DEFAULT_SYSTEM_SETTINGS, SystemSetting, toSystemSettings } from './system-settings.models';

describe('toSystemSettings', () => {
  const entry = (key: string, value: unknown): SystemSetting => ({ key, value, version: 1 });

  it('answers the defaults when nothing arrived', () => {
    expect(toSystemSettings(undefined)).toEqual(DEFAULT_SYSTEM_SETTINGS);
    expect(toSystemSettings([])).toEqual(DEFAULT_SYSTEM_SETTINGS);
  });

  it('types every key the backend returns', () => {
    const settings = toSystemSettings([
      entry('SYS-01', 'en'),
      entry('SYS-02', 'UTC'),
      entry('SYS-03', 'yyyy-MM-dd'),
      entry('SYS-04', 'en-US'),
      entry('SYS-05', { minDays: 1, defaultDays: 14, maxDays: 90 }),
    ]);

    expect(settings).toEqual({
      language: 'en',
      timeZone: 'UTC',
      dateTimeFormat: 'yyyy-MM-dd',
      numberLocale: 'en-US',
      reportLimits: { minDays: 1, defaultDays: 14, maxDays: 90 },
    });
  });

  it('falls back key by key, keeping the valid ones', () => {
    const settings = toSystemSettings([entry('SYS-01', 'fr'), entry('SYS-03', 'yyyy-MM-dd')]);

    expect(settings.language).toBe('es');
    expect(settings.dateTimeFormat).toBe('yyyy-MM-dd');
  });

  it('ignores a blank text value', () => {
    expect(toSystemSettings([entry('SYS-03', '   ')]).dateTimeFormat).toBe('dd/MM/yyyy HH:mm');
  });

  it('answers the defaults when the body is not a list', () => {
    const wrapped = { content: [entry('SYS-01', 'en')] } as unknown as SystemSetting[];

    expect(toSystemSettings(wrapped)).toEqual(DEFAULT_SYSTEM_SETTINGS);
  });

  it('rejects a time zone Intl does not know, so the date formatters never throw', () => {
    expect(toSystemSettings([entry('SYS-02', 'America/Cordova')]).timeZone).toBe(
      DEFAULT_SYSTEM_SETTINGS.timeZone,
    );
    expect(toSystemSettings([entry('SYS-02', 'Europe/Madrid')]).timeZone).toBe('Europe/Madrid');
  });

  it('rejects a locale tag Intl cannot use, so the number formatters never throw', () => {
    expect(toSystemSettings([entry('SYS-04', 'es_AR!')]).numberLocale).toBe(
      DEFAULT_SYSTEM_SETTINGS.numberLocale,
    );
    expect(toSystemSettings([entry('SYS-04', 'pt-BR')]).numberLocale).toBe('pt-BR');
  });

  const invalidReportLimits: [string, unknown][] = [
    ['min above max', { minDays: 200, defaultDays: 30, maxDays: 180 }],
    ['default outside the range', { minDays: 7, defaultDays: 365, maxDays: 180 }],
    ['a decimal', { minDays: 7.5, defaultDays: 30, maxDays: 180 }],
    ['a zero', { minDays: 0, defaultDays: 30, maxDays: 180 }],
    ['a missing field', { minDays: 7, maxDays: 180 }],
    ['text instead of an object', '7-30-180'],
  ];

  for (const [description, value] of invalidReportLimits) {
    it(`rejects report limits with ${description}`, () => {
      expect(toSystemSettings([entry('SYS-05', value)]).reportLimits).toEqual(
        DEFAULT_SYSTEM_SETTINGS.reportLimits,
      );
    });
  }
});
