import type { Floor, Term } from './privacy.models';
import { draftRequirements } from './retention-floors';

const floors: Floor[] = [
  { category: 'B', minDays: 30, recommendedDays: 180 },
  { category: 'C', minDays: 730, recommendedDays: 1825 },
  { category: 'D', minDays: 1, recommendedDays: 30 },
];
const current: Term[] = [
  { dataKey: 'users.profile', termDays: 0, category: 'A' },
  { dataKey: 'users.outbox', termDays: 7, category: 'B' },
  { dataKey: 'users.activity', termDays: 365, category: 'B' },
  { dataKey: 'users.identity', termDays: 1825, category: 'C' },
  { dataKey: 'users.processed_events', termDays: null, category: 'D' },
];
const edit = (dataKey: string, termDays: number | null): Term[] =>
  current.map(term => (term.dataKey === dataKey ? { ...term, termDays } : term));

describe('draftRequirements', () => {
  it('sends only what changed and treats no change as nothing to save', () => {
    expect(draftRequirements(current, current, floors).changed).toEqual([]);
    expect(
      draftRequirements(edit('users.activity', 200), current, floors).changed.map(t => t.dataKey),
    ).toEqual(['users.activity']);
  });

  it('does not block the save for a violation the template already had', () => {
    // outbox is at 7 days, under the floor of 30, and was not touched
    const result = draftRequirements(edit('users.activity', 200), current, floors);
    expect(result.blocking).toEqual([]);
  });

  it('blocks a change that breaks the floor, and a zero on B or D', () => {
    expect(draftRequirements(edit('users.activity', 10), current, floors).blocking[0].issue).toBe(
      'BELOW_FLOOR',
    );
    expect(draftRequirements(edit('users.activity', 0), current, floors).blocking[0].issue).toBe(
      'ZERO_NOT_ALLOWED',
    );
  });

  it('asks for a justification when a C term goes under the recommended one or a term gets longer', () => {
    expect(draftRequirements(edit('users.identity', 1000), current, floors).justification).toBe(
      'C_BELOW_RECOMMENDED',
    );
    expect(draftRequirements(edit('users.activity', 400), current, floors).justification).toBe(
      'LONGER_THAN_PUBLISHED',
    );
    expect(
      draftRequirements(edit('users.activity', 200), current, floors).justification,
    ).toBeNull();
  });

  it('never sends category A, with or without the category in the term', () => {
    const noCategory = current.map(term =>
      term.dataKey === 'users.profile' ? { dataKey: term.dataKey, termDays: 30 } : term,
    );
    expect(draftRequirements(noCategory, current, floors).changed).toEqual([]);
  });
});
