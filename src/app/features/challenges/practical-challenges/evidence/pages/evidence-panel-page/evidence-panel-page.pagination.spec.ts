import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidencePanelService, EVIDENCE_DEFAULT_LIMIT } from '../../evidence-panel.service';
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

  /** A timeline page response, with one item per id. */
  const page = (eventIds: readonly string[], nextCursor: string | null): unknown => ({
    items: eventIds.map((eventId, index) => ({
      eventId,
      sessionId: 's-1',
      type: 'FILE_CHANGED',
      serverTs: `2026-01-01T00:0${index}:00Z`,
      clientTs: null,
      confidence: 'ATTESTED',
      confidenceExplanation: 'observed',
      confidenceReferences: [],
      source: 'SERVER',
      summary: `evento ${eventId}`,
      payloadAvailable: false,
      payloadErased: false,
      flagCodes: [],
    })),
    nextCursor,
  });

  // The real service exposes its read state as getters over the resource's
  // signals; backing the stub with signals keeps the component's effects
  // reactive when a test flips a value after the first detection.
  const summaryValue = signal<unknown>(undefined);
  const summaryError = signal<unknown>(undefined);
  const timelinePageValue = signal<unknown>(undefined);
  const timelinePageError = signal<unknown>(undefined);
  const payloadValue = signal<unknown>(undefined);
  const payloadError = signal<unknown>(undefined);
  const auditValue = signal<unknown>(undefined);
  const auditError = signal<unknown>(undefined);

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
    get payloadValue(): unknown {
      return payloadValue();
    },
    set payloadValue(value: unknown) {
      payloadValue.set(value);
    },
    get payloadError(): unknown {
      return payloadError();
    },
    set payloadError(value: unknown) {
      payloadError.set(value);
    },
    get auditValue(): unknown {
      return auditValue();
    },
    set auditValue(value: unknown) {
      auditValue.set(value);
    },
    get auditError(): unknown {
      return auditError();
    },
    set auditError(value: unknown) {
      auditError.set(value);
    },
    select: vi.fn(),
    reload: vi.fn(),
    setTimelineQuery: vi.fn(),
    clearTimelineQuery: vi.fn(),
    selectDetailEvent: vi.fn(),
    clearDetailEvent: vi.fn(),
    reloadDetail: vi.fn(),
  };

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let component: EvidencePanelPageComponent;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const ids = (): string[] => component.items().map(i => i.eventId);

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
    serviceStub.timelinePageValue = undefined;
    serviceStub.timelinePageError = undefined;
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [{ provide: EvidencePanelService, useValue: serviceStub }, provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvidencePanelPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('intentoId', 'intento-1');
    serviceStub.summaryValue = summary;
  });

  it('loads the first page on detectChanges and accumulates completed pages', () => {
    fixture.detectChanges();
    expect(ids()).toEqual([]);

    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();

    expect(ids()).toEqual(['evt-1']);
    expect(component.loading()).toBe(false);
    expect(component.hasMore()).toBe(true);

    serviceStub.timelinePageValue = undefined;
    component.loadNextPage();
    serviceStub.timelinePageValue = page(['evt-2'], null);
    fixture.detectChanges();

    expect(ids()).toEqual(['evt-1', 'evt-2']);
    expect(component.hasMore()).toBe(false);
  });

  it('appends pages without duplicating or dropping items', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1', 'evt-2'], 'c1');
    fixture.detectChanges();

    serviceStub.timelinePageValue = undefined;
    component.loadNextPage();
    serviceStub.timelinePageValue = page(['evt-3', 'evt-4'], null);
    fixture.detectChanges();

    expect(ids()).toEqual(['evt-1', 'evt-2', 'evt-3', 'evt-4']);
  });

  it('asks the backend with the cursor of the previous page', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();

    serviceStub.timelinePageValue = undefined;
    component.loadNextPage();

    const lastQuery = serviceStub.setTimelineQuery.mock.calls.at(-1);
    expect(lastQuery?.[0]).toEqual({
      cursor: 'c1',
      limit: EVIDENCE_DEFAULT_LIMIT,
      type: null,
      confidence: null,
    });
  });

  it('stops asking once the backend returns a null cursor', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();
    serviceStub.timelinePageValue = undefined;
    component.loadNextPage();
    serviceStub.timelinePageValue = page(['evt-2'], null);
    fixture.detectChanges();
    const calls = serviceStub.setTimelineQuery.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(calls);
    expect(ids()).toEqual(['evt-1', 'evt-2']);
    expect(component.hasMore()).toBe(false);
  });

  it('never fires a concurrent page request while one is in flight', () => {
    fixture.detectChanges();
    const calls = serviceStub.setTimelineQuery.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(calls);

    // The in-flight page still applies.
    serviceStub.timelinePageValue = page(['evt-1'], null);
    fixture.detectChanges();
    expect(ids()).toEqual(['evt-1']);
  });

  it('keeps loaded items and offers a retry after a failed page', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();

    serviceStub.timelinePageValue = undefined;
    component.loadNextPage();
    serviceStub.timelinePageError = {
      slug: 'service-unavailable',
      problem: { status: 503, type: 'https://tpi.utn.frc/errors/service-unavailable' },
    };
    fixture.detectChanges();

    expect(component.pageFailed()).toBe(true);
    expect(component.loading()).toBe(false);
    expect(ids()).toEqual(['evt-1']);

    serviceStub.timelinePageError = undefined;
    component.loadNextPage();
    expect(component.pageFailed()).toBe(false);
    expect(component.loading()).toBe(true);

    serviceStub.timelinePageValue = page(['evt-2'], null);
    fixture.detectChanges();
    expect(ids()).toEqual(['evt-1', 'evt-2']);
    expect(component.pageFailed()).toBe(false);
  });

  it('does not re-request on every change detection', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], null);
    fixture.detectChanges();
    const calls = serviceStub.setTimelineQuery.mock.calls.length;

    fixture.detectChanges();
    fixture.detectChanges();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(calls);
    expect(ids()).toEqual(['evt-1']);
  });

  it('resets the timeline and starts a fresh query on a filter change', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();
    expect(ids()).toEqual(['evt-1']);

    // httpResource clears the value stream whenever the request changes, so the
    // component can only ever observe the page of the current query.
    serviceStub.timelinePageValue = undefined;
    component.onFiltersChanged({ type: 'AI_RESPONSE', confidence: null });
    fixture.detectChanges();

    expect(ids()).toEqual([]);
    expect(component.hasMore()).toBe(false);
    const lastQuery = serviceStub.setTimelineQuery.mock.calls.at(-1);
    expect(lastQuery?.[0]).toEqual({
      cursor: null,
      limit: EVIDENCE_DEFAULT_LIMIT,
      type: 'AI_RESPONSE',
      confidence: null,
    });
  });

  it('shows the load-more affordance and drives pagination by clicking it', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();

    expect(nativeText()).toContain('Cargar más eventos');

    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(el => (el.textContent ?? '').includes('Cargar más eventos'))!;

    serviceStub.timelinePageValue = undefined;
    button.click();
    const lastQuery = serviceStub.setTimelineQuery.mock.calls.at(-1);
    expect(lastQuery?.[0]).toEqual({
      cursor: 'c1',
      limit: EVIDENCE_DEFAULT_LIMIT,
      type: null,
      confidence: null,
    });

    serviceStub.timelinePageValue = page(['evt-2'], null);
    fixture.detectChanges();
    expect(ids()).toEqual(['evt-1', 'evt-2']);
  });

  it('does not loop when the attempt is ready but has no events', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page([], null);
    fixture.detectChanges();
    const calls = serviceStub.setTimelineQuery.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.setTimelineQuery.mock.calls.length).toBe(calls);
    expect(nativeText()).not.toContain('Cargando más eventos');
  });

  it('resets the accumulated timeline when the attempt changes', () => {
    fixture.detectChanges();
    serviceStub.timelinePageValue = page(['evt-1'], 'c1');
    fixture.detectChanges();
    expect(ids()).toEqual(['evt-1']);

    // The new attempt clears the value stream, as httpResource does.
    serviceStub.timelinePageValue = undefined;
    fixture.componentRef.setInput('intentoId', 'intento-2');
    fixture.detectChanges();

    expect(component.items()).toEqual([]);
    expect(component.hasMore()).toBe(false);
  });
});
