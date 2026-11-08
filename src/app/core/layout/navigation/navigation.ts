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
  | 'report'
  | 'trending-up';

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
   * outside the Backoffice shell, like `/admin/settings`) keeps the parent active. A prefix is a
   * string; a pattern (a section of every course) is a RegExp.
   */
  readonly excludes?: readonly NavRouteMatcher[];
  /** Further routes that also keep the item active, for an item that stands for a group of screens. */
  readonly match?: readonly NavRouteMatcher[];
  /**
   * The section of every course the item stands for (`/courses/:cohortId/<courseSection>`): the item
   * lights up inside any course there and, with a course on screen, links straight to that course.
   */
  readonly courseSection?: string;
}

/** A route prefix, or a pattern over the whole path for routes that carry an id in the middle. */
export type NavRouteMatcher = string | RegExp;

const isUnder = (url: string, base: NavRouteMatcher): boolean =>
  typeof base === 'string' ? url === base || url.startsWith(`${base}/`) : base.test(url);

/** Whether `url` is the item's route or one of its subpages, and not a sibling's route. */
export function isNavItemActive(item: NavItem, url: string): boolean {
  const path = stripOrganizationRoutePrefix(url);
  const owned =
    isUnder(path, item.path) ||
    !!item.match?.some(base => isUnder(path, base)) ||
    (item.courseSection !== undefined && courseSection(item.courseSection).test(path));
  return owned && !item.excludes?.some(base => isUnder(path, base));
}

/**
 * Where the item leads with a course on screen: the section of that course, with no redirect in
 * between, for an item that stands for a course section; its own route otherwise.
 */
export function navItemLink(item: NavItem, courseId: string | null): string {
  return courseId && item.courseSection ? `/courses/${courseId}/${item.courseSection}` : item.path;
}

/**
 * The same section inside every course (`/courses/:cohortId/<section>` and below), for a menu item
 * that stands for that section wherever the person is.
 */
export function courseSection(section: string): RegExp {
  return new RegExp(`^/courses/[^/]+/${section}(?:/|$)`);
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

/**
 * The courses, next to items that stand for a section of every course: those sections, and the
 * shortcuts to them under `/courses`, light their own item and not this one.
 */
function coursesBeside(siblings: readonly NavItem[]): NavItem {
  const owned = siblings.flatMap(item => [
    item.path,
    ...(item.match ?? []),
    ...(item.courseSection ? [courseSection(item.courseSection)] : []),
  ]);
  return {
    ...courses,
    excludes: owned.filter(route => typeof route !== 'string' || route.startsWith('/courses/')),
  };
}

// ── Student: everything of the course they opened last (NAV-15), in the order of the menu ──
/** The wallet of the student (Recursos): `/accounting` sends to the inventory of their last course. */
const resources: NavItem = {
  path: '/accounting',
  labelKey: 'navbar.items.resources',
  icon: 'wallet',
  courseSection: 'inventory',
};
/**
 * The market of the last course, for the student and the professor alike (the professor's one
 * carries the store, goals, auctions, chests and the accounting movements of the course); the old
 * global picker lights it too.
 */
const market: NavItem = {
  path: '/courses/market',
  labelKey: 'navbar.items.marketplace',
  icon: 'bag',
  courseSection: 'market',
  match: ['/marketplace'],
};
/** Mi progreso of the last course; `/attempts` lands inside it too. */
const progress: NavItem = {
  path: '/courses/progress',
  labelKey: 'navbar.items.progress',
  icon: 'trending-up',
  courseSection: 'progress',
  match: ['/attempts'],
};
const community: NavItem = {
  path: '/courses/community',
  labelKey: 'navbar.items.community',
  icon: 'users',
  courseSection: 'community',
};

// ── Professor: the course they teach, in the order of the menu ──
/** The accounting movements of the last course: a section of its market, with its own entry. */
const movements: NavItem = {
  path: '/courses/movements',
  labelKey: 'navbar.items.movements',
  icon: 'coin',
  courseSection: 'market/movements',
};
/** The professor's market, without the movements, which have their own entry. */
const professorMarket: NavItem = { ...market, excludes: [courseSection('market/movements')] };
/** The ranking of a course, from the ranking picker or inside the course. */
const courseRanking: NavItem = { ...ranking, courseSection: 'ranking' };
/** Calificaciones: the grade book of the last course, with its submissions, corrections and appeals. */
const grades: NavItem = {
  path: '/courses/grades',
  labelKey: 'navbar.items.grades',
  icon: 'swords',
  courseSection: 'grades',
};
/** IA: the AI of the last course (providers, models, calibration, credits) and the governance console. */
const ai: NavItem = {
  path: '/courses/ai',
  labelKey: 'navbar.items.ai',
  icon: 'bot',
  courseSection: 'ai-consumption',
  match: ['/admin/ia-governance'],
};

const STUDENT_SECTIONS: readonly NavItem[] = [resources, market, progress, community];
const PROFESSOR_SECTIONS: readonly NavItem[] = [
  professorMarket,
  movements,
  courseRanking,
  grades,
  ai,
  community,
];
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
 * Ranking, market, inventory, progress, grades, AI and community live in each course: their items
 * lead to the course opened last (NAV-15) and light up inside any course.
 */
export const NAVIGATION_BY_ROLE: Record<Role, RoleNavigation> = {
  STUDENT: {
    primary: [dashboard, coursesBeside(STUDENT_SECTIONS), ...STUDENT_SECTIONS],
    secondary: [],
  },
  PROFESSOR: {
    primary: [dashboard, coursesBeside(PROFESSOR_SECTIONS), ...PROFESSOR_SECTIONS],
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
