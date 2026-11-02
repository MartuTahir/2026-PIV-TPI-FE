// Community local profile: browse the community under the course tab with local mocks only.
// No users-service, community-service, docker or gateway needed.
//
//   Terminal 1: npm run mock:auth        (login/me on :8001, course + community mocks on :8001/:8102)
//   Terminal 2: npm run dev:community
//   Open http://localhost:4200/o/tup/courses/c-active/community
//
// The shared mock-server knows nothing about organizations, so this profile answers inline the
// few calls it lacks: the public organization lookup, the organization fields of `/me`, the
// capability snapshot and the cohort role seen by the community. Everything else goes to :8001.
//
// The view follows the account you log in with: profesor@/admin@/gestor@ see the community as
// staff (moderation included), alumno@frc.utn.edu.ar sees it as a plain student.
const MOCK = 'http://localhost:8001';
const SLUG = 'tup';
const ORGANIZATION_ID = '00000000-0000-4000-8000-0000000000aa';

const sendJson = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
};

/** Calls the mock-server with the caller's session cookie. */
const fromMock = (req, path) =>
  fetch(`${MOCK}${path}`, { headers: { cookie: req.headers.cookie ?? '' } });

/** Answers `res` with the mock's response for `path`, passed through `transform`. */
const augment = async (req, res, path, transform) => {
  const upstream = await fromMock(req, path);
  const body = upstream.ok ? transform(await upstream.json()) : await upstream.json().catch(() => ({}));
  sendJson(res, upstream.status, body);
};

// The mock-server answers in camelCase (its response converter), so every override uses camelCase.
const MODERATION_PERMISSIONS = [
  'canCreateForums',
  'canManageForums',
  'canEditTagsAndTitles',
  'canCloseQuestions',
  'canMarkDuplicates',
  'canHideContent',
  'canManageReports',
  'canFeaturePosts',
  'canViewAudit',
];
const STAFF_PERMISSIONS = ['canValidateOfficially', 'canLockPosts', 'canAssignModerators'];

/** Whether the session belongs to a student. Anything else is treated as staff. */
const isStudent = async req => {
  const upstream = await fromMock(req, '/api/users/me');
  return upstream.ok && (await upstream.json()).role === 'STUDENT';
};

const flags = (names, value) => Object.fromEntries(names.map(name => [name, value]));

const inlineHandlers = [
  // Public organization lookup used by the /o/:slug context guard.
  {
    match: /^\/api\/users\/public\/organizations\/([^/?]+)/,
    handle: (req, res, [, slug]) =>
      decodeURIComponent(slug) === SLUG
        ? sendJson(res, 200, {
            slug: SLUG,
            name: 'UTN TUP (mock)',
            displayName: 'UTN TUP',
            logoUrl: null,
            primaryColor: null,
            accessMethods: ['PASSWORD'],
            selfRegistration: false,
          })
        : sendJson(res, 404, { title: 'organization-not-found', status: 404 }),
  },
  // Calls the mock-server lacks: static answers so the side columns and the bell do not error.
  {
    match: /^\/api\/community\/cohorts\/[^/?]+\/tags(\?.*)?$/,
    handle: (req, res) =>
      sendJson(
        res,
        200,
        ['Angular', 'Signals', 'Testing', 'RxJS'].map((name, index) => ({
          id: `tag-${index}`,
          name,
          normalizedName: name.toLowerCase(),
          usageCount: 10 - index,
        })),
      ),
  },
  {
    match: /^\/api\/community\/cohorts\/[^/?]+\/summary(\?.*)?$/,
    handle: (req, res) =>
      sendJson(res, 200, {
        posts: 12,
        questionsUnanswered: 3,
        activeParticipants7d: 8,
        medianFirstResponseSeconds: 5400,
      }),
  },
  {
    match: /^\/api\/community\/cohorts\/[^/?]+\/reports(\?.*)?$/,
    handle: (req, res) =>
      sendJson(res, 200, { items: [], page: 0, size: 1, total: 0, totalElements: 0, totalPages: 0 }),
  },
  {
    match: /^\/api\/notifications\/unread-count(\?.*)?$/,
    handle: (req, res) => sendJson(res, 200, { count: 0 }),
  },
  // Bell and chat: nothing to show. The live stream is closed so it does not keep retrying.
  {
    match: /^\/api\/notifications\/stream(\?.*)?$/,
    handle: (req, res) => res.writeHead(204).end(),
  },
  {
    match: /^\/api\/notifications\/chat\/(unread|channels|conversations|requests\/sent)(\?.*)?$/,
    handle: (req, res) => sendJson(res, 200, []),
  },
  // The mock `/me` has no organization: add it so the session is an organization one.
  {
    match: /^\/api\/users\/me(\?.*)?$/,
    handle: (req, res) =>
      augment(req, res, '/api/users/me', me => ({
        ...me,
        organizationId: ORGANIZATION_ID,
        organizationSlug: SLUG,
      })),
  },
  // Empty permission snapshot: organization capabilities then use the role table.
  {
    match: /^\/api\/users\/me\/capabilities(\?.*)?$/,
    handle: (req, res) =>
      augment(req, res, '/api/users/me', me =>
        // ponytail: empty permissions; capabilities gated only by a permission code stay off.
        ({ userId: me.id, organizationId: ORGANIZATION_ID, version: 1, permissions: [] }),
      ),
  },
  // The mock cohort has no professor role and its membership is always a student.
  {
    match: /^\/api\/course\/course-cohorts\/([^/?]+)(\?.*)?$/,
    handle: async (req, res, [, cohortId]) => {
      const staff = !(await isStudent(req));
      return augment(req, res, `/api/course/course-cohorts/${cohortId}`, cohort =>
        staff ? { ...cohort, professorRole: 'PROFESSOR' } : cohort,
      );
    },
  },
  {
    match: /^\/api\/course\/course-cohorts\/([^/?]+)\/membership(\?.*)?$/,
    handle: async (req, res, [, cohortId]) => {
      const staff = !(await isStudent(req));
      return augment(req, res, `/api/course/course-cohorts/${cohortId}/membership`, membership =>
        staff ? { ...membership, role: 'PROFESSOR', roles: ['PROFESSOR'] } : membership,
      );
    },
  },
  // The community mock hardcodes a student-moderator: give it the role of the account.
  {
    match: /^\/api\/community\/cohorts\/([^/?]+)\/me(\?.*)?$/,
    handle: async (req, res, [, cohortId]) => {
      const student = await isStudent(req);
      return augment(req, res, `/api/community/cohorts/${cohortId}/me`, me => {
        const writable = !me.isReadOnly;
        return {
          ...me,
          cohortRole: student ? 'STUDENT' : 'PROFESSOR',
          isCohortModerator: !student,
          permissions: {
            ...me.permissions,
            ...flags(MODERATION_PERMISSIONS, writable && !student),
            ...flags(STAFF_PERMISSIONS, writable && !student),
          },
        };
      });
    },
  },
];

module.exports = {
  '/api': {
    target: MOCK,
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
    bypass: async (req, res) => {
      if (req.method !== 'GET' || !res) return undefined;
      for (const { match, handle } of inlineHandlers) {
        const found = match.exec(req.url);
        if (!found) continue;
        try {
          await handle(req, res, found);
        } catch (error) {
          sendJson(res, 502, { title: 'mock-server-unreachable', detail: String(error) });
        }
        return req.url;
      }
      return undefined;
    },
  },
};
