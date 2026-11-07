import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetTimezoneOptionsCache, timezoneOptions } from './timezone-options';

/** The name this engine lists a zone under: browsers keep different aliases of the same zone. */
function listedName(timeZone: string): string {
  return new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
}

describe('timezoneOptions', () => {
  const listed = Intl.supportedValuesOf('timeZone');

  it('offers every zone of the engine, labelled by place with the IANA id as description', () => {
    const options = timezoneOptions('');
    expect(options.map(option => option.value)).toEqual(listed);
    const madrid = options.find(option => option.value === 'Europe/Madrid');
    expect(madrid?.description).toBe('Europe/Madrid');
    expect(madrid?.label).toMatch(/^Madrid, Europe/);
  });

  it('keeps the list as it is when the saved zone is already in it', () => {
    expect(timezoneOptions(listed[0]).map(option => option.value)).toEqual(listed);
  });

  it('holds the saved zone exactly once, in place of the alias the engine lists it under', () => {
    const saved = 'America/Argentina/Cordoba';
    const values = timezoneOptions(saved).map(option => option.value);
    expect(values.filter(value => value === saved).length).toBe(1);
    expect(values.filter(value => listedName(value) === listedName(saved)).length).toBe(1);
    expect(values.length).toBe(listed.length + (listed.includes(listedName(saved)) ? 0 : 1));
  });

  it('adds a valid zone the engine does not list at the top', () => {
    const saved = 'Etc/GMT+5';
    if (listed.includes(saved) || listed.includes(listedName(saved))) return;
    const options = timezoneOptions(saved);
    expect(options[0].value).toBe(saved);
    expect(options.length).toBe(listed.length + 1);
  });
});

describe('timezoneOptions without Intl.supportedValuesOf', () => {
  const original = Object.getOwnPropertyDescriptor(Intl, 'supportedValuesOf');
  /** The fallback list: the browser's own zone and UTC, once each. */
  const fallback = [
    ...new Set([new Intl.DateTimeFormat().resolvedOptions().timeZone, 'UTC']),
  ].filter(Boolean);

  afterEach(() => {
    vi.restoreAllMocks();
    // An engine that never had the API gets no `supportedValuesOf: undefined` left behind.
    if (original) Object.defineProperty(Intl, 'supportedValuesOf', original);
    else delete (Intl as unknown as Record<string, unknown>)['supportedValuesOf'];
    // The next spec loads the list again from the real engine.
    resetTimezoneOptionsCache();
  });

  it('falls back to the browser zone and UTC when the API does not exist', () => {
    Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined, configurable: true });
    resetTimezoneOptionsCache();

    expect(timezoneOptions('').map(option => option.value)).toEqual(fallback);
  });

  it('falls back to the browser zone and UTC when the API throws', () => {
    vi.spyOn(Intl, 'supportedValuesOf').mockImplementation(() => {
      throw new RangeError('unsupported');
    });
    resetTimezoneOptionsCache();

    expect(timezoneOptions('').map(option => option.value)).toEqual(fallback);
  });

  it('still shows the saved zone with the fallback list', () => {
    Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined, configurable: true });
    resetTimezoneOptionsCache();

    const values = timezoneOptions('America/Argentina/Cordoba').map(option => option.value);
    expect(values.filter(value => value === 'America/Argentina/Cordoba').length).toBe(1);
  });
});
