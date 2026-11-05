import type { GenericComboboxOption } from '@2026-p4-fe/ui';

/** UTC offset of a zone right now, as the browser names it (`GMT-3`), or '' when unknown. */
function currentOffset(timeZone: string): string {
  try {
    return (
      new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'shortOffset' })
        .formatToParts(new Date())
        .find(part => part.type === 'timeZoneName')?.value ?? ''
    );
  } catch {
    return '';
  }
}

/**
 * The zone as a person reads it: `America/Argentina/Cordoba` becomes "Cordoba, Argentina (GMT-3)".
 * The IANA id goes in the description, so searching by it still works.
 */
function zoneOption(timeZone: string): GenericComboboxOption {
  const [place, ...rest] = timeZone.split('/').reverse();
  const where = [place, rest[0]]
    .filter(Boolean)
    .map(part => part.replace(/_/g, ' '))
    .join(', ');
  const offset = currentOffset(timeZone);
  return {
    value: timeZone,
    label: offset ? `${where} (${offset})` : where,
    description: timeZone,
  };
}

let zones: readonly GenericComboboxOption[] | null = null;

/** The name this browser lists for a zone (`America/Argentina/Cordoba` is `America/Cordoba` in Chrome). */
function listedName(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  } catch {
    return timeZone;
  }
}

/**
 * The IANA zones this browser knows, ready for a combobox. Browsers list different names for the
 * same zone (Chrome keeps the old `America/Cordoba`, Firefox the new `America/Argentina/Cordoba`),
 * so the saved zone takes the place of its listed alias, keeping the saved id and no duplicate.
 * A zone the browser does not list at all (UTC in some lists) is added, so the field never shows
 * it empty.
 * @param current the zone the settings hold
 */
export function timezoneOptions(current: string): GenericComboboxOption[] {
  zones ??= Intl.supportedValuesOf('timeZone').map(zoneOption);
  if (!current || zones.some(zone => zone.value === current)) return [...zones];
  const alias = listedName(current);
  const index = zones.findIndex(zone => zone.value === alias);
  if (index < 0) return [zoneOption(current), ...zones];
  return zones.map((zone, at) => (at === index ? zoneOption(current) : zone));
}
