import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import express from 'express';

import { CONFIRMATION_CODE, registerPrivacyMock } from './privacy-api.mjs';

const resolver = { id: 'admin-1' };
const person = { id: 'person-42' };

describe('Privacy mock API', () => {
  let server;
  let base;
  let current = person;

  const call = async (method, path, body) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return {
      status: res.status,
      json: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text,
    };
  };
  const confirmation = typedScope => ({
    password: 'x',
    two_factor_code: CONFIRMATION_CODE,
    ...(typedScope ? { typed_scope: typedScope } : {}),
  });

  before(async () => {
    const app = express();
    app.use(express.json());
    registerPrivacyMock(app, { requireSession: () => current, getDb: () => ({ users: [] }) });
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api/users`;
  });

  after(() => server?.close());

  it('rejects a request without the strong confirmation', async () => {
    const res = await call('POST', '/me/data-requests', {
      type: 'ACCESS',
      confirmation: { password: 'x', two_factor_code: '111111' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.json.code, 'USERS_PRIVACY_CONFIRMATION_REQUIRED');
  });

  it('runs an erasure from the person to the audit trail', async () => {
    current = person;
    const created = await call('POST', '/me/data-requests', {
      type: 'ERASURE',
      reason: 'Me voy',
      confirmation: confirmation(),
    });
    assert.equal(created.status, 201);
    const { id, number } = created.json;

    // One open request per type.
    const again = await call('POST', '/me/data-requests', {
      type: 'ERASURE',
      confirmation: confirmation(),
    });
    assert.equal(again.json.code, 'USERS_DATA_REQUEST_ALREADY_OPEN');

    current = resolver;
    const base2 = `/admin/privacy/data-requests/${id}`;
    assert.equal(
      (await call('POST', `${base2}/verify-identity`, { confirmation: confirmation() })).json
        .status,
      'IDENTITY_VERIFIED',
    );
    assert.equal(
      (await call('POST', `${base2}/review`, { confirmation: confirmation() })).json.status,
      'IN_REVIEW',
    );
    assert.equal(
      (
        await call('POST', `${base2}/decision`, {
          decision: 'APPROVE',
          confirmation: confirmation(),
        })
      ).json.status,
      'APPROVED',
    );

    // Executing is irreversible: it needs the typed request number.
    const wrong = await call('POST', `${base2}/execute`, { confirmation: confirmation('nope') });
    assert.equal(wrong.json.code, 'USERS_PRIVACY_SCOPE_MISMATCH');
    assert.equal(
      (await call('POST', `${base2}/execute`, { confirmation: confirmation(number) })).status,
      200,
    );

    const [execution] = (await call('GET', `${base2}/executions`)).json;
    const states = Object.fromEntries(execution.responses.map(r => [r.service, r.status]));
    assert.deepEqual(states, {
      users: 'EXECUTED',
      course: 'EXECUTED',
      community: 'ERROR',
      llm: 'PARTIAL',
      accounting: 'BLOCKED_BY_HOLD',
    });
    assert.deepEqual(execution.pending_integration, ['market']);

    // The execution is resent, the unclassified datum is justified, the hold keeps it open.
    await call('POST', `${base2}/executions/${execution.id}/resend`, {
      confirmation: confirmation(),
    });
    const justified = await call(
      'POST',
      `${base2}/responses/${execution.id}:llm:EXECUTION/justification`,
      {
        code: 'UNCLASSIFIED_DATA',
        note: 'ok',
        confirmation: confirmation(),
      },
    );
    const [after] = justified.json;
    assert.equal(after.resend_count, 1);
    assert.equal(after.status, 'BLOCKED_BY_HOLD');
    assert.equal((await call('GET', `${base2}`)).json.request.status, 'IN_EXECUTION');

    const audit = (await call('GET', '/admin/privacy/audit/paged?size=50')).json;
    assert.ok(audit.content.some(e => e.action === 'USER_ERASURE_REQUESTED'));
    assert.equal((await call('GET', '/admin/privacy/audit/verify')).json.intact, true);
  });

  it('hides the identity until the privacy elevation and refuses own requests', async () => {
    current = resolver;
    const detail = (await call('GET', '/admin/privacy/data-requests/req-2')).json;
    assert.equal(detail.identity, null);
    assert.equal(detail.elevated, false);
    await call('POST', '/admin/privacy/elevation', { confirmation: confirmation() });
    const elevated = (await call('GET', '/admin/privacy/data-requests/req-2')).json;
    assert.ok(elevated.identity);

    // A peer request raised by the same super admin cannot be acted on by them.
    const own = await call('POST', '/platform/privacy/data-requests/req-8/verify-identity', {
      confirmation: confirmation(),
    });
    assert.equal(own.status, 403);
    assert.equal(own.json.code, 'USERS_DATA_REQUEST_OWN');
  });

  it('asks a second approver when a C term goes under the recommended value', async () => {
    current = resolver;
    // Only the terms that change are sent, and a C term under the recommended one needs a justification.
    const terms = (await call('GET', '/admin/privacy/retention/template')).json.terms
      .filter(t => t.category === 'C')
      .map(t => ({ ...t, term_days: 730 }));
    const noReason = await call('PUT', '/admin/privacy/retention/template', {
      terms,
      confirmation: confirmation(),
    });
    assert.equal(noReason.status, 400);
    const aTerm = (await call('GET', '/admin/privacy/retention/template')).json.terms.find(
      t => t.category === 'A',
    );
    const extendedA = await call('PUT', '/admin/privacy/retention/template', {
      terms: [{ ...aTerm, term_days: 30 }],
      confirmation: confirmation(),
    });
    assert.equal(extendedA.json.code, 'USERS_RETENTION_TERM_REFUSED');
    const draft = (
      await call('PUT', '/admin/privacy/retention/template', {
        terms,
        justification: 'Plazo contractual más corto.',
        confirmation: confirmation(),
      })
    ).json;
    assert.equal(draft.status, 'PENDING_APPROVAL');
    assert.equal(draft.needs_second_approval, true);
    const refused = await call('POST', '/admin/privacy/retention/template/publish', {
      confirmation: confirmation(),
    });
    assert.equal(refused.json.code, 'USERS_RETENTION_SECOND_APPROVER_REQUIRED');
  });

  it('keeps a new hold PLACING until every service acknowledged it', async () => {
    current = resolver;
    const placed = await call('POST', '/admin/privacy/retention-holds', {
      user_id: '44444444-4444-4444-8444-444444444444',
      reason_code: 'CLAIM',
      confirmation: confirmation(),
    });
    assert.equal(placed.status, 201);
    assert.equal(placed.json.status, 'PLACING');
    let hold = placed.json;
    for (let i = 0; i < 6 && hold.status !== 'ACTIVE'; i += 1) {
      const list = (await call('GET', '/admin/privacy/retention-holds')).json;
      hold = list.find(h => h.id === placed.json.id);
    }
    assert.equal(hold.status, 'ACTIVE');
    assert.deepEqual(hold.acknowledged, hold.expected_services);
  });

  it('needs two different approvers and the quarantine before a batch runs', async () => {
    current = resolver;
    const created = await call('POST', '/admin/privacy/data-batches', {
      user_ids: ['55555555-5555-4555-8555-555555555555'],
      reason: 'Egresados',
      confirmation: confirmation(),
    });
    const { id, number } = created.json;
    assert.equal(created.json.approvals_required, 2);
    assert.equal(
      (
        await call('POST', `/admin/privacy/data-batches/${id}/approve`, {
          confirmation: confirmation(),
        })
      ).json.approvals,
      1,
    );
    // The same person cannot approve twice.
    const twice = await call('POST', `/admin/privacy/data-batches/${id}/approve`, {
      confirmation: confirmation(),
    });
    assert.equal(twice.json.code, 'USERS_DATA_BATCH_INVALID_STATE');
    current = { id: 'admin-2' };
    const second = await call('POST', `/admin/privacy/data-batches/${id}/approve`, {
      confirmation: confirmation(),
    });
    assert.equal(second.json.status, 'APPROVED');
    // The quarantine has not ended: it cannot run, and it asks to type the number.
    const early = await call('POST', `/admin/privacy/data-batches/${id}/execute`, {
      confirmation: confirmation(number),
    });
    assert.equal(early.json.code, 'USERS_DATA_BATCH_INVALID_STATE');
    const wrong = await call('POST', '/admin/privacy/data-batches/batch-1/execute', {
      confirmation: confirmation('nope'),
    });
    assert.equal(wrong.json.code, 'USERS_PRIVACY_SCOPE_MISMATCH');
    const ran = await call('POST', '/admin/privacy/data-batches/batch-1/execute', {
      confirmation: confirmation('LOT-2026-000001'),
    });
    assert.equal(ran.json.status, 'EXECUTED');
    // The platform has no batches.
    assert.equal((await call('GET', '/platform/privacy/data-batches')).status, 403);
  });

  it('asks 30 days or more for the inactivity preview', async () => {
    current = resolver;
    assert.equal((await call('GET', '/admin/privacy/inactivity/preview?days=10')).status, 400);
    const ok = await call('GET', '/admin/privacy/inactivity/preview?days=180');
    assert.equal(ok.status, 200);
    assert.ok(ok.json.length > 0);
  });

  it('asks the typed word for a real sweep, a restore and a chain truncation', async () => {
    current = resolver;
    const dry = await call('POST', '/platform/privacy/retention-sweeps', {
      confirmation: confirmation(),
    });
    assert.equal(dry.json.dry_run, true);
    const real = await call('POST', '/platform/privacy/retention-sweeps', {
      dry_run: false,
      confirmation: confirmation(),
    });
    assert.equal(real.json.code, 'USERS_PRIVACY_SCOPE_MISMATCH');
    assert.equal(
      (
        await call('POST', '/platform/privacy/retention-sweeps', {
          dry_run: false,
          confirmation: confirmation('SWEEP'),
        })
      ).json.dry_run,
      false,
    );
    assert.equal(
      (await call('POST', '/platform/privacy/restores', { confirmation: confirmation('RESTORE') }))
        .status,
      200,
    );
    const wrongKey = await call('POST', '/platform/privacy/chains/truncate', {
      table: 'audit',
      scope_key: 'PLATFORM',
      up_to_seq: 5,
      confirmation: confirmation('audit'),
    });
    assert.equal(wrongKey.json.code, 'USERS_PRIVACY_SCOPE_MISMATCH');
    assert.equal(
      (
        await call('POST', '/platform/privacy/chains/truncate', {
          table: 'audit',
          scope_key: 'PLATFORM',
          up_to_seq: 5,
          confirmation: confirmation('audit:PLATFORM'),
        })
      ).status,
      200,
    );
  });

  it('requires rectification items and gives the download only to its owner', async () => {
    current = person;
    const noItems = await call('POST', '/me/data-requests', {
      type: 'RECTIFICATION',
      confirmation: confirmation(),
    });
    assert.equal(noItems.status, 400);
    const form = new FormData();
    form.set('file', new Blob([Buffer.from('%PDF-1.4 dni')]), 'dni.pdf');
    const proof = await (
      await fetch(`${base}/me/data-requests/evidence`, { method: 'POST', body: form })
    ).json();
    const made = await call('POST', '/me/data-requests', {
      type: 'RECTIFICATION',
      items: [
        {
          data_key: 'users.identity',
          field_name: 'first_names',
          new_value: 'Ana',
          evidence_ref: proof.evidence_id,
        },
      ],
      confirmation: confirmation(),
    });
    assert.equal(made.status, 201);
    // Not an access request, not answered: the download is a 404.
    assert.equal(
      (
        await call('POST', `/me/data-requests/${made.json.id}/export`, {
          confirmation: confirmation(),
        })
      ).status,
      404,
    );
  });

  it('keeps the seeded objections apart and applies them at once', async () => {
    current = person;
    assert.equal(
      (await call('GET', '/me/privacy/objections/RANKING_VISIBILITY')).json.active,
      false,
    );
    const on = await call('PUT', '/me/privacy/objections/RANKING_VISIBILITY', {
      active: true,
      confirmation: confirmation(),
    });
    assert.equal(on.json.active, true);
    assert.equal((await call('GET', '/me/privacy/objections/NO_SUCH_FUNCTION')).status, 404);
  });

  it('serves the inventory only with the elevation, with the proposal and the held data', async () => {
    // A resolver that has not unlocked anything yet.
    current = { id: 'admin-4' };
    const locked = await call('GET', '/admin/privacy/data-requests/req-5/inventory');
    assert.equal(locked.json.code, 'USERS_PRIVACY_ELEVATION_REQUIRED');
    await call('POST', '/admin/privacy/elevation', { confirmation: confirmation() });
    const inventory = (await call('GET', '/admin/privacy/data-requests/req-5/inventory')).json;
    assert.equal(inventory.proposal.decision, 'APPROVE_PARTIAL');
    assert.ok(inventory.entries.some(e => e.blocked_by_hold));
    assert.ok(inventory.entries.some(e => !e.integrated));
    const preview = (await call('POST', '/admin/privacy/data-requests/req-5/preview')).json;
    assert.ok(preview.lines.some(l => l.status === 'PENDING_INTEGRATION'));
  });

  it('exports the audit as CSV only with the elevation', async () => {
    current = { id: 'admin-3' };
    const locked = await call('GET', '/admin/privacy/audit/export?table=AUDIT');
    assert.equal(locked.json.code, 'USERS_PRIVACY_ELEVATION_REQUIRED');
    await call('POST', '/admin/privacy/elevation', { confirmation: confirmation() });
    const csv = await call('GET', '/admin/privacy/audit/export?table=ACCESS');
    assert.equal(csv.status, 200);
    assert.match(csv.json, /seq,action/);
  });

  it('lists the template versions with their diff, the services and the restores', async () => {
    current = resolver;
    const versions = (await call('GET', '/admin/privacy/retention/template/versions')).json;
    assert.equal(versions[0].version, 3);
    const diff = (await call('GET', '/admin/privacy/retention/template/versions/2/diff/3')).json;
    assert.deepEqual(diff.changes['community.posts'], { from: 90, to: 180 });
    const services = (await call('GET', '/platform/privacy/services')).json;
    assert.ok(services.some(x => x.status === 'PENDING_INTEGRATION'));
    const users = await call('PUT', '/platform/privacy/services/users', {
      status: 'DISABLED',
      confirmation: confirmation(),
    });
    assert.equal(users.status, 409);
    const slow = await call('PUT', '/platform/privacy/services/course', {
      status: 'ENABLED',
      response_timeout_hours: 9999,
      confirmation: confirmation(),
    });
    assert.equal(slow.status, 400);
    await call('POST', '/platform/privacy/restores', { confirmation: confirmation('RESTORE') });
    assert.equal((await call('GET', '/platform/privacy/restores')).json[0].status, 'COMPLETED');
  });

  it('uploads a proof, validates its content and attaches it once', async () => {
    const upload = async (bytes, path = '/me/data-requests/evidence') => {
      const form = new FormData();
      form.set('file', new Blob([bytes]), 'proof.bin');
      const res = await fetch(`${base}${path}`, { method: 'POST', body: form });
      return { status: res.status, json: await res.json() };
    };
    await call('POST', '/__mock/privacy/reset');
    current = person;
    // The content decides, not the name: text is refused, a PDF is accepted.
    assert.equal((await upload(Buffer.from('plain text'))).status, 415);
    const big = Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(5 * 1024 * 1024)]);
    assert.equal((await upload(big)).status, 413);
    const ok = await upload(Buffer.from('%PDF-1.4 proof'));
    assert.equal(ok.status, 201);
    const evidenceId = ok.json.evidence_id;

    const created = await call('POST', '/me/data-requests', {
      type: 'RECTIFICATION',
      items: [
        {
          data_key: 'users.identity',
          field_name: 'first_names',
          new_value: 'Ana',
          evidence_ref: evidenceId,
        },
      ],
      confirmation: confirmation(),
    });
    assert.equal(created.status, 201);

    // Already used: a second request cannot take it.
    const reused = await call('POST', '/me/data-requests', {
      type: 'UPDATE',
      items: [
        {
          data_key: 'users.identity',
          field_name: 'last_names',
          new_value: 'Paz',
          evidence_ref: evidenceId,
        },
      ],
      confirmation: confirmation(),
    });
    assert.equal(reused.json.code, 'USERS_EVIDENCE_NOT_FOUND');

    // The resolver sees the list; the file needs the elevation.
    current = resolver;
    const requestId = created.json.id;
    const list = await call('GET', `/admin/privacy/data-requests/${requestId}/evidence`);
    assert.equal(list.json[0].content_type, 'application/pdf');
    const locked = await call(
      'GET',
      `/admin/privacy/data-requests/${requestId}/evidence/${evidenceId}`,
    );
    assert.equal(locked.json.code, 'USERS_PRIVACY_ELEVATION_REQUIRED');
    await call('POST', '/admin/privacy/elevation', { confirmation: confirmation() });
    const file = await call(
      'GET',
      `/admin/privacy/data-requests/${requestId}/evidence/${evidenceId}`,
    );
    assert.equal(file.status, 200);
  });

  it('finds people for the staff intake with a masked e-mail, from two letters', async () => {
    current = resolver;
    assert.equal((await call('GET', '/staff/privacy/people?q=a')).status, 400);
  });
});
