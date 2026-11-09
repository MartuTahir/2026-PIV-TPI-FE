import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';

import { PrivacyConsoleApi } from './privacy-console.api';
import { PrivacyApi } from './privacy.api';

const confirmation = { password: 'secret', twoFactorCode: '123456', typedScope: 'DR-2026-000101' };

describe('privacy API wire', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a request in snake_case, with the confirmation, and keeps the call quiet', () => {
    let number = '';
    TestBed.inject(PrivacyApi)
      .create({
        type: 'ERASURE',
        requesterType: 'SELF',
        scopeDataKeys: ['users.profile'],
        reason: 'Me voy',
        responseChannel: 'SCREEN',
        confirmation: { password: 'secret', twoFactorCode: '123456' },
      })
      .subscribe(request => (number = request.number));

    const req = http.expectOne('/api/users/me/data-requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(req.request.body).toEqual({
      type: 'ERASURE',
      requester_type: 'SELF',
      scope_data_keys: ['users.profile'],
      reason: 'Me voy',
      response_channel: 'SCREEN',
      confirmation: { password: 'secret', two_factor_code: '123456' },
    });
    req.flush({
      id: 'r1',
      number: 'DR-2026-000101',
      status: 'RECEIVED',
      created_at: '2026-11-08T10:00:00Z',
    });
    expect(number).toBe('DR-2026-000101');
  });

  it('reads the paged list in camelCase and asks for the page', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      TestBed.inject(PrivacyApi).myRequestsResource(() => ({ page: 1, size: 8 })),
    );
    TestBed.tick();

    const req = http.expectOne(r => r.url === '/api/users/me/data-requests/paged');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('8');
    req.flush({
      content: [
        {
          id: 'r1',
          number: 'DR-1',
          type: 'ACCESS',
          status: 'IN_REVIEW',
          due_at: '2026-11-18T00:00:00Z',
          created_at: 'x',
        },
      ],
      page: 1,
      size: 8,
      total_elements: 9,
      total_pages: 2,
    });

    await vi.waitFor(() => {
      TestBed.tick();
      expect(resource.value()?.totalElements).toBe(9);
    });
    expect(resource.value()?.content[0].dueAt).toBe('2026-11-18T00:00:00Z');
  });

  it('withdraws a request only through the person endpoint', () => {
    TestBed.inject(PrivacyApi).cancel('r1', confirmation).subscribe();
    const req = http.expectOne('/api/users/me/data-requests/r1/cancel');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as { confirmation: unknown }).confirmation).toEqual({
      password: 'secret',
      two_factor_code: '123456',
      typed_scope: 'DR-2026-000101',
    });
    req.flush({ id: 'r1' });
  });

  it('reads the public terms of an organization without waiting for a session', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      TestBed.inject(PrivacyApi).publicTermsResource(() => 'utn-frc'),
    );
    TestBed.tick();
    const req = http.expectOne('/api/users/public/organizations/utn-frc/retention-terms');
    req.flush({
      organization_slug: 'utn-frc',
      profile: { data_contact: 'datos@frc.utn.edu.ar' },
      terms: [],
    });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(resource.value()?.profile.dataContact).toBe('datos@frc.utn.edu.ar');
    });
  });

  it('does not ask for the public terms while the organization is unknown', () => {
    TestBed.runInInjectionContext(() => TestBed.inject(PrivacyApi).publicTermsResource(() => null));
    TestBed.tick();
    http.expectNone(r => r.url.includes('retention-terms'));
  });
});

