/**
 * Privacy (ARCO) mock of users-service. Local development ONLY.
 *
 * Mirrors the contract of `docs/privacy/openapi-privacy.json` (tpi-users, `feature/privacy-requests`)
 * and, for what PR 3 adds (execution, export, objections, AI consent, holds, batches, inactivity,
 * restores, sealed identity), a provisional shape: see the TODO(PR 3) notes in the front models.
 *
 * Strong confirmation: any password the account accepts plus the fixed code `000000`. The state is in
 * memory and resets on restart. Simulated micros: course and users execute; community answers ERROR,
 * llm answers PARTIAL (an unclassified datum) and accounting answers BLOCKED_BY_HOLD.
 *
 * `/api/users/__mock/privacy/reset` restores the seed.
 */
import { randomUUID } from 'node:crypto';

export const CONFIRMATION_CODE = '000000';
const DAY = 24 * 60 * 60 * 1000;
const ELEVATION_MS = 10 * 60 * 1000;
const CLOSED = ['INFORMED', 'REJECTED', 'FAILED', 'CANCELLED'];
const MICROS = ['users', 'course', 'community', 'llm', 'accounting'];
const TERMS = [
  {
    data_key: 'users.profile',
    term_days: 0,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ERASE',
    category: 'A',
  },
  {
    data_key: 'users.login_history',
    term_days: 30,
    trigger_event: 'RECORD_DATE',
    action: 'ERASE',
    category: 'B',
  },
  {
    data_key: 'community.posts',
    term_days: 180,
    trigger_event: 'COURSE_END',
    action: 'DISSOCIATE',
    category: 'B',
  },
  {
    data_key: 'course.final_status',
    term_days: 1825,
    trigger_event: 'GRADUATION',
    action: 'BLOCK',
    category: 'C',
  },
  {
    data_key: 'users.identity',
    term_days: 1825,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'BLOCK',
    category: 'C',
  },
  {
    data_key: 'metrics.aggregates',
    term_days: null,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ANONYMIZE',
    category: 'D',
  },
];

const iso = ms => new Date(ms).toISOString();

