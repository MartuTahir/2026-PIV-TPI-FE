import { UserLookup } from '../../../data-access/user-lookup.service';
import { ParameterHistoryEntry } from './parameter-history.model';
import {
  HistoryAuthorLookups,
  formatHistoryAuthor,
  historyAuthorIds,
  isSystemAuthor,
  toHistoryUserMap,
  withHistoryAuthors,
} from './parameter-history.view';

describe('formatHistoryAuthor', () => {
  it('should return Sistema with the SYSTEM label when there is no author', () => {
    expect(formatHistoryAuthor(null)).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
    expect(formatHistoryAuthor(undefined)).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
    expect(formatHistoryAuthor('')).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
  });

  it('should return Sistema and keep the original SYSTEM identifier', () => {
    expect(formatHistoryAuthor('SYSTEM')).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
  });

  it('should return Sistema and keep SYSTEM_SEED apart from SYSTEM', () => {
    expect(formatHistoryAuthor('SYSTEM_SEED')).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_SEED',
    });
  });

  it('should return Sistema for SYSTEM_ALIGN instead of showing it as a user', () => {
    expect(formatHistoryAuthor('SYSTEM_ALIGN')).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_ALIGN',
    });
  });

  it('should resolve user info from userMap when present', () => {
    const userMap = new Map([['u-123', { fullName: 'Luciano Paz', email: 'lpaz@example.com' }]]);
    expect(formatHistoryAuthor('u-123', userMap)).toEqual({
      displayName: 'Luciano Paz',
      email: 'lpaz@example.com',
      tooltip: 'u-123',
    });
  });

  it('should omit email if fullName is already the email', () => {
    const userMap = new Map([
      ['u-123', { fullName: 'lpaz@example.com', email: 'lpaz@example.com' }],
    ]);
    expect(formatHistoryAuthor('u-123', userMap)).toEqual({
      displayName: 'lpaz@example.com',
      email: undefined,
      tooltip: 'u-123',
    });
  });

  it('should fallback to changedBy when user is not found in map', () => {
    const userMap = new Map();
    expect(formatHistoryAuthor('unknown-uuid', userMap)).toEqual({
      displayName: 'unknown-uuid',
      tooltip: 'unknown-uuid',
    });
  });

  it('should show a loading label instead of the raw identifier while the author is looked up', () => {
    expect(formatHistoryAuthor('u-123', new Map(), true)).toEqual({
      displayName: 'Cargando autor…',
      tooltip: 'u-123',
    });
  });

  it('should not wait for a lookup to name system actions', () => {
    expect(formatHistoryAuthor('SYSTEM_SEED', new Map(), true)).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_SEED',
    });
  });
});

describe('isSystemAuthor', () => {
  it('should treat a missing author and every SYSTEM actor as the platform', () => {
    expect(isSystemAuthor(undefined)).toBe(true);
    expect(isSystemAuthor(null)).toBe(true);
    expect(isSystemAuthor('')).toBe(true);
    expect(isSystemAuthor('SYSTEM')).toBe(true);
    expect(isSystemAuthor('SYSTEM_SEED')).toBe(true);
    expect(isSystemAuthor('SYSTEM_ALIGN')).toBe(true);
  });

  it('should treat an account id as a real author', () => {
    expect(isSystemAuthor('usr-admin-1')).toBe(false);
  });

  it('should not take an id that only starts with SYSTEM for the platform', () => {
    // The history then names it as any other author, as the audit does.
    expect(isSystemAuthor('SYSTEMATIC-REVIEWER')).toBe(false);
    expect(formatHistoryAuthor('SYSTEMATIC-REVIEWER')).toEqual({
      displayName: 'SYSTEMATIC-REVIEWER',
      tooltip: 'SYSTEMATIC-REVIEWER',
    });
  });
});

describe('historyAuthorIds', () => {
  const entry = (version: number, changedBy: string): ParameterHistoryEntry => ({
    version,
    value: version,
    previousValue: null,
    reason: 'r',
    changedBy,
    changedAt: '2026-09-26T10:00:00Z',
  });

  it('should list each real author once, in order of appearance', () => {
    const entries = [entry(4, 'u-2'), entry(3, 'u-1'), entry(2, 'u-2'), entry(1, 'u-1')];

    expect(historyAuthorIds(entries)).toEqual(['u-2', 'u-1']);
  });

  it('should leave out the system actors and the entries without an author', () => {
    const entries = [
      entry(4, 'SYSTEM_ALIGN'),
      entry(3, 'u-1'),
      entry(2, 'SYSTEM_SEED'),
      entry(1, ''),
    ];

    expect(historyAuthorIds(entries)).toEqual(['u-1']);
  });

  it('should ask for nobody when the history is empty', () => {
    expect(historyAuthorIds([])).toEqual([]);
  });
});

