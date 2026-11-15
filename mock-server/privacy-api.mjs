/**
 * Privacy (ARCO) mock of users-service. Local development ONLY.
 *
 * Mirrors the contract of `docs/privacy/openapi-privacy.json` (tpi-users, `feature/privacy-requests`)
 * and, for what PR 3 adds (execution, export, objections, AI consent, holds, batches, inactivity,
 * restores, sealed identity), the shape of `feature/privacy-erasure`.
 *
 * Strong confirmation: any password the account accepts plus the fixed code `000000`. The state is in
 * memory and resets on restart. Simulated micros: course and users execute; community answers ERROR,
 * llm answers PARTIAL (an unclassified datum) and accounting answers BLOCKED_BY_HOLD.
 *
 * `/api/users/__mock/privacy/reset` restores the seed.
 */
import { randomUUID } from 'node:crypto';

import express from 'express';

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
  {
    data_key: 'users.activity',
    term_days: 365,
    trigger_event: 'RECORD_DATE',
    action: 'ERASE',
    category: 'B',
  },
  {
    data_key: 'users.audit_trails',
    term_days: 1825,
    trigger_event: 'RECORD_DATE',
    action: 'BLOCK',
    category: 'C',
  },
  {
    data_key: 'users.credentials',
    term_days: 0,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ERASE',
    category: 'A',
  },
  {
    data_key: 'users.data_requests',
    term_days: 1825,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'BLOCK',
    category: 'C',
  },
  {
    data_key: 'users.linked_accounts',
    term_days: 0,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ERASE',
    category: 'A',
  },
  {
    data_key: 'users.outbox',
    term_days: 30,
    trigger_event: 'RECORD_DATE',
    action: 'ERASE',
    category: 'B',
  },
  {
    data_key: 'users.permissions',
    term_days: 0,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ERASE',
    category: 'A',
  },
  {
    data_key: 'users.preferences',
    term_days: 0,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ERASE',
    category: 'A',
  },
  {
    data_key: 'users.processed_events',
    term_days: null,
    trigger_event: 'RECORD_DATE',
    action: 'ANONYMIZE',
    category: 'D',
  },
  {
    data_key: 'users.profile_history',
    term_days: 365,
    trigger_event: 'RECORD_DATE',
    action: 'ERASE',
    category: 'B',
  },
  {
    data_key: 'users.sessions',
    term_days: 0,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'ERASE',
  },
  {
    data_key: 'users.signup_requests',
    term_days: 180,
    trigger_event: 'RECORD_DATE',
    action: 'ERASE',
    category: 'B',
  },
  {
    data_key: 'users.terms_acceptances',
    term_days: 1825,
    trigger_event: 'ACCOUNT_DELETION',
    action: 'BLOCK',
    category: 'C',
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
      // A request of the organization admin that only another super admin can resolve.
      base(9, 'ERASURE', 'RECEIVED', {
        resolution_tier: 'PLATFORM_PEER',
        owner_id: '00000000-0000-4000-8000-000000000001',
        reason: 'Quiero que borren mi cuenta de administrador.',
      }),
      // A request the platform resolves for an institution.
      base(10, 'ACCESS', 'RECEIVED', { resolution_tier: 'PLATFORM' }),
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
    template:
      process.env.PRIVACY_TEMPLATE_DEFAULTS === '1'
        ? {
            template_id: null,
            version: null,
            status: 'DEFAULTS',
            needs_second_approval: false,
            terms: TERMS,
          }
        : {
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
    evidence: [
      {
        id: '0a0a0a0a-0000-4000-8000-000000000001',
        request_id: 'req-3',
        owner_id: null,
        content_type: 'application/pdf',
        size_bytes: 41,
        attached_at: iso(now - DAY),
        bytes: Buffer.from('%PDF-1.4\n% mock proof of a rectification\n%%EOF'),
      },
    ],
    objections: {
      STUDY_RHYTHM: { function_code: 'STUDY_RHYTHM', active: false, updated_at: null },
      RANKING_VISIBILITY: { function_code: 'RANKING_VISIBILITY', active: false, updated_at: null },
      NON_ESSENTIAL_NOTIFICATIONS: {
        function_code: 'NON_ESSENTIAL_NOTIFICATIONS',
        active: false,
        updated_at: null,
      },
    },
    ai_consent: { granted: false, updated_at: null },
    holds: [
      {
        id: 'hold-1',
        user_id: '11111111-1111-4111-8111-111111111109',
        reason_code: 'GRADE_REVIEW',
        status: 'ACTIVE',
        expected_services: MICROS,
        acknowledged: MICROS,
        placed_at: iso(now - 4 * DAY),
        activated_at: iso(now - 4 * DAY),
        released_at: null,
      },
    ],
    hold_requests: [
      {
        id: 'hr-1',
        service: 'course',
        user_id: '11111111-1111-4111-8111-111111111110',
        reason_code: 'DISCIPLINARY',
        status: 'PENDING',
        hold_id: null,
        requested_at: iso(now - DAY),
        expires_at: iso(now + 6 * DAY),
      },
    ],
    // One batch already approved twice whose quarantine ended: it can be carried out.
    batches: [
      {
        id: 'batch-1',
        number: 'LOT-2026-000001',
        kind: 'MANUAL',
        status: 'APPROVED',
        approvals: 2,
        approvals_required: 2,
        approvers: ['approver-a', 'approver-b'],
        members: [1, 2, 3].map(n => ({
          user_id: `22222222-2222-4222-8222-22222222222${n}`,
          status: 'PENDING',
          request_id: null,
          detail: null,
          under_hold: false,
        })),
        quarantine_until: iso(now - DAY),
        executed_at: null,
      },
    ],
    services: [
      {
        service: 'users',
        status: 'ENABLED',
        flows: ['ERASURE', 'ACCESS'],
        response_timeout_hours: 24,
        updated_at: iso(now - 9 * DAY),
      },
      {
        service: 'course',
        status: 'ENABLED',
        flows: ['ERASURE', 'ACCESS'],
        response_timeout_hours: 48,
        updated_at: iso(now - 9 * DAY),
      },
      {
        service: 'community',
        status: 'ENABLED',
        flows: ['ERASURE'],
        response_timeout_hours: 48,
        updated_at: iso(now - 9 * DAY),
      },
      {
        service: 'llm',
        status: 'ENABLED',
        flows: ['ERASURE'],
        response_timeout_hours: 72,
        updated_at: iso(now - 9 * DAY),
      },
      {
        service: 'accounting',
        status: 'ENABLED',
        flows: ['ERASURE'],
        response_timeout_hours: 48,
        updated_at: iso(now - 9 * DAY),
      },
      {
        service: 'market',
        status: 'PENDING_INTEGRATION',
        flows: [],
        response_timeout_hours: 48,
        updated_at: iso(now - 9 * DAY),
      },
    ],
    restores: [],
    inactive: [1, 2, 3, 4].map(n => ({
      user_id: `33333333-3333-4333-8333-33333333333${n}`,
      last_login: iso(now - (200 + n) * DAY),
    })),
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
      is_own: owner_id === user.id || owner_id === 'self-super',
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
        aaip_status: state.profile.aaip_registration ? 'REGISTERED' : 'NOT_REGISTERED',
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
      aaip_status: state.profile.aaip_registration ? 'REGISTERED' : 'NOT_REGISTERED',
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
  // ---- proofs (evidence): multipart, one PDF/JPG/PNG up to 5 MB, validated by content ----------
  const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
  const sniff = bytes => {
    if (bytes.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
    return null;
  };
  /** Reads the `file` part and the text fields out of a multipart body. */
  const parseMultipart = req => {
    const boundary = /boundary=([^;]+)/.exec(req.headers['content-type'] ?? '')?.[1];
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!boundary) return { file: null, fields: {} };
    const parts = body
      .toString('latin1')
      .split('--' + boundary)
      .slice(1, -1);
    const fields = {};
    let file = null;
    for (const part of parts) {
      const cut = part.indexOf('\r\n\r\n');
      const head = part.slice(0, cut);
      const value = part.slice(cut + 4, part.endsWith('\r\n') ? -2 : undefined);
      const name = /name="([^"]+)"/.exec(head)?.[1];
      if (/filename=/.test(head)) file = Buffer.from(value, 'latin1');
      else if (name) fields[name] = value;
    }
    return { file, fields };
  };
  const storeEvidence = (req, res, ownerId) => {
    const { file, fields } = parseMultipart(req);
    if (!file || file.length === 0)
      return problem(res, 400, 'VALIDATION_ERROR', 'A file is required.');
    if (file.length > EVIDENCE_MAX_BYTES)
      return problem(res, 413, 'USERS_EVIDENCE_TOO_LARGE', 'The file is too large.');
    const type = sniff(file);
    if (!type) return problem(res, 415, 'USERS_EVIDENCE_TYPE_NOT_ALLOWED', 'Only PDF, JPG or PNG.');
    const item = {
      id: randomUUID(),
      request_id: null,
      owner_id: ownerId ?? fields.user_id ?? null,
      content_type: type,
      size_bytes: file.length,
      attached_at: iso(Date.now()),
      bytes: file,
    };
    state.evidence.push(item);
    return res.status(201).json({ evidence_id: item.id });
  };
  /** Attaches the uploaded proofs the body names; an unknown, used or foreign one is a 404. */
  const claimEvidence = (res, body, ownerId) => {
    const ids = [
      ...(body.evidence_ids ?? []),
      ...(body.items ?? []).map(i => i.evidence_ref).filter(Boolean),
    ];
    const found = ids.map(id => state.evidence.find(e => e.id === id));
    const bad = found.some(
      e => !e || e.request_id !== null || (e.owner_id !== null && e.owner_id !== ownerId),
    );
    if (bad) {
      problem(res, 404, 'USERS_EVIDENCE_NOT_FOUND', 'Evidence not found.');
      return null;
    }
    return found;
  };
  const rawMultipart = express.raw({ type: 'multipart/form-data', limit: '8mb' });
  app.post(
    '/api/users/me/data-requests/evidence',
    rawMultipart,
    withSession((req, res, user) => storeEvidence(req, res, user.id)),
  );
  app.post(
    '/api/users/staff/privacy/data-requests/evidence',
    rawMultipart,
    withSession((req, res) => storeEvidence(req, res, null)),
  );

  app.post(
    '/api/users/me/data-requests',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      if (['RECTIFICATION', 'UPDATE'].includes(req.body.type) && !(req.body.items ?? []).length) {
        return problem(res, 400, 'VALIDATION_ERROR', 'Items are required.');
      }
      const open = state.requests.find(
        r => r.owner_id === user.id && r.type === req.body.type && !CLOSED.includes(r.status),
      );
      if (open) return problem(res, 409, 'USERS_DATA_REQUEST_ALREADY_OPEN', 'Already open.');
      const claimed = claimEvidence(res, req.body, user.id);
      if (!claimed) return;
      const created = create(user, req.body);
      for (const e of claimed) e.request_id = created.id;
      res.status(201).json(publicRequest(created, user));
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
      const request = state.requests.find(r => r.id === req.params.id);
      // Only the owner, only an access request that is answered, and only for 7 days.
      const expired = request && Date.now() - Date.parse(request.created_at) > 7 * DAY;
      if (
        !request ||
        request.owner_id !== user.id ||
        request.type !== 'ACCESS' ||
        !['CONFIRMED_BY_ALL', 'INFORMED'].includes(request.status) ||
        expired
      ) {
        return problem(res, 404, 'ROUTE_NOT_FOUND', 'Not found.');
      }
      if (!confirmed(req, res, user)) return;
      res.type('application/zip').send(Buffer.from('mock export'));
    }),
  );
  // Search of the people of the organization for the staff that loads a request (min 2 letters).
  app.get(
    '/api/users/staff/privacy/people',
    withSession((req, res) => {
      const q = String(req.query.q ?? '')
        .trim()
        .toLowerCase();
      if (q.length < 2) return problem(res, 400, 'VALIDATION_ERROR', 'q needs 2 characters.');
      const size = Math.min(Number(req.query.size ?? 10) || 10, 50);
      const mask = email => email.replace(/^(.).*(@.*)$/, '$1***$2');
      const hits = (getDb?.()?.users ?? [])
        .filter(u =>
          `${u.first_names} ${u.last_names} ${u.email} ${u.legajo ?? ''}`.toLowerCase().includes(q),
        )
        .map(u => ({
          user_id: u.id,
          display_name: `${u.first_names} ${u.last_names}`.trim(),
          masked_email: mask(u.email),
          legajo: u.legajo ?? null,
          role: u.role,
        }));
      res.json({
        items: hits.slice(0, size),
        page: 0,
        size,
        total_elements: hits.length,
        total_pages: Math.max(1, Math.ceil(hits.length / size)),
      });
    }),
  );
  app.post(
    '/api/users/staff/privacy/data-requests',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const claimed = claimEvidence(res, req.body, req.body.user_id);
      if (!claimed) return;
      const request = create(user, req.body, {
        channel: 'STAFF_INTAKE',
        owner_id: req.body.user_id,
      });
      for (const e of claimed) e.request_id = request.id;
      res.status(201).json(publicRequest(request, user));
    }),
  );
  app.get(
    '/api/users/me/privacy/objections/:fn',
    withSession((req, res) => {
      const objection = state.objections[req.params.fn];
      if (!objection) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Unknown function.');
      res.json(objection);
    }),
  );
  app.put(
    '/api/users/me/privacy/objections/:fn',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const objection = state.objections[req.params.fn];
      if (!objection) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Unknown function.');
      objection.active = req.body.active === true;
      objection.updated_at = iso(Date.now());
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

    // the proofs attached to a request: the list is open to the resolver, the file needs the elevation
    app.get(
      `${base}/data-requests/:id/evidence`,
      withSession((req, res) =>
        res.json(
          state.evidence
            .filter(e => e.request_id === req.params.id)
            .map(({ id, content_type, size_bytes, attached_at }) => ({
              id,
              content_type,
              size_bytes,
              attached_at,
            })),
        ),
      ),
    );
    app.get(
      `${base}/data-requests/:id/evidence/:evidenceId`,
      withSession((req, res, user) => {
        if ((elevations.get(user.id) ?? 0) <= Date.now())
          return problem(res, 403, 'USERS_PRIVACY_ELEVATION_REQUIRED', 'Elevation required.');
        const item = state.evidence.find(
          e => e.id === req.params.evidenceId && e.request_id === req.params.id,
        );
        if (!item) return problem(res, 404, 'USERS_EVIDENCE_NOT_FOUND', 'Evidence not found.');
        res.type(item.content_type).send(item.bytes);
      }),
    );

    // inventory, preview and executions (PR 3 contract)
    app.get(
      `${base}/data-requests/:id/inventory`,
      withSession((_req, res, user) => {
        if ((elevations.get(user.id) ?? 0) <= Date.now())
          return problem(res, 403, 'USERS_PRIVACY_ELEVATION_REQUIRED', 'Elevation required.');
        const entry = (service, data_key, category, action, term_days, extra = {}) => ({
          data_key,
          service,
          section: data_key.split('.')[0],
          category,
          action,
          term_days,
          recipients: null,
          integrated: true,
          blocked_by_hold: false,
          ...extra,
        });
        res.json({
          request_id: _req.params.id,
          entries: [
            entry('users', 'users.profile', 'A', 'ERASE', 0),
            entry('users', 'users.identity', 'C', 'BLOCK', 1825),
            entry('course', 'course.final_status', 'C', 'BLOCK', 1825),
            entry('community', 'community.posts', 'B', 'DISSOCIATE', 180),
            entry('llm', 'llm.prompts', 'D', 'ANONYMIZE', null, { recipients: 'Proveedor de IA' }),
            entry('accounting', 'accounting.ledger', 'C', 'BLOCK', 1825, { blocked_by_hold: true }),
            entry('market', 'market.orders', 'B', 'DISSOCIATE', 180, { integrated: false }),
          ],
          holds: [{ id: 'hold-1', status: 'ACTIVE', reason_code: 'GRADE_REVIEW' }],
          proposal: {
            decision: 'APPROVE_PARTIAL',
            norm: 'LEY_25326_ART_16_5',
            reasons: [
              'Hay datos que se conservan por obligación legal.',
              'Hay una retención activa sobre una parte.',
            ],
          },
        });
      }),
    );
    app.post(
      `${base}/data-requests/:id/preview`,
      withSession((req, res) =>
        res.json({
          request_id: req.params.id,
          lines: [
            {
              service: 'users',
              category: 'A',
              target: 'users.profile',
              rows: 1,
              status: 'COUNTED',
            },
            {
              service: 'community',
              category: 'B',
              target: 'community.posts',
              rows: 14,
              status: 'COUNTED',
            },
            { service: 'llm', category: 'D', target: 'llm.prompts', rows: 0, status: 'NO_PREVIEW' },
            {
              service: 'market',
              category: 'B',
              target: 'market.orders',
              rows: 0,
              status: 'PENDING_INTEGRATION',
            },
          ],
        }),
      ),
    );

    /** The status of an execution from its answers: attention, held, or complete. */
    const recompute = ex => {
      const answers = ex.responses;
      const unsettled = answers.filter(
        r => ['PARTIAL', 'ERROR', 'TIMED_OUT'].includes(r.status) && !r.justified,
      );
      if (answers.some(r => r.status === 'BLOCKED_BY_HOLD')) ex.status = 'BLOCKED_BY_HOLD';
      else if (unsettled.length > 0) ex.status = 'ATTENTION';
      else ex.status = 'COMPLETED';
    };
    const executionView = ex => ({ ...ex, responses: ex.responses.map(r => ({ ...r })) });
    const settle = (request, user) => {
      const ex = request.execution;
      if (!ex || request.status !== 'IN_EXECUTION') return;
      recompute(ex);
      if (ex.status === 'COMPLETED')
        step(request, user, 'USER_ERASURE_COMPLETED', 'CONFIRMED_BY_ALL');
    };
    app.get(
      `${base}/data-requests/:id/executions`,
      withSession((req, res) => {
        const request = find(req, res);
        if (!request) return;
        res.json(request.execution ? [executionView(request.execution)] : []);
      }),
    );
    app.post(
      `${base}/data-requests/:id/execute`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request) return;
        if (request.owner_id === user.id)
          return problem(res, 403, 'USERS_DATA_REQUEST_OWN', 'Own request.');
        if (!confirmed(req, res, user, request.type === 'ACCESS' ? {} : { scope: request.number }))
          return;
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
        const id = randomUUID();
        request.execution = {
          id,
          type: request.type,
          status: 'ATTENTION',
          supersedes_id: null,
          expected_services: MICROS,
          pending_integration: ['market'],
          resend_count: 0,
          last_sent_at: iso(Date.now()),
          opened_at: iso(Date.now()),
          responses: MICROS.map(service => ({
            id: `${id}:${service}:EXECUTION`,
            service,
            phase: 'EXECUTION',
            status: outcome[service],
            results: '3 filas',
            received_at: iso(Date.now()),
            justified: false,
          })),
          delivered: false,
        };
        recompute(request.execution);
        res.json(publicRequest(request, user, platform));
      }),
    );
    app.post(
      `${base}/data-requests/:id/executions/:executionId/resend`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request?.execution || request.execution.id !== req.params.executionId)
          return problem(res, 404, 'USERS_DATA_REQUEST_NOT_FOUND', 'Not found.');
        if (!confirmed(req, res, user)) return;
        const ex = request.execution;
        ex.resend_count += 1;
        ex.last_sent_at = iso(Date.now());
        // The services that failed or never answered answer this time.
        for (const r of ex.responses)
          if (['ERROR', 'TIMED_OUT'].includes(r.status)) r.status = 'EXECUTED';
        log('EXECUTION_RESENT', user, request);
        settle(request, user);
        res.json([executionView(ex)]);
      }),
    );
    app.post(
      `${base}/data-requests/:id/responses/:responseId/justification`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request?.execution)
          return problem(res, 404, 'USERS_DATA_REQUEST_NOT_FOUND', 'Not found.');
        if (!confirmed(req, res, user)) return;
        const answer = request.execution.responses.find(r => r.id === req.params.responseId);
        if (!answer) return problem(res, 404, 'USERS_DATA_REQUEST_NOT_FOUND', 'Not found.');
        answer.justified = true;
        log('EXECUTION_JUSTIFIED', user, request);
        settle(request, user);
        res.json([executionView(request.execution)]);
      }),
    );
    for (const stepName of ['external-recipients-notified', 'delivery']) {
      app.post(
        `${base}/data-requests/:id/${stepName}`,
        withSession((req, res, user) => {
          const request = find(req, res);
          if (!request || !confirmed(req, res, user)) return;
          if (stepName === 'delivery' && request.execution) request.execution.delivered = true;
          log(
            stepName === 'delivery' ? 'DELIVERY_RECORDED' : 'EXTERNAL_RECIPIENTS_NOTIFIED',
            user,
            request,
          );
          res.status(204).end();
        }),
      );
    }
    app.post(
      `${base}/data-requests/:id/informed`,
      withSession((req, res, user) => {
        const request = find(req, res);
        if (!request || !confirmed(req, res, user)) return;
        const needsDelivery =
          request.response_channel === 'OFFICIAL_CHANNEL' && !request.execution?.delivered;
        if (request.status !== 'CONFIRMED_BY_ALL' || needsDelivery)
          return problem(res, 409, 'USERS_DATA_REQUEST_INVALID_STATE', 'Invalid state.');
        step(request, user, 'DATA_RIGHTS_REQUEST_COMPLETED', 'INFORMED');
        res.json({ status: 'INFORMED' });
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

    // versions of the template and what changed between two of them
    app.get(
      `${base}/retention/template/versions`,
      withSession((_req, res) =>
        res.json([
          {
            version: 3,
            status: 'PUBLISHED',
            created_by: 'admin-1',
            published_at: iso(Date.now() - 3 * DAY),
          },
          {
            version: 2,
            status: 'SUPERSEDED',
            created_by: 'admin-1',
            published_at: iso(Date.now() - 30 * DAY),
          },
          {
            version: 1,
            status: 'SUPERSEDED',
            created_by: 'admin-1',
            published_at: iso(Date.now() - 90 * DAY),
          },
        ]),
      ),
    );
    app.get(
      `${base}/retention/template/versions/:a/diff/:b`,
      withSession((req, res) =>
        res.json({
          from: Number(req.params.a),
          to: Number(req.params.b),
          changes: { 'community.posts': { from: 90, to: 180 } },
        }),
      ),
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
        // As the real one: only the terms that change are sent, the others keep their value.
        const base = (state.draft ?? state.template).terms;
        const changes = req.body.terms ?? [];
        const byKey = new Map(changes.map(t => [t.data_key, t]));
        const published = new Map(state.template.terms.map(t => [t.data_key, t.term_days]));
        let needsJustification = false;
        let cBelow = false;
        for (const change of changes) {
          const current = base.find(t => t.data_key === change.data_key);
          if (!current) return problem(res, 400, 'VALIDATION_ERROR', 'Unknown data key.');
          if (current.category === 'A' && change.term_days !== 0)
            return problem(
              res,
              422,
              'USERS_RETENTION_TERM_REFUSED',
              'Category A cannot be extended.',
            );
          if (change.term_days === 0 && current.category !== 'A')
            return problem(res, 422, 'USERS_RETENTION_TERM_REFUSED', 'The term cannot be zero.');
          if (current.category === 'C' && change.term_days < 1825) {
            cBelow = true;
            needsJustification = true;
          }
          const was = published.get(change.data_key);
          if (was !== null && was !== undefined && change.term_days > was)
            needsJustification = true;
        }
        if (needsJustification && !(req.body.justification ?? '').trim())
          return problem(res, 400, 'VALIDATION_ERROR', 'A justification is required.');
        const terms = base.map(t =>
          byKey.has(t.data_key) ? { ...t, term_days: byKey.get(t.data_key).term_days } : { ...t },
        );
        state.draft = {
          template_id: state.template.template_id ?? 'tpl-draft',
          version: (state.template.version ?? 0) + 1,
          status: cBelow ? 'PENDING_APPROVAL' : 'DRAFT',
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
            state.draft.status === 'PENDING_APPROVAL'
          ) {
            return problem(
              res,
              409,
              'USERS_RETENTION_SECOND_APPROVER_REQUIRED',
              'Needs a second approver.',
            );
          }
          state.template = { ...state.draft, status: 'PUBLISHED' };
          state.draft = null;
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
    app.get(
      `${base}/audit/export`,
      withSession((req, res, user) => {
        if ((elevations.get(user.id) ?? 0) <= Date.now())
          return problem(res, 403, 'USERS_PRIVACY_ELEVATION_REQUIRED', 'Elevation required.');
        const table = req.query.table === 'ACCESS' ? 'ACCESS' : 'AUDIT';
        const rows = state.audit.map(e => [e.seq, e.action, e.actor_id, e.created_at].join(','));
        res.type('text/csv').send(`seq,action,actor,at\n${rows.join('\n')}\n# ${table}\n`);
      }),
    );

    // retention holds (PR 3 contract): PLACING until every expected service acknowledged
    app.get(
      `${base}/retention-holds`,
      withSession((_req, res) => {
        for (const hold of state.holds) {
          if (hold.status !== 'PLACING') continue;
          // The services answer one by one: each read lets one more acknowledge.
          const next = hold.expected_services.find(service => !hold.acknowledged.includes(service));
          if (next) hold.acknowledged = [...hold.acknowledged, next];
          if (hold.acknowledged.length === hold.expected_services.length) {
            hold.status = 'ACTIVE';
            hold.activated_at = iso(Date.now());
          }
        }
        res.json(state.holds);
      }),
    );
    app.post(
      `${base}/retention-holds`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const hold = {
          id: randomUUID(),
          user_id: req.body.user_id,
          reason_code: req.body.reason_code,
          status: 'PLACING',
          expected_services: MICROS,
          acknowledged: ['users'],
          placed_at: iso(Date.now()),
          activated_at: null,
          released_at: null,
        };
        state.holds.unshift(hold);
        res.status(201).json(hold);
      }),
    );
    app.post(
      `${base}/retention-holds/:id/release`,
      withSession((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const hold = state.holds.find(h => h.id === req.params.id);
        if (!hold) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Not found.');
        hold.status = 'RELEASED';
        hold.released_at = iso(Date.now());
        res.json(hold);
      }),
    );
    app.get(
      `${base}/retention-hold-requests`,
      withSession((_req, res) => res.json(state.hold_requests)),
    );
    for (const action of ['accept', 'reject']) {
      app.post(
        `${base}/retention-hold-requests/:id/${action}`,
        withSession((req, res, user) => {
          if (!confirmed(req, res, user)) return;
          const request = state.hold_requests.find(h => h.id === req.params.id);
          if (!request) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Not found.');
          request.status = action === 'accept' ? 'ACCEPTED' : 'REJECTED';
          res.json(request);
        }),
      );
    }

    // batches and inactivity are the organization's: the platform answers 403
    const organizationOnly = handler => (req, res) => {
      if (platform) return problem(res, 403, 'FORBIDDEN', 'Not available on the platform.');
      return withSession(handler)(req, res);
    };
    const publicBatch = ({ approvers, ...batch }) => batch;
    const quarantineMs = Number(process.env.MOCK_QUARANTINE_MS ?? 72 * 60 * 60 * 1000);
    app.get(
      `${base}/data-batches`,
      organizationOnly((_req, res) => res.json(state.batches.map(publicBatch))),
    );
    app.post(
      `${base}/data-batches`,
      organizationOnly((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const ids = req.body.user_ids ?? [];
        const batch = {
          id: randomUUID(),
          number: `LOT-2026-${String(state.batches.length + 1).padStart(6, '0')}`,
          kind: req.body.kind ?? 'MANUAL',
          status: 'PENDING_APPROVAL',
          approvals: 0,
          approvals_required: 2,
          approvers: [],
          members: ids.map(id => ({
            user_id: id,
            status: 'PENDING',
            request_id: null,
            detail: null,
            under_hold: false,
          })),
          quarantine_until: null,
          executed_at: null,
        };
        state.batches.unshift(batch);
        res.status(201).json(publicBatch(batch));
      }),
    );
    for (const action of ['approve', 'cancel', 'execute']) {
      app.post(
        `${base}/data-batches/:id/${action}`,
        organizationOnly((req, res, user) => {
          const batch = state.batches.find(b => b.id === req.params.id);
          if (!batch) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Not found.');
          if (!confirmed(req, res, user, action === 'execute' ? { scope: batch.number } : {}))
            return;
          const closed = ['EXECUTED', 'CANCELLED'].includes(batch.status);
          if (closed) return problem(res, 409, 'USERS_DATA_BATCH_INVALID_STATE', 'Invalid state.');
          if (action === 'approve') {
            // Two different approvers, never the same person twice.
            if (batch.approvers.includes(user.id) || batch.approvals >= batch.approvals_required) {
              return problem(res, 409, 'USERS_DATA_BATCH_INVALID_STATE', 'Invalid state.');
            }
            batch.approvers.push(user.id);
            batch.approvals += 1;
            if (batch.approvals >= batch.approvals_required) {
              batch.status = 'APPROVED';
              batch.quarantine_until = iso(Date.now() + quarantineMs);
            }
          } else if (action === 'cancel') {
            batch.status = 'CANCELLED';
          } else {
            const ready =
              batch.approvals >= batch.approvals_required &&
              Date.parse(batch.quarantine_until) <= Date.now();
            if (!ready)
              return problem(res, 409, 'USERS_DATA_BATCH_INVALID_STATE', 'Invalid state.');
            batch.status = 'EXECUTED';
            batch.executed_at = iso(Date.now());
          }
          log(`DATA_BATCH_${action.toUpperCase()}`, user, null);
          res.json(publicBatch(batch));
        }),
      );
    }
    app.get(
      `${base}/inactivity/preview`,
      organizationOnly((req, res) => {
        if (!(Number(req.query.days) >= 30)) {
          return problem(res, 400, 'VALIDATION_ERROR', 'days must be 30 or more.');
        }
        res.json(state.inactive);
      }),
    );
    app.post(
      `${base}/inactivity/warnings`,
      organizationOnly((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        res.json({ warned: state.inactive.length });
      }),
    );
    app.post(
      `${base}/inactivity/batches`,
      organizationOnly((req, res, user) => {
        if (!confirmed(req, res, user)) return;
        const batch = {
          id: randomUUID(),
          number: `LOT-2026-${String(state.batches.length + 1).padStart(6, '0')}`,
          kind: 'INACTIVITY',
          status: 'PENDING_APPROVAL',
          approvals: 0,
          approvals_required: 2,
          approvers: [],
          members: state.inactive.map(a => ({
            user_id: a.user_id,
            status: 'PENDING',
            request_id: null,
            detail: null,
            under_hold: false,
          })),
          quarantine_until: null,
          executed_at: null,
        };
        state.batches.unshift(batch);
        res.status(201).json(publicBatch(batch));
      }),
    );
  }

  // platform: expected services and restores (PR 3 contract)
  app.get(
    '/api/users/platform/privacy/services',
    withSession((_req, res) => res.json(state.services)),
  );
  app.put(
    '/api/users/platform/privacy/services/:service',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user)) return;
      const service = state.services.find(item => item.service === req.params.service);
      if (!service) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Not found.');
      if (service.service === 'users' && req.body.status === 'DISABLED')
        return problem(res, 409, 'USERS_DATA_REQUEST_INVALID_STATE', 'users cannot be disabled.');
      const hours = req.body.response_timeout_hours;
      if (hours !== undefined && !(Number.isInteger(hours) && hours >= 1 && hours <= 720))
        return problem(res, 400, 'VALIDATION_ERROR', 'Timeout out of range.');
      service.status = req.body.status ?? service.status;
      if (req.body.flows) service.flows = req.body.flows;
      if (hours !== undefined) service.response_timeout_hours = hours;
      service.updated_at = iso(Date.now());
      res.json(service);
    }),
  );
  app.get(
    '/api/users/platform/privacy/restores',
    withSession((_req, res) => res.json(state.restores)),
  );
  app.get(
    '/api/users/platform/privacy/restores/:id',
    withSession((req, res) => {
      const run = state.restores.find(item => item.id === req.params.id);
      if (!run) return problem(res, 404, 'ROUTE_NOT_FOUND', 'Not found.');
      res.json(run);
    }),
  );

  // platform maintenance (PR 3 contract)
  app.post(
    '/api/users/platform/privacy/retention-sweeps',
    withSession((req, res, user) => {
      const dryRun = req.body.dry_run !== false;
      if (!confirmed(req, res, user, dryRun ? {} : { scope: 'SWEEP' })) return;
      res.json({ dry_run: dryRun, counts: { users: 12, community: 4, course: 0 } });
    }),
  );
  app.post(
    '/api/users/platform/privacy/restores',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user, { scope: 'RESTORE' })) return;
      const reapplied = state.requests.filter(r => r.status === 'CONFIRMED_BY_ALL').length;
      state.restores.unshift({
        id: randomUUID(),
        status: 'COMPLETED',
        started_by: user.id,
        started_at: iso(Date.now()),
        finished_at: iso(Date.now()),
        reapplied,
      });
      res.json({ reapplied });
    }),
  );
  app.post(
    '/api/users/platform/privacy/chains/truncate',
    withSession((req, res, user) => {
      if (!confirmed(req, res, user, { scope: `${req.body.table}:${req.body.scope_key}` })) return;
      res.json({ removed: 0 });
    }),
  );

  app.post('/api/users/__mock/privacy/reset', (_req, res) => {
    state = seed();
    elevations.clear();
    res.status(204).end();
  });
}
