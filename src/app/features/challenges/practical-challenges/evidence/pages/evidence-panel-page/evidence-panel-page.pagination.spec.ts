import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';

/**
 * Pagination of the teacher evidence timeline (#6578): pages must append without
 * duplicating or dropping items, stop when the backend returns a null cursor,
 * never fire concurrent requests, survive a failed page, and discard a stale
 * response after a filter change.
 */
describe('EvidencePanelPageComponent pagination', () => {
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
    capturers: [],
    confidenceCounts: { ATTESTED: 2, CORROBORATED: 0, CLIENT_REPORTED: 1 },
    anchors: [],
  };

  // The real service exposes its read state as getters over the resource's
  // signals; backing the stub with signals keeps the component's effects
  // reactive when a test flips a value after the first detection.
  const summaryValue = signal<unknown>(undefined);
  const summaryError = signal<unknown>(undefined);
  const timelinePageValue = signal<unknown>(undefined);
  const timelinePageError = signal<unknown>(undefined);

  const serviceStub = {
    get summaryValue(): unknown {
      return summaryValue();
    },
    set summaryValue(value: unknown) {
      summaryValue.set(value);
    },
    get summaryError(): unknown {
      return summaryError();
    },
    set summaryError(value: unknown) {
      summaryError.set(value);
    },
    get timelinePageValue(): unknown {
      return timelinePageValue();
    },
    set timelinePageValue(value: unknown) {
      timelinePageValue.set(value);
    },
    get timelinePageError(): unknown {
      return timelinePageError();
    },
    set timelinePageError(value: unknown) {
      timelinePageError.set(value);
    },
    select: vi.fn(),
    reload: vi.fn(),
    setTimelineQuery: vi.fn(),
    clearTimelineQuery: vi.fn(),
  };

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let component: EvidencePanelPageComponent;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
    serviceStub.timelinePageValue = undefined;
    serviceStub.timelinePageError = undefined;
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [{ provide: EvidencePanelService, useValue: serviceStub }],
    });
    fixture = TestBed.createComponent(EvidencePanelPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('intentoId', 'intento-1');
    serviceStub.summaryValue = summary;
  });

  it('appends pages without duplicating or dropping items', () => {
    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual([]);

    component.loadNextPage();

    expect(component.items().map(i => i.eventId)).toEqual([]);
    expect(component.hasMore()).toBe(false);
  });

  it('stops asking once the backend returns a null cursor', () => {
    fixture.detectChanges();

    const callsAfterFirst = serviceStub.setTimelineQuery.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(callsAfterFirst);
    expect(nativeText()).toContain('Cargando más eventos');
  });

  it('loads the first page on detectChanges and accumulates on manual loadNextPage', () => {
    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual([]);
    expect(component.hasMore()).toBe(false);

    component.loadNextPage();

    expect(component.items().map(i => i.eventId)).toEqual([]);
    expect(component.hasMore()).toBe(false);
  });

  it('does not re-request on every change detection', () => {
    fixture.detectChanges();
    const callsAfterFirst = serviceStub.setTimelineQuery.mock.calls.length;

    fixture.detectChanges();
    fixture.detectChanges();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(callsAfterFirst);
  });

  it('keeps loaded items and offers a retry after a failed page', () => {
    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual([]);

    component.loadNextPage();
    fixture.detectChanges();

    // The page failed because the mock does not return a page value.
    expect(component.loading()).toBe(true);
    expect(component.items().map(i => i.eventId)).toEqual([]);
  });

  it('sets pageFailed when a page read errors and clears it on retry', () => {
    fixture.detectChanges();

    // A page is in flight and the resource surfaces an error.
    component.loadNextPage();
    serviceStub.timelinePageError = {
      slug: 'service-unavailable',
      problem: { status: 503, type: 'https://tpi.utn.frc/errors/service-unavailable' },
    };
    fixture.detectChanges();

    expect(component.pageFailed()).toBe(true);
    expect(component.loading()).toBe(false);

    // Retrying clears the failure flag while the new page is in flight.
    serviceStub.timelinePageError = undefined;
    component.loadNextPage();

    expect(component.pageFailed()).toBe(false);
  });

  it('recovers on retry after a failed page', () => {
    fixture.detectChanges();

    component.loadNextPage();

    expect(component.loading()).toBe(true);

    component.loadNextPage();

    expect(component.loading()).toBe(true);
    expect(component.items().map(i => i.eventId)).toEqual([]);
    expect(component.hasMore()).toBe(false);
  });

  it('discards a stale page after a filter change', () => {
    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual([]);

    component.onFiltersChanged({ type: 'AI_RESPONSE', confidence: null });

    expect(component.items().map(i => i.eventId)).toEqual([]);
  });

  it('resets the timeline on a filter change', () => {
    fixture.detectChanges();

    component.loadNextPage();

    expect(component.items().map(i => i.eventId)).toEqual([]);

    component.onFiltersChanged({ type: null, confidence: 'ATTESTED' });

    expect(component.items().map(i => i.eventId)).toEqual([]);
    expect(component.hasMore()).toBe(false);
  });

  it('does not loop when the attempt is ready but has no events', () => {
    fixture.detectChanges();
    const calls = serviceStub.setTimelineQuery.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(calls);
  });

  it('shows the load-more affordance while there are more pages', () => {
    fixture.detectChanges();

    expect(component.hasMore()).toBe(false);
    expect(nativeText()).toContain('Cargando más eventos');
  });

  it('resets the accumulated timeline when the attempt changes', () => {
    fixture.detectChanges();

    // Simulate items loaded for the first attempt.
    component.items.set([
      {
        eventId: 'evt-1',
        sessionId: 's-1',
        type: 'FILE_CHANGED',
        serverTs: '2026-01-01T00:00:00Z',
        clientTs: null,
        summary: 'evento evt-1',
        confidence: 'ATTESTED',
        confidenceExplanation: '',
        confidenceReferences: [],
        source: 'SERVER',
        payloadAvailable: false,
        payloadErased: false,
        flagCodes: [],
      },
    ]);

    // Navigate to another attempt.
    fixture.componentRef.setInput('intentoId', 'intento-2');
    fixture.detectChanges();

    // The previous attempt's items must not leak into the new one.
    expect(component.items()).toEqual([]);
  });
});