describe('toHistoryUserMap', () => {
  const user: UserLookup = {
    id: 'u-1',
    firstNames: 'Luciano',
    lastNames: 'Paz',
    email: 'lpaz@example.com',
  };
  const lookedUp = (entries: [string, UserLookup][]): ReadonlyMap<string, UserLookup> =>
    new Map(entries);

  it('should index the accounts by id with their full name and email', () => {
    expect(toHistoryUserMap(lookedUp([['u-1', user]])).get('u-1')).toEqual({
      fullName: 'Luciano Paz',
      email: 'lpaz@example.com',
    });
  });

  it('should key each account by the id that was asked for, not by the id of the answer', () => {
    // users-service answered the lookup of "usr-ab-1" with the id in another letter case.
    const map = toHistoryUserMap(lookedUp([['usr-ab-1', { ...user, id: 'USR-AB-1' }]]));

    expect([...map.keys()]).toEqual(['usr-ab-1']);
    expect(formatHistoryAuthor('usr-ab-1', map).displayName).toBe('Luciano Paz');
  });

  it('should fall back to the email when the account has no names', () => {
    const map = toHistoryUserMap(lookedUp([['u-1', { ...user, firstNames: '', lastNames: '' }]]));

    expect(map.get('u-1')).toEqual({ fullName: 'lpaz@example.com', email: 'lpaz@example.com' });
  });

  it('should keep the name of an account whose email users-service does not show', () => {
    const map = toHistoryUserMap(lookedUp([['u-1', { ...user, email: null }]]));

    expect(map.get('u-1')).toEqual({ fullName: 'Luciano Paz', email: null });
    expect(formatHistoryAuthor('u-1', map)).toEqual({
      displayName: 'Luciano Paz',
      email: undefined,
      tooltip: 'u-1',
    });
  });

  it('should leave out an account with neither names nor email, so its id is shown', () => {
    const map = toHistoryUserMap(
      lookedUp([['u-1', { ...user, firstNames: '', lastNames: '', email: null }]]),
    );

    expect(map.has('u-1')).toBe(false);
  });
});

describe('withHistoryAuthors', () => {
  const entry = (version: number, changedBy: string): ParameterHistoryEntry => ({
    version,
    value: version,
    previousValue: null,
    reason: 'r',
    changedBy,
    changedAt: '2026-09-26T10:00:00Z',
  });
  const luciano: UserLookup = {
    id: 'u-1',
    firstNames: 'Luciano',
    lastNames: 'Paz',
    email: 'lpaz@example.com',
  };
  const lookups = (state: Partial<HistoryAuthorLookups> = {}): HistoryAuthorLookups => ({
    users: new Map(),
    unknown: new Set(),
    failed: new Set(),
    ...state,
  });
  const names = (state: Partial<HistoryAuthorLookups>, ...authors: string[]): string[] =>
    withHistoryAuthors(
      authors.map((author, index) => entry(authors.length - index, author)),
      lookups(state),
    ).map(version => version.author.displayName);

  it('should sort the versions newest first without touching the entries it was given', () => {
    const entries = [entry(1, 'SYSTEM'), entry(3, 'SYSTEM'), entry(2, 'SYSTEM')];

    const versions = withHistoryAuthors(entries, lookups());

    expect(versions.map(version => version.version)).toEqual([3, 2, 1]);
    expect(entries.map(version => version.version)).toEqual([1, 3, 2]);
  });

  it('should name the authors already resolved and keep the others loading', () => {
    expect(names({ users: new Map([['u-1', luciano]]) }, 'u-1', 'u-2', 'SYSTEM_SEED')).toEqual([
      'Luciano Paz',
      'Cargando autor…',
      'Sistema',
    ]);
  });

  it('should fall back to the identifier of an author users-service does not know', () => {
    expect(names({ unknown: new Set(['u-2']) }, 'u-2')).toEqual(['u-2']);
  });

  it('should fall back to the identifier of an author whose lookup failed', () => {
    expect(names({ failed: new Set(['u-2']) }, 'u-2')).toEqual(['u-2']);
  });

  it('should name an author whose account came back with its id in another letter case', () => {
    const users = new Map([['usr-ab-1', { ...luciano, id: 'USR-AB-1' }]]);

    expect(names({ users }, 'usr-ab-1')).toEqual(['Luciano Paz']);
  });
});
