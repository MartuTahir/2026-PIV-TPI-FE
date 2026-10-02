import { BackendInventoryItem } from '../../accounting/data-access/accounting-http/backend-accounting.dto';
import { toCourseInventoryView } from './course-inventory.models';

function item(overrides: Partial<BackendInventoryItem>): BackendInventoryItem {
  return {
    itemInstanceId: 'i-1',
    itemName: 'Escudo rúnico',
    itemType: 'SHIELD',
    status: 'AVAILABLE',
    createdDatetime: '2026-09-30T10:00:00Z',
    ...overrides,
  };
}

describe('toCourseInventoryView', () => {
  it('labels the type and status and formats the purchase day', () => {
    expect(toCourseInventoryView([item({})])).toEqual([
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
    const rows = toCourseInventoryView([
      item({ itemInstanceId: 'consumed', status: 'CONSUMED' }),
      item({ itemInstanceId: 'old', createdDatetime: '2026-09-01T10:00:00Z' }),
      item({ itemInstanceId: 'equipped', status: 'EQUIPPED' }),
      item({ itemInstanceId: 'new', createdDatetime: '2026-09-29T10:00:00Z' }),
    ]);

    expect(rows.map(row => row.id)).toEqual(['new', 'old', 'equipped', 'consumed']);
  });

  it('shows the raw code of an item type it does not know', () => {
    expect(toCourseInventoryView([item({ itemType: 'MYSTERY_BOX' })])[0]?.typeLabel).toBe(
      'MYSTERY_BOX',
    );
  });

  it('does not mutate the backend list', () => {
    const items = [
      item({ itemInstanceId: 'b', status: 'CONSUMED' }),
      item({ itemInstanceId: 'a' }),
    ];

    toCourseInventoryView(items);

    expect(items.map(i => i.itemInstanceId)).toEqual(['b', 'a']);
  });

  it('falls back to the raw status code with neutral tone for unknown statuses', () => {
    const rows = toCourseInventoryView([
      item({ status: 'EXPIRED' as unknown as BackendInventoryItem['status'] }),
    ]);

    expect(rows[0]?.status).toEqual({ label: 'EXPIRED', tone: 'neutral' });
  });

  it('handles empty or missing createdDatetime gracefully without crashing sort or format', () => {
    const rows = toCourseInventoryView([
      item({ itemInstanceId: 'no-date', createdDatetime: '' }),
      item({ itemInstanceId: 'with-date', createdDatetime: '2026-09-30T10:00:00Z' }),
    ]);

    expect(rows.map(r => r.id)).toEqual(['with-date', 'no-date']);
    expect(rows[1]?.acquiredOn).toBe('');
  });
});
