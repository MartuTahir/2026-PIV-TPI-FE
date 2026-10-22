import { describe, expect, it } from 'vitest';

import { IdempotencyKeyStore, newIdempotencyKey } from './idempotency-key.store';

function sequence(): () => string {
  let next = 0;
  return () => `key-${++next}`;
}

describe('IdempotencyKeyStore', () => {
  it('gives the same key to every try of the same execution', () => {
    const store = new IdempotencyKeyStore(sequence());

    expect(store.keyFor('exec-1')).toBe('key-1');
    expect(store.keyFor('exec-1')).toBe('key-1');
  });

  it('gives each execution its own key', () => {
    const store = new IdempotencyKeyStore(sequence());

    expect(store.keyFor('exec-1')).toBe('key-1');
    expect(store.keyFor('exec-2')).toBe('key-2');
  });

  it('starts a new action with a new key once the old one is released', () => {
    const store = new IdempotencyKeyStore(sequence());
    store.keyFor('exec-1');

    store.release('exec-1');

    expect(store.keyFor('exec-1')).toBe('key-2');
  });

  it('ignores the release of an execution it never saw', () => {
    const store = new IdempotencyKeyStore(sequence());

    expect(() => store.release('nope')).not.toThrow();
  });
});

describe('newIdempotencyKey', () => {
  it('builds a different key of at most 100 characters each time', () => {
    const first = newIdempotencyKey();
    const second = newIdempotencyKey();

    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThanOrEqual(100);
  });
});
