import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { formatInstantDay, formatIsoDay } from '../../../core/format';
import { BackendInventoryItem } from '../../accounting/data-access/accounting-http/backend-accounting.dto';
import { formatDay, toCourseInventoryView } from './course-inventory.models';

function item(overrides: Partial<BackendInventoryItem>): BackendInventoryItem {
  return {
    itemInstanceId: 'i-1',
    itemName: 'Escudo rúnico',
    itemType: 'SHIELD',
    status: 'AVAILABLE',
    createdDatetime: '2026-09-30T12:00:00Z',
    ...overrides,
  };
}

const i18n = spanishI18n();
const format = {
  date: (value: string | Date, timeZone?: string): string =>
    (timeZone ? formatIsoDay(String(value), 'es-AR') : formatInstantDay(value, 'es-AR')) ?? '',
};

describe('toCourseInventoryView', () => {
  it('labels the type and status and formats the purchase day', () => {
    expect(toCourseInventoryView(i18n, format, [item({})])).toEqual([
      {
        id: 'i-1',
        name: 'Escudo rúnico',
        typeLabel: 'Escudo',
        status: { label: 'Disponible', tone: 'green' },
        acquiredOn: '30/09/2026',
      },
    ]);
  });

  it('lists usable items first and the newest first within a status', () => {
    const rows = toCourseInventoryView(i18n, format, [
      item({ itemInstanceId: 'consumed', status: 'CONSUMED' }),
      item({ itemInstanceId: 'old', createdDatetime: '2026-09-01T10:00:00Z' }),
      item({ itemInstanceId: 'equipped', status: 'EQUIPPED' }),
      item({ itemInstanceId: 'new', createdDatetime: '2026-09-29T10:00:00Z' }),
    ]);

    expect(rows.map(row => row.id)).toEqual(['new', 'old', 'equipped', 'consumed']);
  });

  it('shows the raw code of an item type it does not know', () => {
    expect(
      toCourseInventoryView(i18n, format, [item({ itemType: 'MYSTERY_BOX' })])[0]?.typeLabel,
    ).toBe('MYSTERY_BOX');
  });

  it('does not mutate the backend list', () => {
    const items = [
      item({ itemInstanceId: 'b', status: 'CONSUMED' }),
      item({ itemInstanceId: 'a' }),
    ];

    toCourseInventoryView(i18n, format, items);

    expect(items.map(i => i.itemInstanceId)).toEqual(['b', 'a']);
  });

  it('falls back to the raw status code with neutral tone for unknown statuses', () => {
    const rows = toCourseInventoryView(i18n, format, [
      item({ status: 'EXPIRED' as unknown as BackendInventoryItem['status'] }),
    ]);

    expect(rows[0]?.status).toEqual({ label: 'EXPIRED', tone: 'neutral' });
  });

  it('handles empty or missing createdDatetime gracefully without crashing sort or format', () => {
    const rows = toCourseInventoryView(i18n, format, [
      item({ itemInstanceId: 'no-date', createdDatetime: '' }),
      item({ itemInstanceId: 'with-date', createdDatetime: '2026-09-30T12:00:00Z' }),
    ]);

    expect(rows.map(r => r.id)).toEqual(['with-date', 'no-date']);
    expect(rows[1]?.acquiredOn).toBe('');
  });
});

describe('formatDay', () => {
  it('shows a zoned timestamp in the local day, not the UTC one', () => {
    // 01:30 UTC is still the previous day in UTC-3.
    expect(formatDay('2026-10-01T01:30:00Z', format)).toBe('30/09/2026');
    expect(formatDay('2026-09-30T22:30:00-03:00', format)).toBe('30/09/2026');
  });

  it('keeps the written day of a timestamp without a zone', () => {
    expect(formatDay('2026-09-30T22:30:00', format)).toBe('30/09/2026');
  });

  it('returns an empty label for missing or malformed values', () => {
    expect(formatDay(null, format)).toBe('');
    expect(formatDay('ayer', format)).toBe('');
  });
});
