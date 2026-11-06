import { Capability } from '../../../core/services/permissions.service';

export interface HelpGuide {
  id: string;
  category: 'courses' | 'students' | 'challenges' | 'users' | 'roles' | 'reports';
  capabilities: readonly Capability[];
  preview: 'course' | 'invitation' | 'grades' | 'challenge' | 'user' | 'role' | 'report';
}

/** Each guide follows the same policy as the screens it describes. */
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
    id: 'invite-user',
    category: 'users',
    capabilities: ['openBackoffice', 'readUsers', 'createUsers'],
    preview: 'user',
  },
  {
    id: 'change-role',
    category: 'roles',
    capabilities: ['openBackoffice', 'readUsers', 'manageUserRoles'],
    preview: 'role',
  },
  {
    id: 'export-report',
    category: 'reports',
    capabilities: ['openBackoffice', 'useReportBuilder'],
    preview: 'report',
  },
];

export function availableHelpGuides(
  can: (capability: Capability) => boolean,
): readonly HelpGuide[] {
  return HELP_GUIDES.filter(guide => guide.capabilities.every(can));
}

/** Accent-insensitive search works for all supported dictionaries. */
export function normalizeHelpSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim();
}
