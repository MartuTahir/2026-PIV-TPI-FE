import { describe, expect, it } from 'vitest';

import type {
  BackendCoinsMovement,
  BackendLivesMovement,
} from './accounting-http/backend-accounting.dto';
import {
  filterMovements,
  groupMovementsByDay,
  summarizeMovements,
  toWalletMovements,
} from './accounting-movements';

const coin = (
  id: string,
  amount: number,
  at: string,
  description: string | null = null,
): BackendCoinsMovement => ({
  id,
  amount,
  balanceAfter: 0,
  movementType: amount >= 0 ? 'CHALLENGE_CREDIT' : 'DIRECT_PURCHASE_DEBIT',
  sourceReferenceId: null,
  description,
  createdDatetime: at,
  reversionOfId: null,
  reversedByEntryId: null,
});

const life = (id: string, quantity: number, at: string): BackendLivesMovement => ({
  id,
  quantity,
  livesAfter: 0,
  movementType: 'CHALLENGE_DEDUCT',
  sourceReferenceId: null,
  description: null,
  createdDatetime: at,
  reversionOfId: null,
  reversedByEntryId: null,
});

describe('accounting movements', () => {
  const movements = toWalletMovements(
    [
      coin('a', 20, '2026-10-07T10:00:00', 'Quiz: queries'),
      coin('b', -500, '2026-10-05T18:00:00', 'Poción'),
    ],
    [life('c', -1, '2026-10-06T09:00:00')],
  );

  it('merges both ledgers newest first', () => {
    expect(movements.map(m => m.id)).toEqual(['coins-a', 'lives-c', 'coins-b']);
  });

  it('falls back to the movement kind when there is no description', () => {
    expect(movements[1].title).toBe('Desafío');
  });

  it('filters by resource and accent-insensitive query', () => {
    expect(filterMovements(movements, 'lives', '')).toHaveLength(1);
    expect(filterMovements(movements, 'all', 'pocion')).toHaveLength(1);
  });

  it('summarizes gained, spent and lives', () => {
    expect(summarizeMovements(movements)).toEqual({
      coinsGained: 20,
      coinsSpent: -500,
      livesNet: -1,
    });
  });

  it('groups by day naming yesterday', () => {
    const groups = groupMovementsByDay(movements, new Date('2026-10-08T12:00:00'));
    expect(groups).toHaveLength(3);
    expect(groups[0].label).toBe('Ayer');
  });
});
