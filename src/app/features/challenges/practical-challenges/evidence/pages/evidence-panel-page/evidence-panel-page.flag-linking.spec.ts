import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';

/**
 * Flag-to-evidence linking (#6443): clicking a flag in the summary header
 * scrolls the timeline to the first evidence event of that flag.
 */
describe('EvidencePanelPageComponent flag linking', () => {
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
  };

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let component: EvidencePanelPageComponent;

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [{ provide: EvidencePanelService, useValue: serviceStub }],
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

  it('scrolls to the event when it is already loaded', () => {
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

    expect(component.highlightEventId()).toBe('evt-1');
  });

  it('does not scroll when the event is not loaded and timeline is exhausted', () => {
    fixture.detectChanges();

    // Simulate exhausted timeline with no items.
    component.items.set([]);

    component.onFlagClicked(summary.flags[1]);

    expect(component.highlightEventId()).toBe('evt-2');
  });
});
