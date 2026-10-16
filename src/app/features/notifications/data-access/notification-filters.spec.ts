import type { UserNotification } from './models/notification.model';
import {
  EMPTY_NOTIFICATION_FILTERS,
  acceptsLiveNotification,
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

  it('leaves live arrivals out of a list filtered by text or dates', () => {
    expect(acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, q: 'parcial' }, live)).toBe(
      false,
    );
    expect(
      acceptsLiveNotification({ ...EMPTY_NOTIFICATION_FILTERS, from: '2026-10-01' }, live),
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