function seed() {
  const now = Date.now();
  const base = (n, type, status, extra = {}) => ({
    id: `req-${n}`,
    number: `DR-2026-${String(100 + n).padStart(6, '0')}`,
    type,
    status,
    requester_type: 'SELF',
    channel: 'PROFILE',
    response_channel: 'SCREEN',
    resolution_tier: 'ORGANIZATION',
    locale: 'es',
    owner_id: `person-${n}`,
    declared_received_at: iso(now - 2 * DAY),
    created_at: iso(now - 2 * DAY),
    due_at: iso(now + 5 * DAY),
    warning_at: iso(now + 3 * DAY),
    overdue: false,
    decision: null,
    decision_norm: null,
    scope_data_keys: null,
    reason: null,
    timeline: [
      {
        event: 'DATA_RIGHTS_REQUEST_RECEIVED',
        from_status: null,
        to_status: 'RECEIVED',
        actor_role: 'REQUESTER',
        at: iso(now - 2 * DAY),
      },
    ],
    execution: null,
    ...extra,
  });
  return {
    requests: [
      base(1, 'ERASURE', 'RECEIVED', {
        due_at: iso(now - 1 * DAY),
        overdue: true,
        created_at: iso(now - 9 * DAY),
      }),
      base(2, 'ACCESS', 'IN_REVIEW', {
        warning_at: iso(now - 1 * DAY),
        due_at: iso(now + 3 * DAY),
      }),
      base(3, 'RECTIFICATION', 'IDENTITY_VERIFIED'),
      base(4, 'OBJECTION', 'APPROVED', { decision: 'APPROVE' }),
      base(5, 'ERASURE', 'IN_REVIEW', {
        reason: 'Quiero dejar la plataforma.',
        scope_data_keys: 'users.profile,community.posts',
      }),
      base(6, 'UPDATE', 'INFORMED', { decision: 'APPROVE' }),
      base(7, 'ERASURE', 'REJECTED', { decision: 'REJECT', decision_norm: 'Ley 25.326 art. 17' }),
      base(8, 'RESTRICTION', 'RECEIVED', {
        resolution_tier: 'PLATFORM_PEER',
        owner_id: 'self-super',
      }),
    ],
    audit: [
      {
        seq: 1,
        action: 'REQUEST_CREATED',
        actor_id: 'person-1',
        subject_user_id: 'person-1',
        scope: 'ERASURE',
        outcome: 'OK',
        created_at: iso(now - 9 * DAY),
      },
    ],
    profile: {
      role: 'CONTROLLER',
      legal_name: 'UTN - Facultad Regional Córdoba',
      address: 'Maestro M. López esq. Cruz Roja Argentina, Córdoba',
      data_contact: 'datos@frc.utn.edu.ar',
      aaip_registration: null,
    },
    template: {
      template_id: 'tpl-1',
      version: 3,
      status: 'PUBLISHED',
      needs_second_approval: false,
      terms: TERMS,
    },
    draft: null,
    floors: [
      { category: 'B', min_days: 30, recommended_days: 180 },
      { category: 'C', min_days: 730, recommended_days: 1825 },
      { category: 'D', min_days: 1, recommended_days: null },
    ],
    calendar: [{ day: '2026-11-23', description: 'Día de la Soberanía Nacional (trasladado)' }],
    objections: [
      { function: 'STUDY_RHYTHM', active: false },
      { function: 'RANKING', active: false },
      { function: 'NON_ESSENTIAL_NOTICES', active: false },
    ],
    ai_consent: { granted: false, updated_at: null },
    holds: [
      {
        id: 'hold-1',
        user_ref: 'person-9',
        reason_code: 'GRADE_REVIEW',
        state: 'ACTIVE',
        acknowledged: 5,
        expected: 5,
      },
    ],
    hold_requests: [
      { id: 'hr-1', service: 'course', reason_code: 'DISCIPLINARY', status: 'PENDING' },
    ],
    batches: [],
    inactivity: {
      id: 'in-1',
      preview_count: 12,
      warnings_sent: 0,
      warnings_bounced: 0,
      status: 'PREVIEW',
    },
    services: [
      { service: 'users', integrated: true, enabled: true },
      { service: 'course', integrated: true, enabled: true },
      { service: 'community', integrated: true, enabled: true },
      { service: 'llm', integrated: true, enabled: true },
      { service: 'accounting', integrated: true, enabled: true },
      { service: 'market', integrated: false, enabled: false },
    ],
    restores: [],
  };
}

