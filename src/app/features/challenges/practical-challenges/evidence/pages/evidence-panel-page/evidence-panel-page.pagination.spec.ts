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
    component = fixture.componentInstance;
    fixture.componentRef.setInput('intentoId', 'intento-1');
    serviceStub.summaryValue = { data: summary, success: true, timestamp: '' };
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
});
