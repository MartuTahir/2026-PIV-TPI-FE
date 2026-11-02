import type { Page, Route } from '@playwright/test';

/**
 * Browser-side stand-in for the identity service (`/api/users/**`), so the E2E specs need no
 * backend: login, 2FA, `/me`, `/me/capabilities`, refresh and logout are answered here. Users
 * requests skip the front's case conversion, so the bodies are camelCase like the real service.
 */

export type E2eRole = 'ADMIN' | 'PROFESSOR';

export interface E2eSessionOptions {
  role: E2eRole;
  /** An organization session (`/o/<slug>/...`) also gets its capability snapshot. */
  organizationSlug?: string;
  /** Permission codes added to the role's pack, for specs that open a gated screen. */
  extraPermissions?: readonly string[];
}

const ORGANIZATION_ID = '6f1c2a40-7d3b-4c8e-9a51-0b2e7f4d1a10';
const CHALLENGE_ID = '00000000-0000-4000-8000-0000000000c1';
const SESSION_TTL_SECONDS = 60 * 60;

const USERS: Record<E2eRole, { id: string; email: string; firstNames: string }> = {
  ADMIN: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'admin@utn.edu.ar',
    firstNames: 'Admin',
  },
  PROFESSOR: {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'profesor@utn.edu.ar',
    firstNames: 'Profesor',
  },
};

/**
 * Permission codes of the PROFESSOR pack, as `PERMISSION_CODES` in permissions.service.ts reads
 * them. Only organization sessions get a snapshot.
 */
const PROFESSOR_PERMISSIONS: readonly string[] = [
  'users.whitelist-requests.write',
  'llm.provider-credential.write',
  'practical-challenge.challenge.write',
  'practical-challenge.challenge.read',
  'practical-challenge.rubric.write',
  'practical-challenge.bugfix-baseline.read',
  'practical-challenge.bugfix-baseline.write',
  'practical-challenge.refactoring-baseline.read',
  'practical-challenge.refactoring-baseline.write',
  'practical-challenge.assessment-evidence.read',
  'engine-challenge.challenge.read',
  'engine-challenge.attempt.grade',
  'engine-challenge.course-attempt.read',
  'roadmap.challenge.read',
  'roadmap.graph.write',
  'roadmap.badges.read',
  'market.catalog-management.read',
  'market.offer.write',
  'market.goal.write',
  'market.goal-contributors.read',
  'notifications.ia-governance.read',
  'community.audit.read',
  'backoffice.reports.read',
  'backoffice.csat.read',
  'llm.budget.read',
  'engine-challenge.grade-roster.read',
  'practical-challenge.course-attempt-summary.read',
  'sandbox.grading-profile.read',
  'course.content.read',
  'course.attendances.read',
  'course.cohort.configure',
  'course.cohort.read',
  'accounting.cohort-economy.read',
];

function problem(status: number, slug: string, detail: string): Record<string, unknown> {
  return {
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail,
    instance: '',
    request_id: 'e2e',
  };
}

/** Answers every `/api/users/**` call of the page as a signed-in user of `options.role`. */
export async function installSession(page: Page, options: E2eSessionOptions): Promise<void> {
  const user = USERS[options.role];
  const organization = options.organizationSlug
    ? { organizationId: ORGANIZATION_ID, organizationSlug: options.organizationSlug }
    : {};
  const me = {
    id: user.id,
    email: user.email,
    firstNames: user.firstNames,
    lastNames: 'Demo',
    role: options.role,
    accountStatus: 'ACTIVE',
    mustChangePassword: false,
    firstLogin: false,
    guidedTourCompleted: true,
    emailVerified: true,
    createdAt: '2026-01-05T10:00:00Z',
    ...organization,
  };
  const permissions = [
    ...(options.role === 'PROFESSOR' ? PROFESSOR_PERMISSIONS : []),
    ...(options.extraPermissions ?? []),
  ];

  const answer = async (route: Route): Promise<void> => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const key = `${request.method()} ${pathname}`;
    // Public branding of the organization a `/o/<slug>/...` URL names.
    const organizationRoute = /^\/api\/users\/public\/organizations\/([^/]+)$/.exec(pathname);
    if (request.method() === 'GET' && organizationRoute) {
      return route.fulfill({
        json: {
          slug: decodeURIComponent(organizationRoute[1]),
          name: 'Organización E2E',
          displayName: null,
          logoUrl: null,
          primaryColor: null,
          accessMethods: ['PASSWORD'],
          selfRegistration: false,
        },
      });
    }
    switch (key) {
      case 'POST /api/users/public/auth/login':
        return route.fulfill({
          json: { challengeId: CHALLENGE_ID, challenge_id: CHALLENGE_ID, message: 'E2E' },
        });
      case 'POST /api/users/public/auth/2fa/verify':
      case 'POST /api/users/public/auth/refresh':
        return route.fulfill({ json: { expires_in: SESSION_TTL_SECONDS } });
      case 'POST /api/users/auth/logout':
        return route.fulfill({ status: 204, body: '' });
      case 'GET /api/users/me':
        return route.fulfill({ json: me });
      case 'GET /api/users/me/git-links':
        return route.fulfill({ json: [] });
      case 'GET /api/users/me/capabilities':
        return options.organizationSlug
          ? route.fulfill({
              json: {
                userId: user.id,
                organizationId: ORGANIZATION_ID,
                version: 1,
                permissions,
              },
            })
          : route.fulfill({
              status: 404,
              json: problem(404, 'route-not-found', 'Capacidades no disponibles.'),
            });
      default:
        return route.fulfill({
          status: 404,
          json: problem(404, 'E2E_NOT_MOCKED', `No fake answer for ${key}`),
        });
    }
  };
  await page.route('**/api/users/**', answer);
  await page.route('**/api/users', answer);
}
