import { Capability } from '../../../core/services/permissions.service';
import { foldText } from '../../../core/utils/fold-text';

/** Groups of the help center; the Backoffice ones follow the groups of its menu. */
export type HelpCategory =
  | 'courses'
  | 'students'
  | 'challenges'
  | 'community'
  | 'users'
  | 'roles'
  | 'monitoring'
  | 'reports'
  | 'settings'
  | 'ai'
  | 'ai-usage';

/**
 * The screen a screen guide explains: where it lives, which the "open" link goes to, and how many
 * areas its "what you will find" list has.
 */
export interface HelpScreen {
  route: string;
  areas: number;
}

export interface HelpGuide {
  id: string;
  category: HelpCategory;
  capabilities: readonly Capability[];
  /** Example view under the instructions, for the guides that have one. */
  preview?: 'course' | 'invitation' | 'grades' | 'challenge' | 'user' | 'role' | 'report';
  /** Numbered steps of the guide; three when it does not say. */
  steps?: number;
  /** Set on the guides that explain one screen of the Backoffice, rather than a task. */
  screen?: HelpScreen;
}

/** Steps of a guide that does not declare how many it has. */
export const DEFAULT_GUIDE_STEPS = 3;

/** The Backoffice screens are open to its staff only: every one of their guides asks for it too. */
const BACKOFFICE: Capability = 'openBackoffice';

/**
 * Each guide follows the same policy as the screens it describes. The screen guides are offered
 * inside an organization only, as the Backoffice screens are: a platform session has none.
 */
