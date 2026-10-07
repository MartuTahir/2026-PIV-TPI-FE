import {
  HttpResourceRef,
  HttpResourceRequest,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { AuditQuery, EMPTY_AUDIT_FILTERS } from './admin-audit.models';
import {
  AdminAuditService,
  AUDIT_URL,
  buildAuditRequest,
  toIsoInstant,
} from './admin-audit.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('AdminAuditService', () => {
  let httpService: HttpGenericServiceStub;
  let service: AdminAuditService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(AdminAuditService);
  });

  it('auditResource_noFilters_queriesFirstPageOfTheAuditEndpoint', () => {
    // GIVEN
    const query: AuditQuery = { filters: EMPTY_AUDIT_FILTERS, offset: 0 };

    // WHEN
    service.auditResource(() => query);

    // THEN
    expect(httpService.capturedRequestFns[0]()).toEqual({
      url: '/backoffice/audit',
      params: { limit: 20, offset: 0 },
    });
  });

  it('auditResource_queryChanges_requestReflectsCurrentFiltersAndOffset', () => {
    // GIVEN
    const query = signal<AuditQuery>({ filters: EMPTY_AUDIT_FILTERS, offset: 0 });
    service.auditResource(() => query());

    // WHEN
    query.set({ filters: { ...EMPTY_AUDIT_FILTERS, eventType: 'PARAMETER_CHANGED' }, offset: 40 });

    // THEN
    expect(httpService.capturedRequestFns[0]()).toEqual({
      url: AUDIT_URL,
      params: { limit: 20, offset: 40, eventType: 'PARAMETER_CHANGED' },
    });
  });
});

describe('AdminAuditService with the real HttpGenericService', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('auditResource_realHttpClient_requestsTheGatewayRouteUnderApi', () => {
    // GIVEN
    const service = TestBed.inject(AdminAuditService);
    const query: AuditQuery = { filters: EMPTY_AUDIT_FILTERS, offset: 0 };

    // WHEN
    TestBed.runInInjectionContext(() => service.auditResource(() => query));
    TestBed.tick();

    // THEN
    const request = httpTesting.expectOne(candidate => candidate.url === '/api/backoffice/audit');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('limit')).toBe('20');
    expect(request.request.params.get('offset')).toBe('0');
    request.flush({ items: [], total: 0, nextOffset: null });
  });
});

describe('buildAuditRequest', () => {
  it('buildAuditRequest_allFilters_sendsTrimmedTextAndUtcInstants', () => {
    // GIVEN
    const filters = {
      resource: ' PAR-13 ',
      actorId: 'usr-admin-1',
      eventType: 'PARAMETER_CHANGED',
      from: '2026-09-26T00:00',
      to: '2026-09-27T23:59',
    };

    // WHEN
    const request = buildAuditRequest({ filters, offset: 20 });

    // THEN
    expect(request).toEqual({
      url: AUDIT_URL,
      params: {
        limit: 20,
        offset: 20,
        resource: 'PAR-13',
        actorId: 'usr-admin-1',
        eventType: 'PARAMETER_CHANGED',
        from: new Date('2026-09-26T00:00').toISOString(),
        to: new Date('2026-09-27T23:59:59.999').toISOString(),
      },
    });
  });

  it('buildAuditRequest_fromAndToInSameMinute_coversTheWholeMinute', () => {
    // GIVEN
    const filters = { ...EMPTY_AUDIT_FILTERS, from: '2026-09-27T10:15', to: '2026-09-27T10:15' };

    // WHEN
    const request = buildAuditRequest({ filters, offset: 0 });

    // THEN
    expect(request.params).toEqual({
      limit: 20,
      offset: 0,
      from: new Date('2026-09-27T10:15:00.000').toISOString(),
      to: new Date('2026-09-27T10:15:59.999').toISOString(),
    });
  });

  it('buildAuditRequest_blankFilters_omitsThem', () => {
    // GIVEN
    const filters = { resource: '   ', actorId: '', eventType: '', from: '', to: '' };

    // WHEN
    const request = buildAuditRequest({ filters, offset: 0 });

    // THEN
    expect(request.params).toEqual({ limit: 20, offset: 0 });
  });

  it('buildAuditRequest_unparseableDate_omitsThatDate', () => {
    // GIVEN
    const filters = { ...EMPTY_AUDIT_FILTERS, from: 'not-a-date', to: '2026-09-27T10:00' };

    // WHEN
    const request = buildAuditRequest({ filters, offset: 0 });

    // THEN
    expect(request.params).toEqual({
      limit: 20,
      offset: 0,
      to: new Date('2026-09-27T10:00:59.999').toISOString(),
    });
  });
});

