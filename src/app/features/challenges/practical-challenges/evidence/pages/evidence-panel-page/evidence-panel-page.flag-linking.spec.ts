import { ComponentFixture, TestBed } from '@angular/core/testing';

import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidenceTimelineSnapshot } from '../../data-access/evidence-timeline-snapshot';
import { EvidenceAttemptInfoService } from '../../data-access/evidence-attempt-info.service';
import { EvidenceTimelineSnapshotStub } from '../../data-access/evidence-timeline-snapshot.testing';
import { EvidenceTimelineComponent } from '../../ui/evidence-timeline/evidence-timeline.component';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';
import { EVIDENCE_TELEMETRY_CONFIG } from '../../data-access/evidence-telemetry-query';

/**
 * Flag-to-evidence linking (#6443): clicking a flag in the summary header makes
 * the timeline highlight and scroll to the first evidence event of that flag.
 */
describe('EvidencePanelPageComponent flag linking', () => {
  const timeline = (): EvidenceTimelineComponent | null => {
    const debug = fixture.debugElement.query(By.directive(EvidenceTimelineComponent));
    return debug ? (debug.componentInstance as EvidenceTimelineComponent) : null;
  };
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
      { code: 'CLOCK_SKEW', severity: 'MEDIUM', evidenceEventIds: ['evt-1'], detail: null },
      { code: 'DEVICE_CHANGED', severity: 'HIGH', evidenceEventIds: ['evt-2'], detail: null },
    ],
    capturers: [],
    confidenceCounts: { ATTESTED: 2, CORROBORATED: 0, CLIENT_REPORTED: 1 },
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

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
    TestBed.overrideComponent(EvidencePanelPageComponent, {
      set: {
        providers: [
          EvidenceAttemptInfoService,
          { provide: EvidenceTimelineSnapshot, useValue: new EvidenceTimelineSnapshotStub() },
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
    serviceStub.summaryValue = summary;
  });

  it('sets highlightEventId when a flag is clicked', () => {
    fixture.detectChanges();

    component.onFlagClicked(summary.flags[0]);

    expect(component.highlightEventId()).toBe('evt-1');
  });

  it('does nothing when a flag has no evidence events', () => {
    fixture.detectChanges();

    component.onFlagClicked({
      code: 'CLOCK_SKEW',
      severity: 'LOW',
      evidenceEventIds: [],
      detail: null,
    });

    expect(component.highlightEventId()).toBeNull();
  });

  it('highlights the event row when it is already loaded', () => {
    fixture.detectChanges();

    // Simulate that evt-1 is already in the loaded items.
    component.items.set([
      {
        eventId: 'evt-1',
        sessionId: 's-1',
        type: 'FILE_CHANGED',
        serverTs: '2026-01-01T00:00:00Z',
        clientTs: null,
        summary: 'evento evt-1',
        confidence: 'ATTESTED',
        confidenceExplanation: 'El servidor lo observó directamente.',
        confidenceReferences: [],
        source: 'SERVER',
        payloadAvailable: false,
        payloadErased: false,
        flagCodes: [],
      },
    ]);

    component.onFlagClicked(summary.flags[0]);
    fixture.detectChanges();

    expect(component.highlightEventId()).toBe('evt-1');
    expect(timeline()?.isRowHighlighted('evt-1')).toBe(true);
  });

  it('does not highlight an event that is not loaded', () => {
    fixture.detectChanges();

    // Simulate an empty timeline: the event of the flag lives on a later page.
    component.items.set([]);

    component.onFlagClicked(summary.flags[1]);

    // The signal is armed for the search, but no row can be highlighted yet.
    expect(component.highlightEventId()).toBe('evt-2');
    const rows = timeline()?.rows() ?? [];
    expect(
      rows.every(row => row.kind !== 'item' || !timeline()?.isRowHighlighted(row.item.eventId)),
    ).toBe(true);
  });
});
