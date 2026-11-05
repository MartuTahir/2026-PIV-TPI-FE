import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../../../core/config/system-settings/system-settings.testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { GenericTimeChart } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { SKIP_ERROR_TOAST } from '../../../../../../core/http';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../../../core/services/token-store.service';
import { camelToSnake, transformKeys } from '../../../../../../core/utils/case-converter.util';
import { EVIDENCE_TELEMETRY_CONFIG } from '../../data-access/evidence-telemetry-query';
import { telemetryFixture } from '../../data-access/evidence-telemetry.testing';
import { EvidenceTelemetryChartsComponent } from '../../ui/evidence-telemetry-charts/evidence-telemetry-charts.component';
import { EvidenceTimeChartStub } from '../../ui/evidence-telemetry-charts/evidence-time-chart.testing';
import { EvidenceTelemetryComponent } from './evidence-telemetry.component';
import { isDisclosureOpen } from '../../../../../../testing/disclosure.testing';

const attemptId = '11111111-1111-4111-8111-111111111111';
const secondAttemptId = '22222222-2222-4222-8222-222222222222';
const body = (id = attemptId, active = true): Record<string, unknown> => ({
  attempt_id: id,
  sessions: [{ session_id: 'session', state: active ? 'ACTIVE' : 'ENDED' }],
  chain_verdict: 'OK',
  gaps: [],
  flags: [],
  capturers: [],
  anchors: [],
  confidence_counts: {},
});

