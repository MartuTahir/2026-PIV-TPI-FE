import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import {
  EVIDENCE_DEFAULT_LIMIT,
  EVIDENCE_MAX_LIMIT,
  EvidencePanelService,
  evidenceSummaryEndpoint,
  evidenceTimelineEndpoint,
} from './evidence-panel.service';

/** A minimal summary body, snake_case as the backend sends it. */
const summaryBody = {
  attempt_id: 'intento-1',
  sessions: [],
  chain_verdict: 'OK',
  gaps: [],
  flags: [],
  capturers: [],
  confidence_counts: { ATTESTED: 1 },
  anchors: [],
};

/**
 * Contract of the evidence read service: the two endpoints of CON-200, the
 * snake_case wire (the backend travels snake_case, the code keeps camelCase),
 * the limit clamping and the disabled-until-selected behaviour.
 *
 * Registers the REAL case-converter interceptor, so it fails if the conversion
 * is dropped from the TestBed: it proves the conversion, not a camelCase mock.
 */
describe('EvidencePanelService', () => {
  let http: HttpTestingController;
  let service: EvidencePanelService;

  /** Lets the httpResource settle after a flush, as the repo does. */
  const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

  /**
   * Selects an attempt and flushes the summary read it triggers, so the
   * timeline assertions below are not disturbed by an open summary request.
   */
  const selectAttempt = (): void => {
    service.select('intento-1');
    TestBed.tick();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(summaryBody);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(EvidencePanelService);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('builds the summary endpoint from the attempt id', () => {
    expect(evidenceSummaryEndpoint('intento-1')).toBe(
      '/practical-challenge/assessment/attempts/intento-1/evidence/summary',
    );
  });

  it('builds the timeline endpoint from the attempt id', () => {
    expect(evidenceTimelineEndpoint('intento-1')).toBe(
      '/practical-challenge/assessment/attempts/intento-1/evidence/timeline',
    );
  });

  it('does not read the summary until an attempt is selected', () => {
    expect(service.summaryValue).toBeUndefined();
    http.expectNone(req => req.url.includes('/evidence/summary'));
  });

  it('reads the summary in camelCase from a snake_case body', async () => {
    service.select('intento-1');
    TestBed.tick();

    const request = http.expectOne(
      '/api/practical-challenge/assessment/attempts/intento-1/evidence/summary',
    );
    expect(request.request.method).toBe('GET');
    request.flush(summaryBody);

    await settle();

    expect(service.summaryValue?.chainVerdict).toBe('OK');
    expect(service.summaryValue?.attemptId).toBe('intento-1');
  });

  it('reads the timeline page in camelCase from a snake_case body', async () => {
    selectAttempt();
    service.setTimelineQuery({ limit: 10 });
    TestBed.tick();

    const request = http.expectOne(req =>
      req.url.endsWith('/assessment/attempts/intento-1/evidence/timeline'),
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      items: [
        {
          event_id: 'evt-1',
          session_id: 's-1',
          type: 'FILE_CHANGED',
          server_ts: '2026-01-01T00:00:00Z',
          client_ts: null,
          confidence: 'ATTESTED',
          confidence_explanation: 'observed',
          confidence_references: [],
          source: 'SERVER',
          summary: 'changed',
          payload_available: true,
          payload_erased: false,
          flag_codes: [],
        },
      ],
      next_cursor: 'cursor-1',
    });

    await settle();

    expect(service.timelinePageValue?.items[0]?.eventId).toBe('evt-1');
    expect(service.timelinePageValue?.items[0]?.payloadAvailable).toBe(true);
    expect(service.timelinePageValue?.nextCursor).toBe('cursor-1');
  });

  it('clamps the requested limit to the backend maximum', () => {
    selectAttempt();
    service.setTimelineQuery({ limit: 9999 });
    TestBed.tick();

    const request = http.expectOne(req =>
      req.url.endsWith('/assessment/attempts/intento-1/evidence/timeline'),
    );

    expect(request.request.params.get('limit')).toBe(String(EVIDENCE_MAX_LIMIT));
    request.flush({ items: [], next_cursor: null });
  });

  it('applies the default limit when none is asked', () => {
    selectAttempt();
    service.setTimelineQuery({});
    TestBed.tick();

    const request = http.expectOne(req =>
      req.url.endsWith('/assessment/attempts/intento-1/evidence/timeline'),
    );

    expect(request.request.params.get('limit')).toBe(String(EVIDENCE_DEFAULT_LIMIT));
    request.flush({ items: [], next_cursor: null });
  });

  it('drops the cursor and filters when they are absent', () => {
    selectAttempt();
    service.setTimelineQuery({ limit: 10, type: null, confidence: null, cursor: null });
    TestBed.tick();

    const request = http.expectOne(req =>
      req.url.endsWith('/assessment/attempts/intento-1/evidence/timeline'),
    );

    expect(request.request.params.has('cursor')).toBe(false);
    expect(request.request.params.has('type')).toBe(false);
    expect(request.request.params.has('confidence')).toBe(false);
    request.flush({ items: [], next_cursor: null });
  });

  it('sends the cursor and both filters when present', () => {
    selectAttempt();
    service.setTimelineQuery({
      limit: 10,
      cursor: 'cursor-1',
      type: 'FILE_CHANGED',
      confidence: 'ATTESTED',
    });
    TestBed.tick();

    const request = http.expectOne(req =>
      req.url.endsWith('/assessment/attempts/intento-1/evidence/timeline'),
    );

    expect(request.request.params.get('cursor')).toBe('cursor-1');
    expect(request.request.params.get('type')).toBe('FILE_CHANGED');
    expect(request.request.params.get('confidence')).toBe('ATTESTED');
    request.flush({ items: [], next_cursor: null });
  });

  it('stops reading the timeline once the query is cleared', () => {
    selectAttempt();
    service.setTimelineQuery({ limit: 10 });
    TestBed.tick();
    http
      .expectOne(req => req.url.endsWith('/evidence/timeline'))
      .flush({
        items: [],
        next_cursor: null,
      });

    service.clearTimelineQuery();
    TestBed.tick();

    http.expectNone(req => req.url.endsWith('/evidence/timeline'));
  });

  it('exposes the summary error when the read fails', async () => {
    service.select('intento-1');
    TestBed.tick();

    const request = http.expectOne(req => req.url.endsWith('/evidence/summary'));
    request.flush(
      { type: 'https://tpi.utn.frc/errors/attempt-not-found', status: 404, detail: 'gone' },
      { status: 404, statusText: 'Not Found' },
    );

    await settle();

    expect(service.summaryError).toBeDefined();
  });
});
