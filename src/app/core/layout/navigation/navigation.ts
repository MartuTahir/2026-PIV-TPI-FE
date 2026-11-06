import { inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { Role } from '../../models/auth.model';
import { stripOrganizationRoutePrefix } from '../../organization/organization-route.util';
import type { Capability } from '../../services/permissions.service';
import { GROUPS, HOME_SECTION, SECTIONS } from './backoffice-catalog';

/** Icons available in the shell sprite (`nav-icon-sprite`). */
export type NavIconName =
  | 'home'
  | 'book'
  | 'swords'
  | 'trophy'
  | 'coin'
  | 'wallet'
  | 'chat'
  | 'bag'
  | 'map'
  | 'bot'
  | 'survey'
  | 'sliders'
  | 'key'
  | 'users'
  | 'eye'
  | 'report';

/** One destination of the shell navigation. */
export interface NavItem {
  /** Absolute route, also used as the `track` key. */
  readonly path: string;
  /** i18n key of the visible label and accessible name. */
  readonly labelKey: string;
  readonly icon: NavIconName;
  /**
   * Sub-routes owned by sibling items, so a parent such as `/admin` does not light up with them.
   * List a route here only when another menu item owns it: any other subpage (even one rendered
   * outside the Backoffice shell, like `/admin/settings`) keeps the parent active.
   */
  readonly excludes?: readonly string[];
  /** Further route prefixes that also keep the item active, for an item that stands for a group of screens. */
  readonly match?: readonly string[];
}

const isUnder = (url: string, base: string): boolean => url === base || url.startsWith(`${base}/`);

/** Whether `url` is the item's route or one of its subpages, and not a sibling's route. */
export function isNavItemActive(item: NavItem, url: string): boolean {
  const path = stripOrganizationRoutePrefix(url);
  const owned = isUnder(path, item.path) || !!item.match?.some(base => isUnder(path, base));
  return owned && !item.excludes?.some(base => isUnder(path, base));
}

/** Current router URL as a signal; call in an injection context. */
export function injectCurrentUrl(): Signal<string> {
  const router = inject(Router);
  return toSignal(
    router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => router.url),
    ),
    { initialValue: router.url },
  );
}

/** Navigation of one role: main destinations and the rest of its sections. */
export interface RoleNavigation {
  readonly primary: readonly NavItem[];
  readonly secondary: readonly NavItem[];
}

const dashboard: NavItem = { path: '/dashboard', labelKey: 'navbar.items.dashboard', icon: 'home' };
const courses: NavItem = { path: '/courses', labelKey: 'navbar.items.courses', icon: 'book' };
const ranking: NavItem = { path: '/ranking', labelKey: 'navbar.items.ranking', icon: 'trophy' };
/** Chat: lives in the top bar, not in the rail, for the roles that have it. */
export const CHAT_ITEM: NavItem = {
  path: '/chat',
  labelKey: 'navbar.items.chat',
  icon: 'chat',
};

/**
 * Roles that get the chat shortcut in the top bar. Admins and gestores have no chat: the backend
 * refuses them every chat route, so the icon, the panel and its polling stay off for them.
 */
export const ROLES_WITH_CHAT: readonly Role[] = ['STUDENT', 'PROFESSOR'];

/**
 * Navigation of the Backoffice roles: the overview, then one rail item per group of sections the
 * role may open (it leads to the group's first section, the rest are tabs inside the screen).
 * Courses stay reachable below; challenges are opened from the roadmap of a course, not from the rail.
 *
 * @param can whether the session holds a capability; groups left without sections are left out.
 */
export function backofficeNavigation(can: (capability: Capability) => boolean): RoleNavigation {
  const overview: NavItem = {
    path: HOME_SECTION.route,
    labelKey: HOME_SECTION.labelKey,
    icon: 'home',
    excludes: SECTIONS.filter(section => section !== HOME_SECTION).map(
      section => section.match ?? section.route,
    ),
  };
  return { primary: [overview, ...backofficeGroupItems(can)], secondary: [courses] };
}

/** One rail item per Backoffice group that has at least one permitted screen. */
function backofficeGroupItems(can: (capability: Capability) => boolean): NavItem[] {
  return GROUPS.map(group => ({
    group,
    sections: group.sections.filter(section => !section.capability || can(section.capability)),
  }))
    .filter(({ sections }) => sections.length > 0)
    .map(({ group, sections }): NavItem => ({
      path: sections[0].route,
      labelKey: group.labelKey,
      icon: group.icon,
      match: sections.map(section => section.match ?? section.route),
    }));
}

