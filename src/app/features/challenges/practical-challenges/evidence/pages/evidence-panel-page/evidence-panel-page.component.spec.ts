import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';

/**
 * The page component's real wiring: the state must reach `ready` from the summary
 * alone (never from the timeline items, which load only once the state is ready),
 * and the first timeline page must be requested exactly once.
 */
describe('EvidencePanelPageComponent', () => {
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
    flags: [],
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

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [{ provide: EvidencePanelService, useValue: serviceStub }],
    });
    fixture = TestBed.createComponent(EvidencePanelPageComponent);
    fixture.componentRef.setInput('intentoId', 'intento-1');
  });

  it('reaches ready and loads the timeline from the summary alone', () => {
    serviceStub.summaryValue = { data: summary, success: true, timestamp: '' };

    fixture.detectChanges();

    // Regression for the deadlock: the state is ready and a page was requested
    // without any timeline item existing beforehand.
    expect(serviceStub.setTimelineQuery).toHaveBeenCalledTimes(1);
    expect(nativeText()).toContain('Estado de la cadena');
  });

  it('does not loop when the attempt is ready but has no events', () => {
    serviceStub.summaryValue = { data: summary, success: true, timestamp: '' };

    fixture.detectChanges();

    // A ready attempt whose first page is empty must request exactly one page.
    expect(serviceStub.setTimelineQuery).toHaveBeenCalledTimes(1);
  });

  it('shows the forbidden state without reading the resource value', () => {
    serviceStub.summaryError = { status: 403, type: 'access-denied' };

    fixture.detectChanges();

    expect(nativeText()).toContain('No tenés acceso');
    expect(serviceStub.setTimelineQuery).not.toHaveBeenCalled();
  });

  it('shows the disabled state for a retryable assessment-disabled error', () => {
    serviceStub.summaryError = { status: 503, type: 'assessment-disabled' };

    fixture.detectChanges();

    expect(nativeText()).toContain('deshabilitado');
    expect(nativeText()).toContain('Reintentar');
  });

  it('shows the empty state when the attempt has no sessions', () => {
    serviceStub.summaryValue = { data: { ...summary, sessions: [] }, success: true, timestamp: '' };

    fixture.detectChanges();

    expect(nativeText()).toContain('Sin evidencia');
  });
});
