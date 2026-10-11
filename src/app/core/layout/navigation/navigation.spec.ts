import { describe, expect, it } from 'vitest';

import { isNavItemActive, NAVIGATION_BY_ROLE, NavItem, primaryRole } from './navigation';

describe('shell navigation', () => {
  const primaryPaths = (role: keyof typeof NAVIGATION_BY_ROLE): string[] =>
    NAVIGATION_BY_ROLE[role].primary.map(item => item.path);

  it('picks the most privileged role of the session', () => {
    expect(primaryRole(['STUDENT', 'ADMIN'])).toBe('ADMIN');
    expect(primaryRole(['PROFESSOR', 'GESTOR'])).toBe('GESTOR');
    expect(primaryRole(['PROFESSOR'])).toBe('PROFESSOR');
  });

  it('falls back to the student navigation without roles', () => {
    expect(primaryRole([])).toBe('STUDENT');
  });

  it('gives students the main destinations of the mock', () => {
    expect(primaryPaths('STUDENT')).toEqual([
      '/dashboard',
      '/courses',
      '/challenges',
      '/ranking',
      '/accounting',
      '/chat',
    ]);
  });

  it('gives professors course management first', () => {
    expect(primaryPaths('PROFESSOR')).toEqual([
      '/courses',
      '/challenges',
      '/ranking',
      '/marketplace',
      '/chat',
    ]);
  });

  it('shares the back office navigation between gestores and admins', () => {
    expect(NAVIGATION_BY_ROLE.GESTOR).toBe(NAVIGATION_BY_ROLE.ADMIN);
    expect(primaryPaths('ADMIN')).toEqual([
      '/admin',
      '/admin/whitelist',
      '/courses',
      '/challenges',
    ]);
  });

  it('keeps every route of a role reachable only once', () => {
    for (const navigation of Object.values(NAVIGATION_BY_ROLE)) {
      const paths = [...navigation.primary, ...navigation.secondary].map(item => item.path);
      expect(new Set(paths).size).toBe(paths.length);
    }
  });
});

describe('isNavItemActive', () => {
  const byPath = (role: keyof typeof NAVIGATION_BY_ROLE, path: string): NavItem =>
    NAVIGATION_BY_ROLE[role].primary.find(item => item.path === path)!;
  const backoffice = byPath('ADMIN', '/admin');
  const whitelist = byPath('ADMIN', '/admin/whitelist');
  const courses = byPath('STUDENT', '/courses');

  it('matches the item route and its subpages, ignoring query and fragment', () => {
    expect(isNavItemActive(courses, '/courses')).toBe(true);
    expect(isNavItemActive(courses, '/courses/12/edit?tab=1#top')).toBe(true);
    expect(isNavItemActive(courses, '/courses-archive')).toBe(false);
  });

  it('lights the backoffice on its own subpages but not on those of a sibling item', () => {
    expect(isNavItemActive(backoffice, '/admin')).toBe(true);
    expect(isNavItemActive(backoffice, '/admin/audit')).toBe(true);
    expect(isNavItemActive(backoffice, '/admin/llm/models')).toBe(true);
    expect(isNavItemActive(backoffice, '/admin/whitelist')).toBe(false);
    expect(isNavItemActive(backoffice, '/admin/users/3/role')).toBe(false);
    expect(isNavItemActive(whitelist, '/admin/whitelist')).toBe(true);
  });

  it('keeps the backoffice active on admin screens without an item of their own', () => {
    expect(isNavItemActive(backoffice, '/admin/settings')).toBe(true);
    expect(isNavItemActive(backoffice, '/admin/notification-triggers')).toBe(true);
  });

  it('lights exactly one item per role for every route and subpage of the role', () => {
    for (const navigation of Object.values(NAVIGATION_BY_ROLE)) {
      const items = [...navigation.primary, ...navigation.secondary];
      for (const { path } of items) {
        const active = items.filter(item => isNavItemActive(item, `${path}/sub`));
        expect(active.map(item => item.path)).toEqual([path]);
      }
    }
  });
});
