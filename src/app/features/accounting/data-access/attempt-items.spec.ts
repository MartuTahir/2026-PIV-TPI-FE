import { afterEach, describe, expect, it } from 'vitest';

import type { BackendInventoryItem } from './accounting-http/backend-accounting.dto';
import {
  consumedBy,
  hideAttemptItems,
  isAttemptItemsHidden,
  outcomeOf,
  readAttemptItems,
  reservedFor,
  saveAttemptItems,
  stateOf,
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

  it('names only the units Accounting says it reserved for the challenge', () => {
    const items = [
      unit('a', 'RESERVED', { reservedChallengeId: 'chal-1' }),
      unit('b', 'RESERVED', { reservedChallengeId: 'chal-2' }),
      unit('c', 'RESERVED'),
      unit('d', 'EQUIPPED'),
    ];

    expect(reservedFor(items, 'chal-1')).toEqual([
      { id: 'a', name: 'Item a', art: { kind: 'shield', tier: 1 } },
    ]);
  });

  it('tells whether the Motor took each confirmed item while the attempt runs', () => {
    const items = [unit('a', 'RESERVED'), unit('b', 'EQUIPPED')];

    expect(stateOf({ id: 'a', name: 'A' }, items)).toBe('reserved');
    expect(stateOf({ id: 'b', name: 'B' }, items)).toBe('notTaken');
    expect(stateOf({ id: 'gone', name: 'Gone' }, items)).toBe('notTaken');
  });

  it('reads the units the challenge consumed only from what Accounting records', () => {
    const items = [
      unit('a', 'CONSUMED', { consumedChallengeId: 'chal-1' }),
      unit('b', 'CONSUMED'),
      unit('c', 'CONSUMED', { consumedChallengeId: 'chal-2' }),
    ];

    expect(consumedBy(items, 'chal-1')).toEqual([
      { id: 'a', name: 'Item a', art: { kind: 'shield', tier: 1 } },
    ]);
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

    saveAttemptItems('att-1', {
      items: [{ id: 'a', name: 'Escudo' }],
      courseId: 'c-1',
      challengeId: 'chal-1',
    });

    expect(readAttemptItems('att-1')).toEqual({
      items: [{ id: 'a', name: 'Escudo' }],
      courseId: 'c-1',
      challengeId: 'chal-1',
    });
    expect(readAttemptItems('att-2')).toBeNull();
  });

  it('ignores a stored value that is not an entry', () => {
    sessionStorage.setItem('educa_attempt_items:att-1', '[{"id":"a","name":"A"}]');
    expect(readAttemptItems('att-1')).toBeNull();

    sessionStorage.setItem(
      'educa_attempt_items:att-1',
      '{"items":[{"id":"a"},{"id":"b","name":"B"}],"courseId":7}',
    );
    expect(readAttemptItems('att-1')).toEqual({ items: [{ id: 'b', name: 'B' }] });
  });

  it('remembers for the tab that the student hid the items of an attempt', () => {
    expect(isAttemptItemsHidden('att-1')).toBe(false);

    hideAttemptItems('att-1');

    expect(isAttemptItemsHidden('att-1')).toBe(true);
    expect(isAttemptItemsHidden('att-2')).toBe(false);
  });
});