export function registerPrivacyMock(app, { requireSession, getDb }) {
  let state = seed();
  const elevations = new Map();
  const nextSeq = () => state.audit.length + 1;

  const problem = (res, status, code, detail) =>
    res.status(status).json({
      type: `https://tpi.utn.frc/errors/${code.toLowerCase().replaceAll('_', '-')}`,
      title: code,
      status,
      detail,
      instance: '',
      code,
      params: {},
      errors: [],
      request_id: randomUUID(),
    });

  /** Password the account accepts and the fixed second-factor code; else the problem is sent. */
  const confirmed = (req, res, user, { scope } = {}) => {
    const c = req.body?.confirmation;
    const db = getDb?.();
    const account = db?.users?.find(u => u.id === user.id);
    if (
      !c?.password ||
      (account?.password && c.password !== account.password) ||
      c.two_factor_code !== CONFIRMATION_CODE
    ) {
      problem(res, 403, 'USERS_PRIVACY_CONFIRMATION_REQUIRED', 'Confirmation failed.');
      return false;
    }
    if (scope !== undefined && c.typed_scope !== scope) {
      problem(res, 403, 'USERS_PRIVACY_SCOPE_MISMATCH', 'Typed scope does not match.');
      return false;
    }
    return true;
  };

  const log = (action, user, request, outcome = 'OK') =>
    state.audit.unshift({
      seq: nextSeq(),
      action,
      actor_id: user.id,
      subject_user_id: request?.owner_id ?? null,
      scope: request?.type ?? null,
      outcome,
      created_at: iso(Date.now()),
    });

  const step = (request, user, event, to) => {
    request.timeline.push({
      event,
      from_status: request.status,
      to_status: to,
      actor_role: 'RESOLVER',
      at: iso(Date.now()),
    });
    request.status = to;
    log(event, user, request);
  };

  const publicRequest = (r, user, platform = false) => {
    const { owner_id, execution, reason, ...rest } = r;
    return {
      ...rest,
      is_own: platform ? owner_id === user.id || owner_id === 'self-super' : false,
    };
  };

  const page = (items, req) => {
    const size = Math.max(1, Number(req.query.size ?? 8));
    const index = Math.max(0, Number(req.query.page ?? 0));
    return {
      content: items.slice(index * size, index * size + size),
      page: index,
      size,
      total_elements: items.length,
      total_pages: Math.max(1, Math.ceil(items.length / size)),
    };
  };

  const dueFor = type => Date.now() + (type === 'ACCESS' ? 10 : 7) * DAY;
  const create = (user, body, extra = {}) => {
    const n = state.requests.length + 1;
    const request = {
      id: `req-${n}`,
      number: `DR-2026-${String(100 + n).padStart(6, '0')}`,
      type: body.type,
      status: 'RECEIVED',
      requester_type: body.requester_type ?? 'SELF',
      channel: extra.channel ?? 'PROFILE',
      response_channel: body.response_channel ?? 'SCREEN',
      resolution_tier: 'ORGANIZATION',
      locale: 'es',
      owner_id: extra.owner_id ?? user.id,
      declared_received_at: body.declared_received_at ?? iso(Date.now()),
      created_at: iso(Date.now()),
      due_at: iso(dueFor(body.type)),
      warning_at: iso(Date.now() + 3 * DAY),
      overdue: false,
      decision: null,
      decision_norm: null,
      scope_data_keys: (body.scope_data_keys ?? []).join(',') || null,
      reason: body.reason ?? null,
      timeline: [
        {
          event: 'DATA_RIGHTS_REQUEST_RECEIVED',
          from_status: null,
          to_status: 'RECEIVED',
          actor_role: 'REQUESTER',
          at: iso(Date.now()),
        },
      ],
      execution: null,
    };
    state.requests.push(request);
    log('REQUEST_CREATED', user, request);
    return request;
  };
  const find = (req, res) => {
    const request = state.requests.find(r => r.id === req.params.id);
    if (!request) problem(res, 404, 'USERS_DATA_REQUEST_NOT_FOUND', 'Not found.');
    return request;
  };
  const withSession = handler => (req, res) => {
    const user = requireSession(req, res);
    if (user) handler(req, res, user);
  };

  // ---- the person -------------------------------------------------------------------------
  app.get(
    '/api/users/me/privacy/overview',
    withSession((_req, res, user) =>
      res.json({
        profile: state.profile,
        aaip_notice:
          'La AAIP, órgano de control de la Ley 25.326, atiende las denuncias y reclamos sobre protección de datos personales.',
        open_requests: state.requests.filter(
          r => r.owner_id === user.id && !CLOSED.includes(r.status),
        ).length,
        terms: state.template.terms,
      }),
    ),
  );
  app.get(
    '/api/users/me/privacy/retention-terms',
    withSession((_req, res) => res.json(state.template.terms)),
  );
  app.get('/api/users/public/organizations/:slug/retention-terms', (req, res) =>
    res.json({
      organization_slug: req.params.slug,
      profile: state.profile,
      aaip_notice: 'AAIP',
      terms: state.template.terms,
    }),
  );

  app.get(
    '/api/users/me/data-requests/paged',
    withSession((req, res, user) =>
      res.json(
        page(
          state.requests
            .filter(r => r.owner_id === user.id || r.owner_id === 'person-1')
            .reverse()
            .map(r => publicRequest(r, user)),
          req,
        ),
      ),
    ),
  );
  app.get(
    '/api/users/me/data-requests/:id',
    withSession((req, res, user) => {
      const request = find(req, res);
      if (request) res.json(publicRequest(request, user));
    }),
  );
  app.post(
    '/api/users/me/data-requests',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const open = state.requests.find(
        r => r.owner_id === user.id && r.type === req.body.type && !CLOSED.includes(r.status),
      );
      if (open) return problem(res, 409, 'USERS_DATA_REQUEST_ALREADY_OPEN', 'Already open.');
      res.status(201).json(publicRequest(create(user, req.body), user));
    }),
  );
  app.post(
    '/api/users/me/data-requests/:id/cancel',
    withSession((req, res, user) => {
      const request = find(req, res);
      if (!request || !confirmed(req, res, user)) return;
      if (
        CLOSED.includes(request.status) ||
        ['IN_EXECUTION', 'CONFIRMED_BY_ALL'].includes(request.status)
      ) {
        return problem(res, 409, 'USERS_DATA_REQUEST_INVALID_STATE', 'Invalid state.');
      }
      step(request, user, 'DATA_RIGHTS_REQUEST_CANCELLED', 'CANCELLED');
      res.json(publicRequest(request, user));
    }),
  );
  app.post(
    '/api/users/me/data-requests/:id/export',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      res.type('application/zip').send(Buffer.from('mock export'));
    }),
  );
  app.post(
    '/api/users/staff/privacy/data-requests',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const request = create(user, req.body, {
        channel: 'STAFF_INTAKE',
        owner_id: req.body.user_id,
      });
      res.status(201).json(publicRequest(request, user));
    }),
  );
  app.get(
    '/api/users/me/privacy/objections',
    withSession((_req, res) => res.json(state.objections)),
  );
  app.put(
    '/api/users/me/privacy/objections/:fn',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const objection = state.objections.find(o => o.function === req.params.fn);
      if (!objection) return problem(res, 404, 'USERS_DATA_REQUEST_NOT_FOUND', 'Unknown function.');
      objection.active = req.body.active === true;
      res.json(objection);
    }),
  );
  app.get(
    '/api/users/me/privacy/ai-consent',
    withSession((_req, res) => res.json(state.ai_consent)),
  );
  app.put(
    '/api/users/me/privacy/ai-consent',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      state.ai_consent = { granted: req.body.granted === true, updated_at: iso(Date.now()) };
      res.json(state.ai_consent);
    }),
  );

  // ---- consoles (organization and platform share the contract) -------------------------------
  for (const scope of ['admin', 'platform']) {
    const platform = scope === 'platform';
    const base = `/api/users/${scope}/privacy`;
    const inScope = r =>
      platform ? r.resolution_tier !== 'ORGANIZATION' : r.resolution_tier === 'ORGANIZATION';
    const visible = () => state.requests.filter(inScope);

    app.get(
      `${base}/data-requests/paged`,
      withSession((req, res, user) => {
        const status = req.query.status;
        const items = visible()
          .filter(r => !status || r.status === status)
          .reverse();
        res.json(
          page(
            items.map(r => publicRequest(r, user, platform)),
            req,
          ),
        );
      }),
    );
    app.get(
      `${base}/data-requests/summary`,
      withSession((_req, res) => {
        const by_status = {};
        for (const r of visible()) by_status[r.status] = (by_status[r.status] ?? 0) + 1;
        res.json({
          by_status,
          overdue: visible().filter(r => r.overdue && !CLOSED.includes(r.status)).length,
        });
      }),
    );
    app.get(
      `${base}/tasks`,
      withSession((_req, res) => {
        const open = visible().filter(r => !CLOSED.includes(r.status));
        res.json({
          open_count: open.length,
          tasks: open.slice(0, 20).map(r => ({
            id: `task-${r.id}`,
            task_type: r.status === 'APPROVED' ? 'DATA_REQUEST_EXECUTION' : 'DATA_REQUEST_REVIEW',
            reference_id: r.id,
            status: 'OPEN',
            urgent: r.overdue,
            due_at: r.due_at,
            created_at: r.created_at,
          })),
        });
      }),
    );
    app.post(
      `${base}/elevation`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const expires = Date.now() + ELEVATION_MS;
        elevations.set(user.id, expires);
        res.json({ expires_at: iso(expires) });
      }),
    );
    app.get(
      `${base}/data-requests/:id`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request) return;
        const elevated = (elevations.get(user.id) ?? 0) > Date.now();
        const own = request.owner_id === user.id || request.owner_id === 'self-super';
        res.json({
          request: publicRequest(request, user, platform),
          identity:
            elevated && !own
              ? {
                  user_id: request.owner_id,
                  first_names: 'Persona',
                  last_names: request.number,
                  email: `${request.owner_id}@frc.utn.edu.ar`,
                  legajo: '12345',
                }
              : null,
          can_act: !own,
          elevated,
        });
      }),
    );
    const guarded = (req, res, user, request) => {
      if (request.owner_id === user.id || request.owner_id === 'self-super') {
        problem(res, 403, 'USERS_DATA_REQUEST_OWN', 'Own request.');
        return false;
      }
      return confirmed(req, res, user);
    };
    const transitions = {
      review: ['IDENTITY_VERIFIED', 'IN_REVIEW', 'DATA_RIGHTS_REQUEST_REVIEW_STARTED'],
      'verify-identity': ['RECEIVED', 'IDENTITY_VERIFIED', 'DATA_RIGHTS_REQUEST_IDENTITY_VERIFIED'],
      'reject-identity': ['RECEIVED', 'REJECTED', 'DATA_RIGHTS_REQUEST_REJECTED'],
      'request-info': [null, null, 'DATA_RIGHTS_REQUEST_INFO_REQUESTED'],
    };
    for (const [action, [from, to, event]] of Object.entries(transitions)) {
      app.post(
        `${base}/data-requests/:id/${action}`,
        withSession((req, res, user) => {
          const request = find(req, res);
          if (!request || !guarded(req, res, user, request)) return;
          if (from && request.status !== from)
            return problem(res, 409, 'USERS_DATA_REQUEST_INVALID_STATE', 'Invalid state.');
          if (to) step(request, user, event, to);
          else log(event, user, request);
          res.json(publicRequest(request, user, platform));
        }),
      );
    }
    app.post(
      `${base}/data-requests/:id/decision`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request || !guarded(req, res, user, request)) return;
        if (request.status !== 'IN_REVIEW')
          return problem(res, 409, 'USERS_DATA_REQUEST_INVALID_STATE', 'Invalid state.');
        const reject = req.body.decision === 'REJECT';
        request.decision = req.body.decision;
        request.decision_norm = req.body.norm ?? null;
        step(
          request,
          user,
          reject ? 'DATA_RIGHTS_REQUEST_REJECTED' : 'DATA_RIGHTS_REQUEST_APPROVED',
          reject ? 'REJECTED' : 'APPROVED',
        );
        res.json(publicRequest(request, user, platform));
      }),
    );

    // TODO(PR 3): inventory, preview, execution.
    app.get(
      `${base}/data-requests/:id/inventory`,
      withSession((_req, res, user) => {
        if ((elevations.get(user.id) ?? 0) <= Date.now())
          return problem(res, 403, 'USERS_PRIVACY_ELEVATION_REQUIRED', 'Elevation required.');
        res.json([
          {
            service: 'users',
            data_key: 'users.profile',
            category: 'A',
            proposed_action: 'ERASE',
            term_days: 0,
          },
          {
            service: 'users',
            data_key: 'users.identity',
            category: 'C',
            proposed_action: 'BLOCK',
            term_days: 1825,
          },
          {
            service: 'course',
            data_key: 'course.final_status',
            category: 'C',
            proposed_action: 'BLOCK',
            term_days: 1825,
          },
          {
            service: 'community',
            data_key: 'community.posts',
            category: 'B',
            proposed_action: 'DISSOCIATE',
            term_days: 180,
          },
          {
            service: 'llm',
            data_key: 'llm.prompts',
            category: 'D',
            proposed_action: 'ANONYMIZE',
            term_days: null,
            unclassified: true,
          },
          {
            service: 'accounting',
            data_key: 'accounting.ledger',
            category: 'C',
            proposed_action: 'BLOCK',
            term_days: 1825,
            blocked_by_hold: true,
          },
        ]);
      }),
    );
    app.get(
      `${base}/data-requests/:id/preview`,
      withSession((_req, res) =>
        res.json(
          TERMS.map(t => ({
            data_key: t.data_key,
            category: t.category,
            action: t.action,
            term_days: t.term_days,
          })),
        ),
      ),
    );
    app.get(
      `${base}/data-requests/:id/execution`,
      withSession((req, res) => {
        const request = find(req, res);
        if (!request) return;
        res.json(
          request.execution ?? {
            execution_id: '',
            closing: false,
            responses: [],
            external_recipients: [],
            delivery_registered: false,
          },
        );
      }),
    );
    app.post(
      `${base}/data-requests/:id/execute`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request) return;
        if (request.owner_id === user.id)
          return problem(res, 403, 'USERS_DATA_REQUEST_OWN', 'Own request.');
        if (!confirmed(req, res, user, { scope: request.number })) return;
        if (request.status !== 'APPROVED')
          return problem(res, 409, 'USERS_DATA_REQUEST_INVALID_STATE', 'Invalid state.');
        step(request, user, 'USER_ERASURE_REQUESTED', 'IN_EXECUTION');
        const outcome = {
          users: 'EXECUTED',
          course: 'EXECUTED',
          community: 'ERROR',
          llm: 'PARTIAL',
          accounting: 'BLOCKED_BY_HOLD',
        };
        request.execution = {
          execution_id: randomUUID(),
          closing: false,
          responses: MICROS.map(service => ({
            service,
            phase: 'EXECUTION',
            state: outcome[service],
            counts: { rows: 3 },
            justified: false,
          })),
          external_recipients: [
            { name: 'Proveedor de IA', notified: false },
            { name: 'GitHub', notified: false },
          ],
          delivery_registered: false,
        };
        res.json({ execution_id: request.execution.execution_id });
      }),
    );
    const settle = (request, user) => {
      const ex = request.execution;
      if (!ex || request.status !== 'IN_EXECUTION') return;
      const done = ex.responses.every(
        r =>
          ['EXECUTED', 'NOT_APPLICABLE'].includes(r.state) ||
          (r.justified && r.state !== 'BLOCKED_BY_HOLD'),
      );
      if (done) step(request, user, 'USER_ERASURE_COMPLETED', 'CONFIRMED_BY_ALL');
    };
    app.post(
      `${base}/data-requests/:id/execution/:action`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request?.execution || !confirmed(req, res, user)) return;
        const ex = request.execution;
        const { action } = req.params;
        const target = ex.responses.find(r => r.service === req.body.service);
        if (action === 'resend' && target) target.state = 'EXECUTED';
        if (action === 'justify' && target) target.justified = true;
        if (action === 'notify-external')
          ex.external_recipients.forEach(r => {
            if (r.name === req.body.recipient) r.notified = true;
          });
        if (action === 'register-delivery') ex.delivery_registered = true;
        if (action === 'mark-informed' && request.status === 'CONFIRMED_BY_ALL')
          step(request, user, 'DATA_RIGHTS_REQUEST_COMPLETED', 'INFORMED');
        log(`EXECUTION_${action.toUpperCase().replaceAll('-', '_')}`, user, request);
        settle(request, user);
        res.json(ex);
      }),
    );
    app.post(
      `${base}/sealed-identities/:userId/reveal`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user, { scope: req.params.userId })) return;
        const request = state.requests.find(r => r.owner_id === req.params.userId);
        if (!request)
          return problem(res, 404, 'USERS_SEALED_IDENTITY_UNAVAILABLE', 'Not available.');
        log('SEALED_IDENTITY_REVEALED', user, request);
        res.json({
          identity: {
            user_id: request.owner_id,
            first_names: 'Persona',
            last_names: 'Anonimizada',
            email: `${request.owner_id}@frc.utn.edu.ar`,
            legajo: '12345',
          },
          retain_until: iso(Date.now() + 5 * 365 * DAY),
        });
      }),
    );

    // templates, calendar, profile
    app.get(
      `${base}/retention/template`,
      withSession((_req, res) => res.json(state.draft ?? state.template)),
    );
    app.put(
      `${base}/retention/template`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const terms = (req.body.terms ?? []).map(t => ({ ...t }));
        const cBelow = terms.some(
          t => t.category === 'C' && t.term_days !== null && t.term_days < 1825,
        );
        state.draft = {
          template_id: state.template.template_id,
          version: state.template.version + 1,
          status: 'DRAFT',
          needs_second_approval: cBelow,
          terms,
        };
        log('RETENTION_TEMPLATE_DRAFT_SAVED', user, null);
        res.json(state.draft);
      }),
    );
    for (const action of ['publish', 'approve']) {
      app.post(
        `${base}/retention/template/${action}`,
        withSession((req, res, user) => {
          if (!confirmed(req, res, user)) return;
          if (!state.draft)
            return problem(res, 409, 'USERS_RETENTION_TEMPLATE_INVALID_STATE', 'No draft.');
          if (
            action === 'publish' &&
            state.draft.needs_second_approval &&
            state.draft.status !== 'APPROVED'
          ) {
            return problem(
              res,
              409,
              'USERS_RETENTION_SECOND_APPROVER_REQUIRED',
              'Needs a second approver.',
            );
          }
          if (action === 'approve') state.draft.status = 'APPROVED';
          else {
            state.template = { ...state.draft, status: 'PUBLISHED' };
            state.draft = null;
          }
          log(`RETENTION_TEMPLATE_${action.toUpperCase()}`, user, null);
          res.json(state.draft ?? state.template);
        }),
      );
    }
    app.get(
      `${base}/retention/floors`,
      withSession((_req, res) => res.json(state.floors)),
    );
    app.put(
      `${base}/retention/floors`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        state.floors = req.body.floors ?? state.floors;
        res.json(state.floors);
      }),
    );
    app.get(
      `${base}/calendar`,
      withSession((_req, res) => res.json({ days: state.calendar })),
    );
    app.put(
      `${base}/calendar`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        state.calendar = req.body.days ?? [];
        res.json({ days: state.calendar });
      }),
    );
    app.get(
      `${base}/profile`,
      withSession((_req, res) => res.json(state.profile)),
    );
    app.put(
      `${base}/profile`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const { confirmation, ...profile } = req.body;
        state.profile = profile;
        log('PRIVACY_PROFILE_CHANGED', user, null);
        res.json(state.profile);
      }),
    );

    // audit
    const own = (user, e) => e.actor_id === user.id;
    app.get(
      `${base}/audit/paged`,
      withSession((req, res) => res.json(page(state.audit, req))),
    );
    app.get(
      `${base}/audit/access-log`,
      withSession((req, res) =>
        res.json(
          page(
            state.audit.filter(e => e.action.includes('REVEAL') || e.action.includes('ELEVATION')),
            req,
          ),
        ),
      ),
    );
    app.get(
      `${base}/audit/mine`,
      withSession((req, res, user) =>
        res.json(
          page(
            state.audit.filter(e => own(user, e)),
            req,
          ),
        ),
      ),
    );
    app.get(
      `${base}/audit/verify`,
      withSession((_req, res) =>
        res.json({
          chain: platform ? 'PLATFORM' : 'ORGANIZATION',
          intact: true,
          entries: state.audit.length,
          broken_at_seq: null,
        }),
      ),
    );
    app.post(
      `${base}/audit/export`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        res.type('text/csv').send('seq,action\n');
      }),
    );

    // TODO(PR 3): holds, batches, inactivity
    app.get(
      `${base}/retention-holds`,
      withSession((_req, res) => res.json(state.holds)),
    );
    app.get(
      `${base}/retention-hold-requests`,
      withSession((_req, res) => res.json(state.hold_requests)),
    );
    app.post(
      `${base}/retention-hold-requests/:id/decision`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const hr = state.hold_requests.find(h => h.id === req.params.id);
        if (hr) hr.status = req.body.accept ? 'ACCEPTED' : 'REJECTED';
        res.json(hr ?? {});
      }),
    );
    app.post(
      `${base}/retention-holds/:id/release`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const hold = state.holds.find(h => h.id === req.params.id);
        if (hold) hold.state = 'RELEASED';
        res.json(hold ?? {});
      }),
    );
    app.get(
      `${base}/data-batches`,
      withSession((_req, res) => res.json(state.batches)),
    );
    app.post(
      `${base}/data-batches`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user, { scope: req.body.name })) return;
        const members = req.body.scope === 'INSTITUTION' ? 480 : 24;
        const batch = {
          id: randomUUID(),
          name: req.body.name,
          scope: req.body.scope,
          members,
          includes_category_c: req.body.includes_category_c === true,
          status: 'AWAITING_APPROVAL',
          approvals: 1,
          approvals_needed: members >= 10 || req.body.includes_category_c ? 2 : 1,
          quarantine_ends_at: null,
        };
        state.batches.unshift(batch);
        res.status(201).json(batch);
      }),
    );
    app.post(
      `${base}/data-batches/:id/:action`,
      withSession((req, res, user) => {
        const batch = state.batches.find(b => b.id === req.params.id);
        if (
          !batch ||
          !confirmed(
            req,
            res,
            user,
            req.params.action === 'approve' ? undefined : { scope: batch.name },
          )
        )
          return;
        if (req.params.action === 'approve') {
          batch.approvals += 1;
          if (batch.approvals >= batch.approvals_needed) {
            batch.status = 'QUARANTINE';
            batch.quarantine_ends_at = iso(Date.now() + 3 * DAY);
          }
        } else if (req.params.action === 'cancel') batch.status = 'CANCELLED';
        else if (batch.status === 'QUARANTINE') batch.status = 'EXECUTED';
        res.json(batch);
      }),
    );
    app.get(
      `${base}/inactivity`,
      withSession((_req, res) => res.json(state.inactivity)),
    );
  }

  // platform only
  app.get(
    '/api/users/platform/privacy/services',
    withSession((_req, res) => res.json(state.services)),
  );
  app.put(
    '/api/users/platform/privacy/services/:service',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const service = state.services.find(s => s.service === req.params.service);
      if (service) service.enabled = req.body.enabled === true;
      res.json(service ?? {});
    }),
  );
  app.get(
    '/api/users/platform/privacy/restores',
    withSession((_req, res) => res.json(state.restores)),
  );
  app.post(
    '/api/users/platform/privacy/restores',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user, { scope: req.body.service })) return;
      const run = {
        id: randomUUID(),
        service: req.body.service,
        status: 'REAPPLYING',
        started_at: iso(Date.now()),
      };
      state.restores.unshift(run);
      res.status(201).json(run);
    }),
  );

  app.post('/api/users/__mock/privacy/reset', (_req, res) => {
    state = seed();
    elevations.clear();
    res.status(204).end();
  });
}