describe('privacy console API', () => {
  let http: HttpTestingController;
  let api: PrivacyConsoleApi;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(PrivacyConsoleApi);
  });

  afterEach(() => http.verify());

  it('uses the organization endpoints for the back office and the platform ones for the console', () => {
    api.act('admin', 'r1', 'verify-identity', confirmation).subscribe();
    http.expectOne('/api/users/admin/privacy/data-requests/r1/verify-identity').flush({});
    api.act('platform', 'r1', 'review', confirmation).subscribe();
    http.expectOne('/api/users/platform/privacy/data-requests/r1/review').flush({});
  });

  it('sends a decision with its norm and the strong confirmation', () => {
    api
      .decide('admin', 'r1', {
        decision: 'REJECT',
        norm: 'LEY_25326_ART_17',
        justification: 'texto',
        confirmation,
      })
      .subscribe();
    const req = http.expectOne('/api/users/admin/privacy/data-requests/r1/decision');
    expect(req.request.body).toEqual({
      decision: 'REJECT',
      norm: 'LEY_25326_ART_17',
      justification: 'texto',
      confirmation: {
        password: 'secret',
        two_factor_code: '123456',
        typed_scope: 'DR-2026-000101',
      },
    });
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({});
  });

  it('asks the status filter only when there is one', () => {
    TestBed.runInInjectionContext(() =>
      api.inboxResource(
        () => 'admin',
        () => ({ page: 0, size: 8 }),
      ),
    );
    TestBed.tick();
    const req = http.expectOne(r => r.url === '/api/users/admin/privacy/data-requests/paged');
    expect(req.request.params.has('status')).toBe(false);
    req.flush({ content: [], page: 0, size: 8, total_elements: 0, total_pages: 0 });
  });

  it('places a hold, answers a hold request and builds a batch with the contract bodies', () => {
    api
      .placeHold(
        'admin',
        { userId: 'u-1', reasonCode: 'CLAIM', justification: 'texto' },
        confirmation,
      )
      .subscribe();
    const hold = http.expectOne('/api/users/admin/privacy/retention-holds');
    expect(hold.request.body).toMatchObject({
      user_id: 'u-1',
      reason_code: 'CLAIM',
      justification: 'texto',
    });
    hold.flush({
      id: 'h1',
      status: 'PLACING',
      expected_services: ['users', 'course'],
      acknowledged: ['users'],
    });

    api.decideHoldRequest('platform', 'hr-1', true, confirmation).subscribe();
    http.expectOne('/api/users/platform/privacy/retention-hold-requests/hr-1/accept').flush({});
    api.decideHoldRequest('platform', 'hr-1', false, confirmation).subscribe();
    http.expectOne('/api/users/platform/privacy/retention-hold-requests/hr-1/reject').flush({});

    api.createBatch({ userIds: ['u-1', 'u-2'], reason: 'Egresados' }, confirmation).subscribe();
    const batch = http.expectOne('/api/users/admin/privacy/data-batches');
    expect(batch.request.body).toMatchObject({ user_ids: ['u-1', 'u-2'], reason: 'Egresados' });
    batch.flush({ id: 'b1', number: 'LOT-1', approvals: 0, approvals_required: 2, members: [] });
  });

  it('reads the inactivity preview only for a number of days and sends sweeps in snake_case', () => {
    TestBed.runInInjectionContext(() => api.inactivePreviewResource(() => null));
    TestBed.tick();
    http.expectNone(r => r.url.includes('inactivity'));

    api.sweep(false, confirmation).subscribe();
    const sweep = http.expectOne('/api/users/platform/privacy/retention-sweeps');
    expect(sweep.request.body).toMatchObject({ dry_run: false });
    sweep.flush({ dry_run: false, counts: {} });

    api
      .truncateChain({ table: 'audit', scopeKey: 'PLATFORM', upToSeq: 9 }, confirmation)
      .subscribe();
    const truncate = http.expectOne('/api/users/platform/privacy/chains/truncate');
    expect(truncate.request.body).toMatchObject({
      table: 'audit',
      scope_key: 'PLATFORM',
      up_to_seq: 9,
    });
    truncate.flush({ removed: 2 });
  });

  it('reads the executions and acts on one of them with the contract bodies', () => {
    TestBed.runInInjectionContext(() =>
      api.executionsResource(
        () => 'admin',
        () => 'r1',
      ),
    );
    TestBed.tick();
    http.expectOne('/api/users/admin/privacy/data-requests/r1/executions').flush([]);

    api.resend('admin', 'r1', 'e1', confirmation).subscribe();
    http.expectOne('/api/users/admin/privacy/data-requests/r1/executions/e1/resend').flush([]);

    api
      .justify(
        'admin',
        'r1',
        'e1:llm:EXECUTION',
        { code: 'UNCLASSIFIED_DATA', note: 'ok' },
        confirmation,
      )
      .subscribe();
    const justification = http.expectOne(
      '/api/users/admin/privacy/data-requests/r1/responses/e1%3Allm%3AEXECUTION/justification',
    );
    expect(justification.request.body).toMatchObject({ code: 'UNCLASSIFIED_DATA', note: 'ok' });
    justification.flush([]);

    api.recordStep('admin', 'r1', 'delivery', 'Entregado en mano', confirmation).subscribe();
    const delivery = http.expectOne('/api/users/admin/privacy/data-requests/r1/delivery');
    expect(delivery.request.body).toMatchObject({ note: 'Entregado en mano' });
    delivery.flush(null, { status: 204, statusText: 'No Content' });

    api.markInformed('admin', 'r1', confirmation).subscribe();
    http
      .expectOne('/api/users/admin/privacy/data-requests/r1/informed')
      .flush({ status: 'INFORMED' });
  });

  it('asks the inventory only for a request and the preview with a POST that changes nothing', () => {
    TestBed.runInInjectionContext(() =>
      api.inventoryResource(
        () => 'admin',
        () => null,
      ),
    );
    TestBed.tick();
    http.expectNone(r => r.url.includes('inventory'));

    api.preview('platform', 'r1').subscribe();
    const preview = http.expectOne('/api/users/platform/privacy/data-requests/r1/preview');
    expect(preview.request.method).toBe('POST');
    preview.flush({ request_id: 'r1', lines: [] });
  });

  it('exports one chain as CSV with a GET and the table as a parameter', () => {
    api.exportAudit('admin', 'ACCESS').subscribe();
    const req = http.expectOne(r => r.url === '/api/users/admin/privacy/audit/export');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('table')).toBe('ACCESS');
    req.flush(new Blob(['seq,action']));
  });

  it('reads the versions of the template and the diff between two of them', () => {
    TestBed.runInInjectionContext(() => {
      api.templateVersionsResource(() => 'admin');
      api.templateDiffResource(
        () => 'admin',
        () => ({ from: 2, to: 3 }),
      );
    });
    TestBed.tick();
    http.expectOne('/api/users/admin/privacy/retention/template/versions').flush([]);
    http
      .expectOne('/api/users/admin/privacy/retention/template/versions/2/diff/3')
      .flush({ from: 2, to: 3, changes: {} });
  });

  it('edits an expected service of the platform and lists the restores', () => {
    api
      .setService('course', { status: 'ENABLED', responseTimeoutHours: 48 }, confirmation)
      .subscribe();
    const put = http.expectOne('/api/users/platform/privacy/services/course');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toMatchObject({ status: 'ENABLED', response_timeout_hours: 48 });
    put.flush({ service: 'course', status: 'ENABLED', flows: [] });

    TestBed.runInInjectionContext(() => api.restoresResource());
    TestBed.tick();
    http.expectOne('/api/users/platform/privacy/restores').flush([]);
  });

  it('never sends an organization header from the platform console', () => {
    api.elevate('platform', confirmation).subscribe();
    const req = http.expectOne('/api/users/platform/privacy/elevation');
    expect(req.request.headers.has('X-Organization-Id')).toBe(false);
    req.flush({ expires_at: '2026-11-10T12:10:00Z' });
  });
});