describe('toIsoInstant', () => {
  it('toIsoInstant_localDateTime_returnsIsoInstantInUtc', () => {
    // GIVEN
    const localDateTime = '2026-09-26T15:30';

    // WHEN
    const instant = toIsoInstant(localDateTime);

    // THEN
    expect(instant).toBe(new Date(localDateTime).toISOString());
    expect(instant?.endsWith('Z')).toBe(true);
  });

  it('toIsoInstant_endOfMinute_returnsLastMillisecondOfThatMinute', () => {
    // GIVEN
    const localDateTime = '2026-09-26T23:59';

    // WHEN
    const instant = toIsoInstant(localDateTime, true);

    // THEN
    expect(instant).toBe(new Date('2026-09-26T23:59:59.999').toISOString());
  });

  it('toIsoInstant_emptyOrInvalid_returnsNull', () => {
    // GIVEN / WHEN / THEN
    expect(toIsoInstant('')).toBeNull();
    expect(toIsoInstant('   ')).toBeNull();
    expect(toIsoInstant('2026-99-99T99:99')).toBeNull();
    expect(toIsoInstant('', true)).toBeNull();
  });
});

describe('AdminAuditService wire contract', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('auditResource_snakeCaseResponse_readsCamelCaseFields', async () => {
    // GIVEN
    const service = TestBed.inject(AdminAuditService);
    const query: AuditQuery = { filters: EMPTY_AUDIT_FILTERS, offset: 0 };
    const resource = TestBed.runInInjectionContext(() => service.auditResource(() => query));
    TestBed.tick();

    // WHEN
    httpTesting
      .expectOne(candidate => candidate.url === '/api/backoffice/audit')
      .flush({
        items: [
          {
            event_id: 'evt-1',
            event_type: 'PARAMETER_CHANGED',
            occurred_at: '2026-10-01T10:00:00Z',
            correlation_id: 'corr-1',
            actor_id: 'usr-admin-1',
            role: 'ADMIN',
            source: 'backoffice-service',
          },
        ],
        total: 1,
        next_offset: null,
      });
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()).toEqual({
      items: [
        {
          eventId: 'evt-1',
          eventType: 'PARAMETER_CHANGED',
          occurredAt: '2026-10-01T10:00:00Z',
          correlationId: 'corr-1',
          actorId: 'usr-admin-1',
          role: 'ADMIN',
          source: 'backoffice-service',
        },
      ],
      total: 1,
      nextOffset: null,
    });
  });

  // The audit `payload` is a free map written by the producer of the event. The interceptor
  // converts its keys too, and `resourceOf` reads `payload.targetKey`, so the table depends
  // on `target_key` arriving as `targetKey`.
  it('auditResource_payloadWithSnakeCaseKey_readsTheKeyAsCamelCase', async () => {
    // GIVEN
    const service = TestBed.inject(AdminAuditService);
    const query: AuditQuery = { filters: EMPTY_AUDIT_FILTERS, offset: 0 };
    const resource = TestBed.runInInjectionContext(() => service.auditResource(() => query));
    TestBed.tick();

    // WHEN
    httpTesting
      .expectOne(candidate => candidate.url === '/api/backoffice/audit')
      .flush({
        items: [
          {
            event_id: 'evt-2',
            event_type: 'PARAMETER_CHANGED',
            occurred_at: '2026-10-01T10:00:00Z',
            payload: { target_key: 'PAR-01' },
          },
        ],
        total: 1,
        next_offset: null,
      });
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()?.items?.[0].payload).toEqual({ targetKey: 'PAR-01' });
  });
});