export const HELP_GUIDES: readonly HelpGuide[] = [
  {
    id: 'explore-course',
    category: 'courses',
    capabilities: ['listOwnCohorts', 'readCourseContent', 'configureCohortParameters'],
    preview: 'course',
  },
  {
    id: 'invite-students',
    category: 'students',
    capabilities: ['listOwnCohorts', 'configureCohortParameters'],
    preview: 'invitation',
  },
  {
    id: 'review-grades',
    category: 'courses',
    capabilities: ['listOwnCohorts', 'correctAttempts'],
    preview: 'grades',
  },
  {
    id: 'create-challenge',
    category: 'challenges',
    capabilities: ['authorChallenges'],
    preview: 'challenge',
  },
  {
    id: 'community-search-feed',
    category: 'community',
    capabilities: ['readCourseContent'],
    steps: 5,
  },
  {
    id: 'community-ask-question',
    category: 'community',
    capabilities: ['readCourseContent'],
    steps: 5,
  },
  {
    id: 'community-interact-thread',
    category: 'community',
    capabilities: ['readCourseContent'],
    steps: 4,
  },
  {
    id: 'community-report-content',
    category: 'community',
    capabilities: ['readCourseContent'],
    steps: 4,
  },
  {
    id: 'invite-user',
    category: 'users',
    capabilities: [BACKOFFICE, 'readUsers', 'createUsers'],
    preview: 'user',
  },
  {
    id: 'change-role',
    category: 'roles',
    capabilities: [BACKOFFICE, 'readUsers', 'manageUserRoles'],
    preview: 'role',
  },
  // Backoffice screens, grouped like its menu. Each one asks for the same permission as the screen
  // it explains, so a guide is never offered for a screen the account cannot open.
  {
    id: 'backoffice-home',
    category: 'monitoring',
    // A GESTOR also opens /admin, but sees the manager overview, not the ADMIN one this guide
    // explains (alerts, data, the attention queue): so the guide asks for the ADMIN permission.
    capabilities: [BACKOFFICE, 'editGlobalConfig'],
    screen: { route: '/admin', areas: 5 },
  },
  {
    id: 'alerts',
    category: 'monitoring',
    capabilities: [BACKOFFICE, 'manageAlertThresholds'],
    steps: 4,
    screen: { route: '/admin/alerts', areas: 3 },
  },
  {
    id: 'data-monitor',
    category: 'monitoring',
    capabilities: [BACKOFFICE, 'followSourcesFreshness'],
    screen: { route: '/admin/ingestion', areas: 3 },
  },
  {
    id: 'academic-summary',
    category: 'monitoring',
    capabilities: [BACKOFFICE, 'viewAcademicSummary'],
    screen: { route: '/admin/reports/academic-summary', areas: 3 },
  },
  {
    id: 'teacher-panel',
    category: 'monitoring',
    capabilities: [BACKOFFICE, 'openTeacherPanel'],
    steps: 4,
    screen: { route: '/admin/reports/teacher', areas: 3 },
  },
  {
    id: 'survey-kpis',
    category: 'monitoring',
    capabilities: [BACKOFFICE, 'viewPlatformKpis'],
    screen: { route: '/admin/reports/kpis', areas: 3 },
  },
  {
    id: 'export-report',
    category: 'reports',
    capabilities: [BACKOFFICE, 'useReportBuilder'],
    preview: 'report',
    steps: 4,
    screen: { route: '/admin/reports/builder', areas: 4 },
  },
  {
    id: 'audit',
    category: 'reports',
    capabilities: [BACKOFFICE, 'readAdministrativeAudit'],
    steps: 4,
    screen: { route: '/admin/audit', areas: 3 },
  },
  {
    id: 'dashboards',
    category: 'reports',
    capabilities: [BACKOFFICE, 'editGlobalConfig'],
    screen: { route: '/admin/dashboards', areas: 4 },
  },
  {
    id: 'parameters',
    category: 'settings',
    capabilities: [BACKOFFICE, 'readParameters'],
    steps: 4,
    screen: { route: '/admin/parameters', areas: 3 },
  },
  {
    id: 'system-settings',
    category: 'settings',
    // The one Backoffice screen `backofficeEntryGuard` opens without `openBackoffice`: an account
    // with `openSystemSettings` alone enters it, so its guide does not ask for the entry either.
    capabilities: ['openSystemSettings'],
    screen: { route: '/admin/settings', areas: 5 },
  },
  {
    id: 'llm-providers',
    category: 'ai',
    capabilities: [BACKOFFICE, 'viewAiProviders'],
    screen: { route: '/admin/llm/providers', areas: 2 },
  },
  {
    id: 'llm-models',
    category: 'ai',
    capabilities: [BACKOFFICE, 'viewAiModels'],
    screen: { route: '/admin/llm/models', areas: 3 },
  },
  {
    id: 'ai-calibration',
    category: 'ai',
    capabilities: [BACKOFFICE, 'viewAiCalibration'],
    screen: { route: '/admin/llm/golden-set', areas: 4 },
  },
  {
    id: 'ai-usage-summary',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption', areas: 4 },
  },
  {
    id: 'ai-provider-balance',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption/providers', areas: 3 },
  },
  {
    id: 'ai-features',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption/domains', areas: 2 },
  },
  {
    id: 'ai-cost-trend',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption/timeseries', areas: 2 },
  },
  {
    id: 'ai-course-usage',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption/users', areas: 2 },
  },
  {
    id: 'ai-credits',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption/credits', areas: 3 },
  },
  {
    id: 'ai-systems',
    category: 'ai-usage',
    capabilities: [BACKOFFICE, 'viewAiConsumption'],
    screen: { route: '/admin/ai-consumption/systems', areas: 3 },
  },
];

/**
 * Teacher help guide IDs that explain teacher operations and must not be offered to an account
 * whose primary role is STUDENT (even though STUDENT holds `course.cohort.configure` for TA duties).
 */
export const TEACHER_HELP_GUIDE_IDS: ReadonlySet<string> = new Set<string>([
  'explore-course',
  'invite-students',
]);

export function availableHelpGuides(
  can: (capability: Capability) => boolean,
  role?: string | null,
): readonly HelpGuide[] {
  const isStudent = role?.toUpperCase() === 'STUDENT';
  return HELP_GUIDES.filter(guide => {
    if (isStudent && TEACHER_HELP_GUIDE_IDS.has(guide.id)) {
      return false;
    }
    return guide.capabilities.every(can);
  });
}

/** Indexes of the numbered steps of a guide, from 0. */
export function guideSteps(guide: HelpGuide): readonly number[] {
  return indexes(guide.steps ?? DEFAULT_GUIDE_STEPS);
}

/** Indexes of the "what you will find" areas of a screen guide; none for a task guide. */
export function guideAreas(guide: HelpGuide): readonly number[] {
  return indexes(guide.screen?.areas ?? 0);
}

function indexes(count: number): readonly number[] {
  return Array.from({ length: count }, (_, index) => index);
}

/** Accent-insensitive search, the way every local search of the app compares texts. */
export function normalizeHelpSearch(value: string): string {
  return foldText(value);
}
