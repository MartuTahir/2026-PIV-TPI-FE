import { describe, expect, it } from 'vitest';

import { messageClock } from './agent-chat-time';

describe('messageClock', () => {
  it('writes the hour on a 24-hour clock, also in locales that use 12 hours', () => {
    const clock = messageClock('en-US');
    const afternoon = new Date(2026, 10, 6, 14, 5).toISOString();
    const midnight = new Date(2026, 10, 6, 0, 7).toISOString();

    expect(clock(afternoon)).toBe('14:05');
    expect(clock(midnight)).toBe('00:07');
  });

  it('reads dates with microseconds', () => {
    const clock = messageClock('es-AR');
    const local = new Date(2026, 10, 6, 8, 9, 10, 123);
    const iso = local.toISOString().replace('Z', '456Z');

    expect(clock(iso)).toBe('08:09');
  });

  it('gives nothing for a date it cannot read', () => {
    expect(messageClock('es-AR')('not a date')).toBe('');
  });
});