/** Platform destinations filtered by the capabilities granted to the platform account. */
export function platformNavigation(can: (capability: Capability) => boolean): RoleNavigation {
  const items: readonly { item: NavItem; capability: Capability }[] = [
    {
      item: {
        path: '/platform',
        labelKey: 'organization.platform.navigation.organizations',
        icon: 'home',
        excludes: [
          '/platform/accounts',
          '/platform/permissions',
          '/platform/base-packs',
          '/platform/legal/terms',
          '/platform/access-denied',
        ],
      },
      capability: 'readPlatformOrganizations',
    },
    {
      item: {
        path: '/platform/accounts',
        labelKey: 'organization.platform.navigation.accounts',
        icon: 'users',
      },
      capability: 'readPlatformAccounts',
    },
    {
      item: {
        path: '/platform/permissions',
        labelKey: 'organization.platform.navigation.permissions',
        icon: 'sliders',
        // The organization base packs are reached from Roles y permisos, not from the menu.
        match: ['/platform/base-packs'],
      },
      capability: 'readPlatformAccess',
    },
    {
      item: {
        path: '/platform/legal/terms',
        labelKey: 'organization.platform.navigation.legalTerms',
        icon: 'report',
      },
      capability: 'manageTerms',
    },
    {
      item: {
        path: '/platform/help-manuals',
        labelKey: 'organization.platform.navigation.helpManuals',
        icon: 'book',
      },
      capability: 'manageHelpManuals',
    },
  ];

  return {
    primary: items.filter(({ capability }) => can(capability)).map(({ item }) => item),
    secondary: [],
  };
}

/** Everything the Backoffice offers, for a role that may open it all. */
const ADMIN_NAVIGATION: RoleNavigation = backofficeNavigation(() => true);

/** The manager also reaches the ranking, to follow every course it manages, beside the courses. */
function withManagerRanking(navigation: RoleNavigation): RoleNavigation {
  return { ...navigation, secondary: [...navigation.secondary, ranking] };
}

/**
 * Shell navigation per global role, following the redesign mock: the primary items are
 * the mock's sidebar, the secondary ones keep the rest of each role's features reachable.
 */
export const NAVIGATION_BY_ROLE: Record<Role, RoleNavigation> = {
  // Ranking, market and inventory live in each course: these roles only need the home and the
  // courses, so the shell drops the rail for them.
  STUDENT: {
    primary: [dashboard, courses],
    secondary: [],
  },
  PROFESSOR: {
    primary: [dashboard, courses],
    secondary: [],
  },
  GESTOR: withManagerRanking(ADMIN_NAVIGATION),
  ADMIN: ADMIN_NAVIGATION,
};

/** The teacher panel, for a role that reads it outside the Backoffice (a PROFESSOR). */
const TEACHER_PANEL_ITEM: NavItem = {
  path: '/admin/reports/teacher',
  labelKey: 'admin.backoffice.sections.teacherPanel',
  icon: 'report',
};

/** Keeps existing role navigation and adds any Backoffice groups granted to another role. */
export function navigationForRole(
  role: Role,
  can: (capability: Capability) => boolean,
): RoleNavigation {
  // The organization Git grant opens the settings screen without the staff write code; its group
  // shows only the sections the person may open, never the settings of someone else.
  const hasBackoffice = can('openBackoffice');
  const hasOrganizationGit = can('manageOrganizationGit');
  if (role === 'ADMIN' || role === 'GESTOR') {
    if (hasBackoffice) {
      const navigation = backofficeNavigation(can);
      return role === 'GESTOR' ? withManagerRanking(navigation) : navigation;
    }
    const granted = hasOrganizationGit ? backofficeGroupItems(can) : [];
    const navigation =
      granted.length > 0
        ? { primary: [dashboard, ...granted], secondary: [courses] }
        : { primary: [dashboard, courses], secondary: [] };
    return role === 'GESTOR' ? withManagerRanking(navigation) : navigation;
  }
  const granted = hasBackoffice || hasOrganizationGit ? backofficeGroupItems(can) : [];
  // A PROFESSOR opens the teacher panel on its own route, without the Backoffice: it gets its own
  // item, unless a granted Backoffice group already leads there.
  const panelInGroups = granted.some(item => isNavItemActive(item, TEACHER_PANEL_ITEM.path));
  const panel = can('openTeacherPanel') && !panelInGroups ? [TEACHER_PANEL_ITEM] : [];
  const extra = [...panel, ...granted];
  const base = NAVIGATION_BY_ROLE[role];
  return extra.length > 0 ? { ...base, secondary: [...base.secondary, ...extra] } : base;
}

/** Precedence used when a session carries more than one role. */
const ROLE_PRECEDENCE: readonly Role[] = ['ADMIN', 'GESTOR', 'PROFESSOR', 'STUDENT'];

/** The role whose navigation the shell shows; students by default. */
export function primaryRole(roles: readonly Role[]): Role {
  return ROLE_PRECEDENCE.find(role => roles.includes(role)) ?? 'STUDENT';
}

/**
 * The navigation the shell shows for a session, for its most privileged role. It is the same menu
 * the rail builds with {@link navigationForRole}, so the breadcrumb never names a section the rail
 * hides (an ADMIN or GESTOR without `openBackoffice` gets only the home and the courses).
 */
export function navigationFor(
  roles: readonly Role[],
  can: (capability: Capability) => boolean,
): RoleNavigation {
  return navigationForRole(primaryRole(roles), can);
}
