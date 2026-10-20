import { describe, expect, it } from 'vitest';

import {
  backofficeNavigation,
  isNavItemActive,
  NAVIGATION_BY_ROLE,
  NavItem,
  primaryRole,
} from './navigation';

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
      '/ranking',
      '/accounting',
      '/marketplace',
    ]);
    // Challenges are no longer entered from the rail: students reach them from the roadmap.
    expect(NAVIGATION_BY_ROLE.STUDENT.secondary).toEqual([]);
  });

  it('gives professors the home first, then course management', () => {
    expect(primaryPaths('PROFESSOR')).toEqual([
      '/dashboard',
      '/courses',
      '/ranking',
      '/marketplace',
    ]);
    expect(NAVIGATION_BY_ROLE.PROFESSOR.secondary).toEqual([]);
  });

  it('gives admins the overview and one item per Backoffice group', () => {
    expect(primaryPaths('ADMIN')).toEqual([
      '/admin',
      '/admin/users',
      '/admin/parameters',
      '/admin/llm/providers',
      '/admin/ai-consumption',
      '/admin/alerts',
      '/admin/reports/builder',
    ]);
    expect(NAVIGATION_BY_ROLE.ADMIN.secondary.map(item => item.path)).toEqual(['/courses']);
  });

  it('leaves out the groups the session cannot open and leads to the first section it can', () => {
    const gestor = backofficeNavigation(capability =>
      ['manageUsers', 'manageWhitelist'].includes(capability),
    );

    expect(gestor.primary.map(item => item.path)).toEqual(['/admin', '/admin/users']);
    expect(backofficeNavigation(() => false).primary.map(item => item.path)).toEqual(['/admin']);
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
  const overview = byPath('ADMIN', '/admin');
  const accounts = byPath('ADMIN', '/admin/users');
  const monitoring = byPath('ADMIN', '/admin/alerts');
  const courses = byPath('STUDENT', '/courses');

  it('matches the item route and its subpages, ignoring query and fragment', () => {
    expect(isNavItemActive(courses, '/courses')).toBe(true);
    expect(isNavItemActive(courses, '/courses/12/edit?tab=1#top')).toBe(true);
    expect(isNavItemActive(courses, '/courses-archive')).toBe(false);
  });

  it('lights a group on any of its sections, not only on the one it leads to', () => {
    expect(isNavItemActive(accounts, '/admin/users')).toBe(true);
    expect(isNavItemActive(accounts, '/admin/users/3/role')).toBe(true);
    expect(isNavItemActive(accounts, '/admin/whitelist')).toBe(true);
    expect(isNavItemActive(monitoring, '/admin/reports/kpis')).toBe(true);
    expect(isNavItemActive(monitoring, '/admin/reports/builder')).toBe(false);
  });

  it('lights the overview only outside the sections of a group', () => {
    expect(isNavItemActive(overview, '/admin')).toBe(true);
    expect(isNavItemActive(overview, '/admin/audit')).toBe(false);
    expect(isNavItemActive(overview, '/admin/users/3/role')).toBe(false);
    expect(isNavItemActive(overview, '/admin/llm/golden-set/runs')).toBe(false);
  });

  it('keeps the overview active on admin screens without a group of their own', () => {
    expect(isNavItemActive(overview, '/admin/notification-triggers')).toBe(true);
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

  it('lights Monitoreo on the AI governance console, only for who can open it', () => {
    const monitoring = (can: (capability: string) => boolean): NavItem | undefined =>
      backofficeNavigation(can as never).primary.find(
        item => item.labelKey === 'admin.backoffice.groups.monitoring',
      );
    const url = '/admin/ia-governance/calibration/c1';

    expect(
      isNavItemActive(
        monitoring(() => true)!,
        url,
      ),
    ).toBe(true);
    expect(
      isNavItemActive(
        monitoring(capability => capability !== 'viewIaGovernanceAlerts')!,
        url,
      ),
    ).toBe(false);
  });
});
