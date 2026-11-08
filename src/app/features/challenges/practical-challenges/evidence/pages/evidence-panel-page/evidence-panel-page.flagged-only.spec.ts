import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidenceTimelineSnapshot } from '../../data-access/evidence-timeline-snapshot';
import { EvidenceAttemptInfoService } from '../../data-access/evidence-attempt-info.service';
import { EvidenceTimelineSnapshotStub } from '../../data-access/evidence-timeline-snapshot.testing';
import { EVIDENCE_TELEMETRY_CONFIG } from '../../data-access/evidence-telemetry-query';
import { TimelineItem } from '../../evidence-panel.models';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';

const FLAGGED = '11111111-1111-4111-8111-111111111111';
const PLAIN = '22222222-2222-4222-8222-222222222222';

const item = (eventId: string, serverTs: string): TimelineItem => ({
  eventId,
  sessionId: 's-1',
  type: 'FILE_CHANGED',
  serverTs,
  clientTs: null,
  confidence: 'ATTESTED',
  confidenceExplanation: 'observed',
  confidenceReferences: [],
  source: 'SERVER',
  summary: 'changed',
  payloadAvailable: true,
  payloadErased: false,
  flagCodes: [],
});

/**
 * The "see only the flagged events" view of the summary notice: it is one more way of selecting the trail, so it
 * must never hide an event the teacher asks for explicitly, a time window chosen before, or leak to another attempt.
 */
describe('EvidencePanelPageComponent flagged-only view', () => {
  const summary = {
    attemptId: 'intento-1',
    sessions: [
      {
        sessionId: 's-1',
        state: 'ENDED',
        startedAt: '2026-01-01T00:00:00Z',
        endedAt: null,
        chainVerdict: 'OK',
      },
    ],
    chainVerdict: 'OK',
    gaps: [],
    flags: [
      { code: 'EXTERNAL_PASTE', severity: 'MEDIUM', evidenceEventIds: [FLAGGED], detail: null },
    ],
    capturers: [],
    confidenceCounts: { ATTESTED: 2, CORROBORATED: 0, CLIENT_REPORTED: 0 },
    anchors: [],
  };

  const serviceStub = {
    summaryValue: undefined as unknown,
    summaryError: undefined as unknown,
    select: vi.fn(),
    reload: vi.fn(),
    setTimelineQuery: vi.fn(),
    clearTimelineQuery: vi.fn(),
    timelinePageValue: undefined as unknown,
    timelinePageError: undefined as unknown,
    payloadValue: undefined as unknown,
    payloadError: undefined as unknown,
    auditValue: undefined as unknown,
    auditError: undefined as unknown,
    selectDetailEvent: vi.fn(),
    clearDetailEvent: vi.fn(),
    reloadDetail: vi.fn(),
  };

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let component: EvidencePanelPageComponent;
  let snapshot: EvidenceTimelineSnapshotStub;
  let stubbedScrollTo = false;

  const shown = (): string[] => component.items().map(entry => entry.eventId);

  const settle = (): void => {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };

  beforeEach(() => {
    // jsdom does not implement Element.prototype.scrollTo, which the CDK virtual-scroll viewport calls when the
    // container reveals a row.
    if (!('scrollTo' in Element.prototype)) {
      Object.defineProperty(Element.prototype, 'scrollTo', {
        value: () => undefined,
        configurable: true,
        writable: true,
      });
      stubbedScrollTo = true;
    }
    vi.clearAllMocks();
    snapshot = new EvidenceTimelineSnapshotStub();
    serviceStub.summaryValue = summary;
    TestBed.overrideComponent(EvidencePanelPageComponent, {
      set: {
        providers: [
          EvidenceAttemptInfoService,
          { provide: EvidenceTimelineSnapshot, useValue: snapshot },
        ],
      },
    });
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [
        { provide: EvidencePanelService, useValue: serviceStub },
        provideSpanishI18n(),
        { provide: EVIDENCE_TELEMETRY_CONFIG, useValue: { enabled: false } },
      ],
    });
    fixture = TestBed.createComponent(EvidencePanelPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('intentoId', 'intento-1');
    settle();
    snapshot.items.set([
      item(FLAGGED, '2026-01-01T00:10:00Z'),
      item(PLAIN, '2026-01-01T00:20:00Z'),
    ]);
    snapshot.complete.set(true);
    settle();
  });

  afterEach(() => {
    try {
      fixture.destroy();
    } finally {
      if (stubbedScrollTo) Reflect.deleteProperty(Element.prototype, 'scrollTo');
      TestBed.resetTestingModule();
    }
  });

  it('lists only the events that carry a signal', () => {
    expect(shown()).toEqual([FLAGGED, PLAIN]);

    component.showFlagged();
    settle();

    expect(component.flaggedOnly()).toBe(true);
    expect(shown()).toEqual([FLAGGED]);
  });

  it('reveals an event asked for explicitly instead of intersecting it away', () => {
    component.showFlagged();
    settle();

    component.onTelemetryReference(PLAIN);
    settle();

    expect(component.flaggedOnly()).toBe(false);
    expect(shown()).toEqual([PLAIN]);
  });

  it('drops a selection of the chart too', () => {
    component.showFlagged();
    settle();

    component.onChartSelection({ type: 'FILE_CHANGED' });
    settle();

    expect(component.flaggedOnly()).toBe(false);
    expect(shown()).toEqual([FLAGGED, PLAIN]);
  });

  it('drops the time window chosen before, so a flagged event outside of it is not hidden', () => {
    component.onRangeChanged({ fromTs: '2026-01-01T00:15:00Z', toTs: '2026-01-01T00:30:00Z' });
    settle();
    expect(shown()).toEqual([PLAIN]);

    component.showFlagged();
    settle();

    expect(component.selectedRange()).toBeNull();
    expect(shown()).toEqual([FLAGGED]);
  });

  it('leaves the flagged-only view with the button that clears it', () => {
    component.showFlagged();
    settle();

    component.clearFlagged();
    settle();

    expect(component.flaggedOnly()).toBe(false);
    expect(shown()).toEqual([FLAGGED, PLAIN]);
  });

  it('does not carry the view over to another attempt', () => {
    component.showFlagged();
    settle();
    expect(component.flaggedOnly()).toBe(true);

    fixture.componentRef.setInput('intentoId', 'intento-2');
    settle();

    expect(component.flaggedOnly()).toBe(false);
  });
});
