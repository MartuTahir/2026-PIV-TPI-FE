import { COURSE_UUID, MOCK_COURSE_POOL, MOCK_STUDENT } from './ai-consumption-users.fixture';
import { UserConsumption, UsersConsumption } from './ai-consumption.models';
import { compareUsd } from './decimal-usd';
import { mergeUsersPages, sortUsers, toUsersSort } from './users-sort';

/** A student row with the given id and figures. */
function row(userId: string, overrides: Partial<UserConsumption> = {}): UserConsumption {
  return { ...MOCK_STUDENT, userId, ...overrides };
}

const NAMES = new Map([
  ['a', 'Ana'],
  ['b', 'Bruno'],
  ['c', 'Álvaro'],
]);

const LABELS = {
  user: (item: UserConsumption): string => NAMES.get(item.userId) ?? 'Usuario sin nombre',
  course: (item: UserConsumption): string => item.courseCohortId,
};

describe('sortUsers', () => {
  const rows = [
    row('a', { consumedUsd: '10.0000', calls: 3, tokens: 50 }),
    row('b', { consumedUsd: '9.5000', calls: 12, tokens: 10 }),
    row('c', { consumedUsd: '0.0013', calls: 1, tokens: 900 }),
  ];

  it('sortUsers_costAscending_sortsEveryRowByTheExactAmount', () => {
    // GIVEN: 10 and 9.5 would sort wrong as text
    const sort = { key: 'consumed', direction: 'asc' } as const;

    // WHEN
    const sorted = sortUsers(rows, sort, LABELS);

    // THEN
    expect(sorted.map(item => item.userId)).toEqual(['c', 'b', 'a']);
  });

  it('sortUsers_callsDescending_putsTheMostCallsFirst', () => {
    // GIVEN
    const sort = { key: 'calls', direction: 'desc' } as const;

    // WHEN
    const sorted = sortUsers(rows, sort, LABELS);

    // THEN
    expect(sorted.map(item => item.calls)).toEqual([12, 3, 1]);
  });

  it('sortUsers_userAscending_sortsByTheNameOnScreenIgnoringAccents', () => {
    // GIVEN
    const sort = { key: 'user', direction: 'asc' } as const;

    // WHEN
    const sorted = sortUsers(rows, sort, LABELS);

    // THEN
    expect(sorted.map(item => LABELS.user(item))).toEqual(['Álvaro', 'Ana', 'Bruno']);
  });

  it('sortUsers_noSort_keepsTheServiceOrderInANewArray', () => {
    // GIVEN
    const sort = null;

    // WHEN
    const sorted = sortUsers(rows, sort, LABELS);

    // THEN
    expect(sorted).toEqual(rows);
    expect(sorted).not.toBe(rows);
  });

  it('sortUsers_rowsThatTie_keepTheirServiceOrder', () => {
    // GIVEN
    const tied = [row('a', { calls: 5 }), row('b', { calls: 5 }), row('c', { calls: 1 })];

    // WHEN
    const sorted = sortUsers(tied, { key: 'calls', direction: 'desc' }, LABELS);

    // THEN
    expect(sorted.map(item => item.userId)).toEqual(['a', 'b', 'c']);
  });
});

describe('toUsersSort', () => {
  it('toUsersSort_professorsTableKeys_readAsTheSharedColumns', () => {
    // GIVEN
    const emitted = [
      ['cost', 'asc'],
      ['professor', 'desc'],
      ['tokens', 'asc'],
    ];

    // WHEN
    const sorts = emitted.map(([key, direction]) => toUsersSort(key, direction));

    // THEN
    expect(sorts).toEqual([
      { key: 'consumed', direction: 'asc' },
      { key: 'user', direction: 'desc' },
      { key: 'tokens', direction: 'asc' },
    ]);
  });

  it('toUsersSort_columnThatDoesNotSort_returnsNull', () => {
    // GIVEN
    const key = 'detail';

    // WHEN
    const sort = toUsersSort(key, 'asc');

    // THEN
    expect(sort).toBeNull();
  });
});

describe('compareUsd', () => {
  it('compareUsd_amounts_comparesExactlyAndPutsUnreadableLast', () => {
    // GIVEN
    const amounts = ['n/a', '10.0000', '9.5000', '0.0013'];

    // WHEN
    const sorted = [...amounts].sort(compareUsd);

    // THEN
    expect(sorted).toEqual(['0.0013', '9.5000', '10.0000', 'n/a']);
  });
});

describe('mergeUsersPages', () => {
  function page(items: UserConsumption[], number: number): UsersConsumption {
    return {
      role: 'STUDENT',
      includeNonAi: false,
      estimated: true,
      items,
      coursePools: [MOCK_COURSE_POOL],
      page: { number, size: 100, totalItems: 3, totalPages: 2 },
    };
  }

  it('mergeUsersPages_twoPages_keepsEveryRowInOrderAndEachPoolOnce', () => {
    // GIVEN
    const pages = [page([row('a'), row('b')], 0), page([row('c')], 1)];

    // WHEN
    const merged = mergeUsersPages(pages);

    // THEN
    expect(merged.items.map(item => item.userId)).toEqual(['a', 'b', 'c']);
    expect(merged.coursePools.map(pool => pool.courseCohortId)).toEqual([COURSE_UUID]);
    expect(merged.page).toEqual({ number: 0, size: 3, totalItems: 3, totalPages: 1 });
  });
});
