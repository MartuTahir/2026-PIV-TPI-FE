import { inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { Role } from '../../models/auth.model';
import type { Capability } from '../../services/permissions.service';
import { GROUPS, HOME_SECTION, SECTIONS } from './backoffice-catalog';

/** Icons available in the shell sprite (`nav-icon-sprite`). */
export type NavIconName =
  | 'home'
  | 'book'
  | 'swords'
  | 'trophy'
  | 'coin'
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
  const path = url.split(/[?#]/)[0];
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
const challenges: NavItem = {
  path: '/challenges',
  labelKey: 'navbar.items.challenges',
  icon: 'swords',
};
const ranking: NavItem = { path: '/ranking', labelKey: 'navbar.items.ranking', icon: 'trophy' };
/** Community chat: lives in the top bar, not in the rail, for the roles that have it. */
export const CHAT_ITEM: NavItem = {
  path: '/chat',
  labelKey: 'navbar.items.community',
  icon: 'chat',
};

/** Roles that get the chat shortcut in the top bar. */
export const ROLES_WITH_CHAT: readonly Role[] = ['STUDENT', 'PROFESSOR'];
const marketplace: NavItem = {
  path: '/marketplace',
  labelKey: 'navbar.items.marketplace',
  icon: 'bag',
};

/**
 * Navigation of the Backoffice roles: the overview, then one rail item per group of sections the
 * role may open (it leads to the group's first section, the rest are tabs inside the screen).
 * Courses and challenges stay reachable below; the roadmap of a course is reached from the course.
 *
 * @param can whether the session holds a capability; groups left without sections are left out.
 */
export function backofficeNavigation(can: (capability: Capability) => boolean): RoleNavigation {
  const permitted = GROUPS.map(group => ({
    group,
    sections: group.sections.filter(section => !section.capability || can(section.capability)),
  })).filter(({ sections }) => sections.length > 0);
  const groupItems = permitted.map(({ group, sections }): NavItem => ({
    path: sections[0].route,
    labelKey: group.labelKey,
    icon: group.icon,
    match: sections.map(section => section.match ?? section.route),
  }));
  const overview: NavItem = {
    path: HOME_SECTION.route,
    labelKey: HOME_SECTION.labelKey,
    icon: 'home',
    excludes: SECTIONS.filter(section => section !== HOME_SECTION).map(
      section => section.match ?? section.route,
    ),
  };
  return { primary: [overview, ...groupItems], secondary: [courses, challenges] };
}

/** Everything the Backoffice offers, for a role that may open it all. */
const ADMIN_NAVIGATION: RoleNavigation = backofficeNavigation(() => true);

/**
 * Shell navigation per global role, following the redesign mock: the primary items are
 * the mock's sidebar, the secondary ones keep the rest of each role's features reachable.
 */
export const NAVIGATION_BY_ROLE: Record<Role, RoleNavigation> = {
  STUDENT: {
    primary: [
      dashboard,
      courses,
      // For a student the challenges section is their own attempt history:
      // `/challenges` itself is the authoring catalog (PROFESSOR only).
      { path: '/attempts', labelKey: 'navbar.items.challenges', icon: 'swords' },
      ranking,
      { path: '/accounting', labelKey: 'navbar.items.economy', icon: 'coin' },
    ],
    secondary: [],
  },
  PROFESSOR: {
    primary: [
      dashboard,
      courses,
      challenges,
      { path: '/ranking', labelKey: 'navbar.items.gamification', icon: 'trophy' },
      marketplace,
    ],
    secondary: [],
  },
  GESTOR: ADMIN_NAVIGATION,
  ADMIN: ADMIN_NAVIGATION,
};

/** Student-like rail for the public visual preview; the market is its home destination. */
export const PREVIEW_NAVIGATION: RoleNavigation = {
  primary: [
    { path: '/market-preview', labelKey: 'navbar.items.marketplace', icon: 'bag' },
    ...NAVIGATION_BY_ROLE.STUDENT.primary,
  ],
  secondary: [],
};

/** Precedence used when a session carries more than one role. */
const ROLE_PRECEDENCE: readonly Role[] = ['ADMIN', 'GESTOR', 'PROFESSOR', 'STUDENT'];

/** The role whose navigation the shell shows; students by default. */
export function primaryRole(roles: readonly Role[]): Role {
  return ROLE_PRECEDENCE.find(role => roles.includes(role)) ?? 'STUDENT';
}