describe('EvidenceTelemetryComponent authorization lifecycle', () => {
  let fixture: ComponentFixture<EvidenceTelemetryComponent>;
  let http: HttpTestingController;
  const actor = signal<string | null>('professor-a');
  const authenticated = signal(true);
  const claims = signal({ roles: ['PROFESSOR'] });
  const settle = async (flushTelemetry = true): Promise<void> => {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
    if (flushTelemetry) {
      for (const request of http.match(req => req.url.endsWith('/evidence/telemetry'))) {
        expect(request.request.params.get('from_ts')).toBe('2026-10-01T10:00:00Z');
        expect(request.request.params.get('to_ts')).toBe('2026-10-01T12:00:00Z');
        expect(request.request.params.get('bucket_seconds')).toBe('60');
        expect(request.request.params.has('fromTs')).toBe(false);
        // The charts show their own error state, and the 30 s refresh must not toast.
        expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
        request.flush(transformKeys(telemetryFixture(), camelToSnake) as Record<string, unknown>);
      }
      await new Promise(resolve => setTimeout(resolve));
      fixture.detectChanges();
    }
  };
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const create = (enabled = true): void => {
    TestBed.overrideComponent(EvidenceTelemetryChartsComponent, {
      remove: { imports: [GenericTimeChart] },
      add: { imports: [EvidenceTimeChartStub] },
    });
    TestBed.configureTestingModule({
      imports: [EvidenceTelemetryComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: SystemSettingsService, useValue: createSystemSettingsStub() },
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: { userId: actor, isAuthenticated: authenticated, claims },
        },
        {
          provide: EVIDENCE_TELEMETRY_CONFIG,
          useValue: { enabled },
        },
      ],
    });
    fixture = TestBed.createComponent(EvidenceTelemetryComponent);
    fixture.componentRef.setInput('attemptId', attemptId);
    fixture.componentRef.setInput('fromTs', '2026-10-01T10:00:00Z');
    fixture.componentRef.setInput('toTs', '2026-10-01T12:00:00Z');
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  };

  it('formats the range locally and round-trips local calendar input as a UTC instant', () => {
    create(false);
    const component = fixture.componentInstance;
    const format = TestBed.inject(RegionalFormatService);
    expect(component.rangeLabel()).toBe(
      `${format.dateTime('2026-10-01T10:00:00Z')} – ${format.dateTime('2026-10-01T12:00:00Z')}`,
    );
    component.setCalendar('from', '2026-10-01T09:15');
    expect(component.draftFrom()).toBe(new Date(2026, 9, 1, 9, 15).toISOString());
    expect(component.calendarFrom()).toBe('2026-10-01T09:15');
    component.setCalendar('from', '2026-02-30T09:15');
    expect(component.draftFrom()).toBe('');
  });

  it('composes the unified time picker with the local date and rejects invalid times', () => {
    create(false);
    const component = fixture.componentInstance;
    component.setCalendarPart('from', 'date', '2026-10-01');
    component.setCalendarPart('from', 'time', '09:17');
    expect(component.draftFrom()).toBe(new Date(2026, 9, 1, 9, 17).toISOString());
    component.setCalendarPart('from', 'time', '24:00');
    expect(component.draftFrom()).toBe('');
    component.applyRange();
    expect(component.calendarError('from', 'time')).not.toBe('');
    component.setCalendarPart('from', 'time', '');
    expect(component.draftFrom()).toBe('');
  });

  it('shows authorized whole-attempt signal counts rather than treating ordinary events as suspicious', async () => {
    create();
    const summaryRead = http.expectOne(req => req.url.endsWith('/summary'));
    expect(summaryRead.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    summaryRead.flush({
      ...body(),
      flags: [
        {
          code: 'PASTE_BURST_VS_AI',
          severity: 'REVIEW',
          evidence_event_ids: ['a', 'a', 'b'],
          detail: null,
        },
      ],
    });
    await settle();
    expect(fixture.componentInstance.reviewSignals()?.eventCount).toBe(2);
    const summary = root().querySelector('.telemetry-context-description')!.textContent;
    expect(summary).toContain('Eventos vinculados: 2');
    expect(summary).toContain('Pegado grande cercano a una respuesta de IA');
    expect(summary).toContain('no prueban plagio ni trampa');
    expect(summary).toContain('todo el intento');
    fixture.componentInstance.rangeOpen.set(true);
    fixture.detectChanges();
    // The time is always 24-hour, whatever the browser language: never the native AM/PM control.
    expect(root().querySelectorAll('generic-time-field').length).toBe(2);
    expect(root().querySelector('input[type="time"]')).toBeNull();
    expect(fixture.componentInstance.reviewSignalTone()).toBe('info');
    expect(root().querySelector('input[type="number"]')).toBeNull();
    actor.set('professor-b');
    expect(fixture.componentInstance.reviewSignals()).toBeNull();
    fixture.detectChanges();
    http
      .expectOne(req => req.url.endsWith('/summary'))
      .flush({}, { status: 403, statusText: 'Forbidden' });
    await settle(false);
    expect(fixture.componentInstance.reviewSignals()).toBeNull();
    expect(root().querySelector('.telemetry-context-description')?.textContent).not.toContain(
      'Pegado grande',
    );
  });

  for (const [count, tone] of [
    [2, 'warning'],
    [5, 'warning'],
    [6, 'danger'],
  ] as const) {
    it(`highlights ${count} persisted review signals with ${tone} priority`, async () => {
      create();
      http
        .expectOne(req => req.url.endsWith('/summary'))
        .flush({
          ...body(),
          flags: Array.from({ length: count }, (_, index) => ({
            code: 'EXTERNAL_PASTE',
            severity: 'REVIEW',
            evidence_event_ids: [`event-${index}`],
            detail: null,
          })),
        });
      await settle();
      expect(fixture.componentInstance.reviewSignalTone()).toBe(tone);
      expect(root().querySelector('.telemetry-context-description generic-callout')).not.toBeNull();
      expect(root().textContent).toContain(
        tone === 'danger' ? 'Priorizar la revisión' : 'Atención: varias señales',
      );
    });
  }

  it('shows linked signal events by default and emits their exact reference without payload reads', async () => {
    create();
    fixture.componentRef.setInput('eventMetadata', [
      {
        eventId: 'linked',
        type: 'EDITOR_PASTE',
        serverTs: '2026-10-01T10:15:00Z',
        source: 'CLIENT',
        summary: '',
      },
    ]);
    http
      .expectOne(req => req.url.endsWith('/summary'))
      .flush({
        ...body(),
        flags: [
          {
            code: 'EXTERNAL_PASTE',
            severity: 'REVIEW',
            evidence_event_ids: ['linked', 'linked'],
            detail: null,
          },
        ],
      });
    await settle();
    const list = root().querySelector('.telemetry-signals')!;
    expect(isDisclosureOpen(list.querySelector('generic-disclosure'))).toBe(true);
    expect(list.textContent).toContain('Pegado grande desde afuera del editor');
    expect(list.querySelector('app-evidence-linked-events')?.textContent).toContain('Pegado');
    expect(list.querySelectorAll('app-evidence-linked-events li').length).toBe(1);
    const ids: string[] = [];
    fixture.componentInstance.referenceSelected.subscribe(id => ids.push(id));
    list.querySelector<HTMLButtonElement>('app-evidence-linked-events button')!.click();
    expect(ids).toEqual(['linked']);
    http.expectNone(req => req.url.includes('/payload'));
  });

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {
          /* Native resizing is verified in the browser. */
        }
        unobserve(): void {
          /* Timeline observations can share the test environment. */
        }
        disconnect(): void {
          /* Chart disposal is tested in the UI Kit. */
        }
      },
    );
    actor.set('professor-a');
    authenticated.set(true);
    claims.set({ roles: ['PROFESSOR'] });
  });
  afterEach(() => {
    try {
      fixture?.destroy();
      http?.verify({ ignoreCancelled: true });
    } finally {
      vi.useRealTimers();
      TestBed.resetTestingModule();
      vi.unstubAllGlobals();
    }
  });

  it('makes no extra reads and creates no iframe or external link while disabled', () => {
    create(false);
    expect(fixture.componentInstance.state()).toBe('disabled');
    expect(root().querySelector('generic-card')).toBeNull();
    expect(root().querySelector('iframe,a')).toBeNull();
    http.expectNone(() => true);
  });

  it('renders native charts only after authorized summary and telemetry, without Grafana requests', async () => {
    create();
    expect(fixture.componentInstance.state()).toBe('loading');
    expect(root().querySelector('iframe')).toBeNull();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body());
    await settle();
    expect(root().querySelector('generic-time-chart')).not.toBeNull();
    expect(root().querySelector('iframe,a')).toBeNull();
    expect(fixture.componentInstance.state()).toBe('ready');
    expect(root().textContent).toContain('Distribución de eventos');
    http.expectNone(req => req.url.includes('grafana'));
    http.expectNone(req => req.url.includes('/payload'));
  });

  it('consumes final T1 additive fields through the snake-case interceptor without eager detail', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body());
    await settle(false);
    const at = '2026-10-01T10:00:00Z';
    const reference = {
      source: 'EVENTS',
      source_id: secondAttemptId,
      server_ts: at,
      event_type: 'BUFFER_RESUMED',
      stream: 'CLIENT',
      origin: 'AGENT',
      stored_confidence: 'CLIENT_REPORTED',
    };
    const range = { from_ts: at, to_ts: '2026-10-01T12:00:00Z' };
    http
      .expectOne(req => req.url.endsWith('/evidence/telemetry'))
      .flush({
        projection_version: '1',
        group_catalog_version: '1',
        generated_at: at,
        snapshot_at: at,
        requested_range: range,
        applied_range: range,
        evidence_period: range,
        bucket_seconds: 60,
        freshness: [],
        may_receive_late_events: true,
        buckets: [],
        series: [],
        lanes: [],
        spans: [],
        markers: [
          {
            marker_type: 'BUFFER_RESUMED',
            session_id: attemptId,
            at_ts: at,
            to_ts: null,
            precision: 'OBSERVED',
            source_id: secondAttemptId,
            recovery_state: null,
            reason_code: null,
            before: reference,
            after: null,
            from_seq: null,
            to_seq: null,
            payload_erased: false,
            reported_pending_count: 0,
          },
        ],
        clock_episodes: [
          {
            session_id: attemptId,
            first_sample_at: at,
            last_sample_at: at,
            visible_from_ts: at,
            visible_to_ts: at,
            continues_before: false,
            continues_after: false,
            affected_batch_count: 1,
            min_skew_ms: -6000,
            max_skew_ms: -6000,
            max_absolute_skew_seconds: 6,
            threshold_ms: 5000,
            join_window_seconds: 120,
            first_batch_id: 'batch-not-event',
            last_batch_id: 'batch-not-event',
            boundary_status: 'OBSERVED_SAMPLES_ONLY',
            first_event: reference,
            last_event: null,
          },
        ],
      });
    await settle(false);
    const data = fixture.componentInstance.telemetryValue()!;
    expect(data.markers[0].reportedPendingCount).toBe(0);
    expect(data.markers[0].before?.storedConfidence).toBe('CLIENT_REPORTED');
    expect(data.clockEpisodes[0].firstEvent?.sourceId).toBe(secondAttemptId);
    expect(data.clockEpisodes[0].lastEvent).toBeNull();
    // Technical context is not rendered; charts do not read captured payloads.
    expect(root().querySelector('app-evidence-telemetry-context')).toBeNull();
    expect(root().textContent).not.toContain('Sesiones registradas');
    expect(root().textContent).not.toContain('1 diferencias de reloj registradas');
    expect(root().textContent).not.toContain('evidencePanel.');
    http.expectNone(req => req.url.includes('/payload'));
  });

  it('destroys old charts on actor change and logout, canceling any previous read', async () => {
    create();
    const pending = http.expectOne(req => req.url.endsWith('/evidence/summary'));
    actor.set('professor-b');
    fixture.detectChanges();
    expect(pending.cancelled).toBe(true);
    expect(root().querySelector('iframe')).toBeNull();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body());
    await settle();
    expect(root().querySelector('generic-time-chart')).not.toBeNull();
    authenticated.set(false);
    fixture.detectChanges();
    expect(root().querySelector('iframe,a')).toBeNull();
    expect(fixture.componentInstance.state()).toBe('denied');
    actor.set(null);
    fixture.detectChanges();
    http.expectNone(() => true);
  });

  it('removes a previous attempt immediately and never renders a mismatched response', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body());
    await settle();
    fixture.componentRef.setInput('attemptId', secondAttemptId);
    fixture.detectChanges();
    expect(root().querySelector('iframe')).toBeNull();
    http.expectOne(req => req.url.includes(secondAttemptId)).flush(body(attemptId));
    await settle();
    expect(fixture.componentInstance.state()).toBe('error');
    expect(root().querySelector('iframe')).toBeNull();
  });

  for (const status of [401, 403, 500]) {
    it(`disposes existing charts before reauthorization and after HTTP ${status}`, async () => {
      create();
      http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body());
      await settle();
      fixture.componentInstance.reauthorize();
      fixture.detectChanges();
      expect(root().querySelector('app-evidence-telemetry-charts')).toBeNull();
      http
        .expectOne(req => req.url.endsWith('/evidence/summary'))
        .flush({}, { status, statusText: 'Rejected' });
      await settle();
      expect(fixture.componentInstance.state()).toBe(status === 500 ? 'error' : 'denied');
      expect(root().querySelector('iframe,a')).toBeNull();
    });
  }

  it('keeps closed-attempt charts native with no external link or Grafana session', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body(attemptId, false));
    await settle();
    expect(fixture.componentInstance.state()).toBe('ready');
    expect(root().querySelector('generic-time-chart')).not.toBeNull();
    expect(root().querySelector('iframe,a')).toBeNull();
  });

  it('shows empty evidence and rejects invalid selection without making a request', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush({ ...body(), sessions: [] });
    await settle();
    expect(fixture.componentInstance.state()).toBe('empty');
    fixture.componentRef.setInput('attemptId', '../tampered');
    fixture.detectChanges();
    expect(fixture.componentInstance.state()).toBe('error');
    http.expectNone(() => true);
  });

  it('reauthorizes periodically without retaining overlapping reads', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    create();
    http.expectOne(req => req.url.endsWith('/evidence/summary')).flush(body());
    await settle();
    expect(fixture.componentInstance.state()).toBe('ready');
    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    await settle(false);
    const reloads = http.match(req => req.url.endsWith('/telemetry'));
    expect(reloads.length).toBe(1);
    reloads[0].flush(transformKeys(telemetryFixture(), camelToSnake) as Record<string, unknown>);
    await settle();
    expect(fixture.componentInstance.state()).toBe('ready');
    fixture.destroy();
    vi.advanceTimersByTime(30_000);
    http.expectNone(() => true);
  });

  it('does not poll closed attempts automatically but retains manual refresh', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body(attemptId, false));
    await settle();
    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    http.expectNone(() => true);
    fixture.componentInstance.reauthorize();
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body(attemptId, false));
  });

  for (const status of [401, 403, 422, 500]) {
    it(`does not mount or retain charts after telemetry HTTP ${status}`, async () => {
      create();
      http.expectOne(req => req.url.endsWith('/summary')).flush(body());
      await settle(false);
      expect(root().querySelector('iframe')).toBeNull();
      http
        .expectOne(req => req.url.endsWith('/telemetry'))
        .flush({}, { status, statusText: 'Rejected' });
      await settle();
      expect(fixture.componentInstance.state()).toBe(
        status === 401 || status === 403 ? 'denied' : 'error',
      );
      expect(root().querySelector('app-evidence-telemetry-context,iframe,a')).toBeNull();
    });
  }

  it('cancels pending telemetry on a range or actor change and rechecks authorization', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle(false);
    const pending = http.expectOne(req => req.url.endsWith('/telemetry'));
    fixture.componentRef.setInput('fromTs', '2026-10-01T11:00:00Z');
    fixture.detectChanges();
    expect(root().querySelector('iframe')).toBeNull();
    await settle(false);
    expect(pending.cancelled).toBe(true);
    const summary = http.expectOne(req => req.url.endsWith('/summary'));
    actor.set('professor-b');
    fixture.detectChanges();
    await settle(false);
    expect(summary.cancelled).toBe(true);
    expect(root().querySelector('iframe')).toBeNull();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle(false);
    const second = http.expectOne(req => req.url.endsWith('/telemetry'));
    authenticated.set(false);
    fixture.detectChanges();
    await settle(false);
    expect(second.cancelled).toBe(true);
    expect(root().querySelector('app-evidence-telemetry-context')).toBeNull();
  });

  it('fails closed for an incomplete v1 telemetry projection', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle(false);
    http
      .expectOne(req => req.url.endsWith('/telemetry'))
      .flush({ projection_version: '1', group_catalog_version: '1' });
    await settle(false);
    expect(fixture.componentInstance.state()).toBe('error');
    expect(root().querySelector('app-evidence-telemetry-charts')).toBeNull();
  });

  it('selects a coarser bucket for an applied 24-hour range', async () => {
    create();
    const first = http.expectOne(req => req.url.endsWith('/summary'));
    fixture.componentRef.setInput('toTs', '2026-10-02T10:00:00Z');
    fixture.detectChanges();
    expect(first.cancelled).toBe(true);
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle(false);
    const telemetry = http.expectOne(req => req.url.endsWith('/telemetry'));
    expect(telemetry.request.params.get('bucket_seconds')).toBe('300');
    telemetry.flush(transformKeys(telemetryFixture(), camelToSnake) as Record<string, unknown>);
    await settle(false);
    expect(fixture.componentInstance.state()).toBe('ready');
  });

  it('rejects unsupported telemetry projection versions', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle(false);
    http
      .expectOne(req => req.url.endsWith('/telemetry'))
      .flush({ projection_version: '2', group_catalog_version: '1' });
    await settle();
    expect(fixture.componentInstance.state()).toBe('error');
  });

  it('invalidates resolved content synchronously before actor-change effects run', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle();
    expect(fixture.componentInstance.state()).toBe('ready');
    actor.set('professor-b');
    expect(fixture.componentInstance.state()).toBe('loading');
    expect(fixture.componentInstance.telemetryValue()).toBeUndefined();
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
  });

  it('reauthorizes when claims change without a user-id change', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle();
    claims.set({ roles: ['STUDENT'] });
    expect(fixture.componentInstance.state()).toBe('loading');
    expect(fixture.componentInstance.telemetryValue()).toBeUndefined();
    fixture.detectChanges();
    http
      .expectOne(req => req.url.endsWith('/summary'))
      .flush({}, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(fixture.componentInstance.state()).toBe('denied');
  });

  it('validates range edits locally, then removes charts and reauthorizes an applied range', async () => {
    create();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle();
    const component = fixture.componentInstance;
    const chart = root().querySelector('generic-time-chart');
    component.draftFrom.set('2026-02-30T10:00:00Z');
    component.applyRange();
    fixture.detectChanges();
    expect(component.rangeError()).toBe(true);
    expect(root().textContent).toContain('rango máximo de 24 horas');
    expect(root().querySelector('generic-time-chart')).toBe(chart);
    http.expectNone(() => true);
    component.draftFrom.set('2026-10-01T11:00:00Z');
    root().querySelector<HTMLButtonElement>('fieldset generic-button button')!.click();
    fixture.detectChanges();
    expect(component.rangeError()).toBe(false);
    expect(root().querySelector('iframe')).toBeNull();
    // The container owns the applied range: it echoes the emitted range back as an input.
    fixture.componentRef.setInput('selectedRange', {
      fromTs: '2026-10-01T11:00:00Z',
      toTs: '2026-10-01T12:00:00Z',
    });
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/summary')).flush(body());
    await settle(false);
    const telemetry = http.expectOne(req => req.url.endsWith('/telemetry'));
    expect(telemetry.request.params.get('from_ts')).toBe('2026-10-01T11:00:00Z');
    authenticated.set(false);
    fixture.detectChanges();
    expect(root().querySelector('iframe,app-evidence-telemetry-context')).toBeNull();
    await settle(false);
    expect(telemetry.cancelled).toBe(true);
  });
});
