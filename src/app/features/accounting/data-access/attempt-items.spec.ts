import { afterEach, describe, expect, it } from 'vitest';

import type { BackendInventoryItem } from './accounting-http/backend-accounting.dto';
import {
  consumedBy,
  outcomeOf,
  readAttemptItems,
  reservedFor,
  saveAttemptItems,
} from './attempt-items';

function unit(
  id: string,
  status: BackendInventoryItem['status'],
  extra: Partial<BackendInventoryItem> = {},
): BackendInventoryItem {
  return {
    itemInstanceId: id,
    itemName: `Item ${id}`,
    itemType: 'SHIELD',
    status,
    createdDatetime: '2026-10-19T10:00:00Z',
    ...extra,
  };
}

describe('attempt items', () => {
  afterEach(() => sessionStorage.clear());

  it('names the units reserved for the challenge, or every reserved one when Accounting does not say', () => {
    const items = [
      unit('a', 'RESERVED', { reservedChallengeId: 'chal-1' }),
      unit('b', 'RESERVED', { reservedChallengeId: 'chal-2' }),
      unit('c', 'RESERVED'),
      unit('d', 'EQUIPPED'),
    ];

    expect(reservedFor(items, 'chal-1')).toEqual([
      { id: 'a', name: 'Item a' },
      { id: 'c', name: 'Item c' },
    ]);
  });

  it('reads the units the challenge consumed only from what Accounting records', () => {
    const items = [
      unit('a', 'CONSUMED', { consumedChallengeId: 'chal-1' }),
      unit('b', 'CONSUMED'),
      unit('c', 'CONSUMED', { consumedChallengeId: 'chal-2' }),
    ];

    expect(consumedBy(items, 'chal-1')).toEqual([{ id: 'a', name: 'Item a' }]);
  });

  it('tells what became of each item once the attempt is over', () => {
    const items = [
      unit('spent', 'CONSUMED'),
      unit('other', 'CONSUMED', { consumedChallengeId: 'chal-2' }),
      unit('back', 'EQUIPPED'),
      unit('waiting', 'RESERVED'),
    ];
    const of = (id: string): string => outcomeOf({ id, name: id }, items, 'chal-1');

    expect(of('spent')).toBe('consumed');
    expect(of('other')).toBe('returned');
    expect(of('back')).toBe('returned');
    expect(of('waiting')).toBe('pending');
    expect(of('missing')).toBe('pending');
  });

  it('keeps the entry items of each attempt for the tab', () => {
    expect(readAttemptItems('att-1')).toBeNull();

    saveAttemptItems('att-1', [{ id: 'a', name: 'Escudo' }]);

    expect(readAttemptItems('att-1')).toEqual([{ id: 'a', name: 'Escudo' }]);
    expect(readAttemptItems('att-2')).toBeNull();
  });

  it('ignores a stored value that is not a list of items', () => {
    sessionStorage.setItem('educa_attempt_items:att-1', '{"id":1}');
    expect(readAttemptItems('att-1')).toBeNull();

    sessionStorage.setItem('educa_attempt_items:att-1', '[{"id":"a"},{"id":"b","name":"B"}]');
    expect(readAttemptItems('att-1')).toEqual([{ id: 'b', name: 'B' }]);
  });
});
