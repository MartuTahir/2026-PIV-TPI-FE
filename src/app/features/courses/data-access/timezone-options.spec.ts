import { describe, expect, it } from 'vitest';

import { timezoneOptions } from './timezone-options';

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
