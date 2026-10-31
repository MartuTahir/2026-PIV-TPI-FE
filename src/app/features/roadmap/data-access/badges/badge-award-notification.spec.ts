import { describe, expect, it } from 'vitest';

import type { UserNotification } from '../../../notifications/data-access/models/notification.model';
import { badgeAwardNotificationOf } from './badge-award-notification';

const notification = (overrides: Partial<UserNotification> = {}): UserNotification => ({
  id: 'notification-1',
  userId: 'student-1',
  title: 'Insignia',
  body: 'Obtenida',
  isRead: false,
  createdAt: '2026-10-30T20:00:00Z',
  targetUrl: null,
  notificationType: 'BADGE_AWARDED',
  ...overrides,
});

describe('badgeAwardNotificationOf', () => {
  it('reads the canonical action payload serialized by notifications', () => {
    expect(
      badgeAwardNotificationOf(
        notification({ actionPayload: '{"course_id":"course-1","badge_id":"badge-1"}' }),
      ),
    ).toEqual({ courseId: 'course-1', badgeId: 'badge-1' });
  });

  it('also reads a converted object and ignores unrelated notifications', () => {
    expect(
      badgeAwardNotificationOf(
        notification({ actionPayload: { courseId: 'course-1', badgeId: 'badge-1' } }),
      ),
    ).toEqual({ courseId: 'course-1', badgeId: 'badge-1' });
    expect(badgeAwardNotificationOf(notification({ notificationType: 'OTHER' }))).toBeNull();
  });

  it('rejects malformed or incomplete action payloads', () => {
    expect(badgeAwardNotificationOf(notification({ actionPayload: 'not-json' }))).toBeNull();
    expect(
      badgeAwardNotificationOf(notification({ actionPayload: { badgeId: 'badge-1' } })),
    ).toBeNull();
  });
});
