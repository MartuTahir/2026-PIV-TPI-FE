import type { UserNotification } from './models/notification.model';
import {
  EMPTY_NOTIFICATION_FILTERS,
  acceptsLiveNotification,
  activeFilterCount,
  filtersFromQuery,
  filtersToQuery,
  hasActiveFilters,
  sameFilters,
  toFilterParams,
} from './notification-filters';

const live: UserNotification = {
  id: 'n-1',
  userId: 'user-1',
  title: 'Aviso',
  body: 'Cuerpo',
  isRead: false,
  createdAt: '2026-10-16T12:00:00.000Z',
  targetUrl: null,
  category: 'CHAT',
};

describe('notification filters', () => {
  it('sends nothing when no filter is in use', () => {
    expect(toFilterParams(EMPTY_NOTIFICATION_FILTERS)).toEqual({});
    expect(hasActiveFilters(EMPTY_NOTIFICATION_FILTERS)).toBe(false);
  });

  it('ignores a search box with only spaces', () => {
    const filters = { ...EMPTY_NOTIFICATION_FILTERS, q: '   ' };

    expect(toFilterParams(filters)).toEqual({});
    expect(hasActiveFilters(filters)).toBe(false);
  });

  it('accepts a live arrival when its category is selected or none is', () => {
    expect(acceptsLiveNotification(EMPTY_NOTIFICATION_FILTERS, live)).toBe(true);
    expect(
      acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, categories: ['CHAT'] }, live),
    ).toBe(true);
    expect(
      acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, categories: ['MARKET'] }, live),
    ).toBe(false);
  });

  it('files a live arrival without category under OTHER', () => {
    const uncategorized = { ...live, category: null };

    expect(
      acceptsLiveNotification(
        { ...EMPTY_NOTIFICATION_FILTERS, categories: ['OTHER'] },
        uncategorized,
      ),
    ).toBe(true);
  });

  it('keeps a live arrival only when the text and the day match', () => {
    expect(acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, q: 'parcial' }, live)).toBe(
      false,
    );
    expect(acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, q: 'aviso' }, live)).toBe(true);
    expect(
      acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, from: '2026-10-01' }, live),
    ).toBe(true);
    expect(
      acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, from: '2026-10-20' }, live),
    ).toBe(false);
  });

  it('compares categories regardless of order', () => {
    expect(
      sameFilters(
        { ...EMPTY_NOTIFICATION_FILTERS, categories: ['CHAT', 'MARKET'] },
        { ...EMPTY_NOTIFICATION_FILTERS, categories: ['MARKET', 'CHAT'] },
      ),
    ).toBe(true);
  });
});

describe('filters in the URL', () => {
  function reader(params: Record<string, string>): (name: string) => string | null {
    return name => params[name] ?? null;
  }

  it('round-trips filters and page through the query string', () => {
    const filters = {
      categories: ['CHAT', 'MARKET'],
      unreadOnly: true,
      from: '2026-10-01',
      to: '2026-10-15',
      q: 'parcial',
    };
    const query = filtersToQuery(filters, 2);

    const read = filtersFromQuery(name => query[name] ?? null);

    expect(query['page']).toBe('3');
    expect(read).toEqual({ filters, page: 2 });
  });

  it('removes every unused parameter from the URL', () => {
    expect(
      Object.values(filtersToQuery(EMPTY_NOTIFICATION_FILTERS, 0)).every(value => value === null),
    ).toBe(true);
  });

  it('counts each kind of filter once, whatever the number of categories', () => {
    expect(activeFilterCount(EMPTY_NOTIFICATION_FILTERS)).toBe(0);
    expect(
      activeFilterCount({
        categories: ['CHAT', 'MARKET'],
        unreadOnly: true,
        from: '2026-10-01',
        to: null,
        q: '  ',
      }),
    ).toBe(3);
    expect(activeFilterCount({ ...EMPTY_NOTIFICATION_FILTERS, to: '2026-10-02', q: 'hola' })).toBe(
      2,
    );
  });

  it('ignores malformed dates and pages', () => {
    const read = filtersFromQuery(reader({ from: '15/10/2026', page: 'dos' }));

    expect(read.filters.from).toBeNull();
    expect(read.page).toBe(0);
  });
});
