import { Role } from '../../models/auth.model';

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
  | 'users';

/** One destination of the shell navigation. */
export interface NavItem {
  /** Absolute route, also used as the `track` key. */
  readonly path: string;
  /** i18n key of the visible label and accessible name. */
  readonly labelKey: string;
  readonly icon: NavIconName;
  /** Match the route exactly (for parents such as `/admin` with child sections). */
  readonly exact?: boolean;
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
const chat: NavItem = { path: '/chat', labelKey: 'navbar.items.community', icon: 'chat' };
const marketplace: NavItem = {
  path: '/marketplace',
  labelKey: 'navbar.items.marketplace',
  icon: 'bag',
};
const roadmap: NavItem = { path: '/roadmap', labelKey: 'navbar.items.roadmap', icon: 'map' };
const aiTutor: NavItem = { path: '/ai-tutor', labelKey: 'navbar.items.aiTutor', icon: 'bot' };
const surveys: NavItem = { path: '/surveys', labelKey: 'navbar.items.surveys', icon: 'survey' };

const ADMIN_NAVIGATION: RoleNavigation = {
  primary: [
    { path: '/admin', labelKey: 'navbar.items.backoffice', icon: 'sliders', exact: true },
    { path: '/admin/whitelist', labelKey: 'navbar.items.access', icon: 'key' },
    courses,
    challenges,
  ],
  secondary: [{ path: '/admin/users', labelKey: 'navbar.items.users', icon: 'users' }],
};

/**
 * Shell navigation per global role, following the redesign mock: the primary items are
 * the mock's sidebar, the secondary ones keep the rest of each role's features reachable.
 */
export const NAVIGATION_BY_ROLE: Record<Role, RoleNavigation> = {
  STUDENT: {
    primary: [
      dashboard,
      courses,
      challenges,
      ranking,
      { path: '/accounting', labelKey: 'navbar.items.economy', icon: 'coin' },
      chat,
    ],
    secondary: [marketplace, roadmap, aiTutor, surveys],
  },
  PROFESSOR: {
    primary: [
      courses,
      challenges,
      { path: '/ranking', labelKey: 'navbar.items.gamification', icon: 'trophy' },
      marketplace,
      chat,
    ],
    secondary: [dashboard, roadmap, surveys],
  },
  GESTOR: ADMIN_NAVIGATION,
  ADMIN: ADMIN_NAVIGATION,
};

/** Precedence used when a session carries more than one role. */
const ROLE_PRECEDENCE: readonly Role[] = ['ADMIN', 'GESTOR', 'PROFESSOR', 'STUDENT'];

/** The role whose navigation the shell shows; students by default. */
export function primaryRole(roles: readonly Role[]): Role {
  return ROLE_PRECEDENCE.find(role => roles.includes(role)) ?? 'STUDENT';
}
