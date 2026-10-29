import { describe, expect, it } from 'vitest';

import { toModerationAuditPage } from './moderation-audit.mapper';

/** One entry as `ModerationAuditItemResponse` arrives after the case-converter interceptor. */
const backendItem = {
  id: 'a-1',
  moderatorUserId: 'u-6',
  moderatorSystemRole: 'STUDENT',
  isCohortModeratorDelegation: true,
  action: 'LOCK_POST',
  targetType: 'POST',
  targetId: 'p-2',
  reason: 'Se estaba yendo de tema.',
  details: {},
  createdAt: '2026-10-28T11:31:00Z',
};

describe('toModerationAuditPage', () => {
  it('reads the role and the delegation with the names the backend sends', () => {
    const page = toModerationAuditPage({ items: [backendItem], page: 0, size: 10, total: 1 });

    expect(page.items[0]).toMatchObject({
      moderatorRole: 'STUDENT',
      isDelegated: true,
      action: 'LOCK_POST',
      moderatorDisplayName: null,
    });
    expect(page.total).toBe(1);
  });

  it('keeps the moderator name when the backend sends it', () => {
    const page = toModerationAuditPage({
      items: [{ ...backendItem, moderatorDisplayName: 'Sofía Martínez' }],
    });

    expect(page.items[0].moderatorDisplayName).toBe('Sofía Martínez');
  });

  it('leaves the role empty and the delegation off when they are missing', () => {
    const {
      moderatorSystemRole: _role,
      isCohortModeratorDelegation: _delegated,
      ...bare
    } = backendItem;

    const page = toModerationAuditPage({ items: [bare] });

    expect(page.items[0].moderatorRole).toBeNull();
    expect(page.items[0].isDelegated).toBe(false);
  });

  it('reads an empty body as an empty page', () => {
    expect(toModerationAuditPage(null)).toEqual({ items: [], page: 0, size: 0, total: 0 });
  });
});
