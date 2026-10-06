import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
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
  const summaryResource = {
    hasValue: signal(false),
    value: signal<unknown>(undefined),
    error: signal<unknown>(undefined),
    isLoading: signal(false),
    reload: vi.fn(),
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
    flags: [],
    confidenceCounts: { ATTESTED: 2, CORROBORATED: 0, CLIENT_REPORTED: 1 },
    anchors: [],
  };

  const page = (ids: readonly string[], nextCursor: string | null) => ({
    items: ids.map(id => ({
      eventId: id,
      type: 'FILE_CHANGED',
      serverTs: '2026-01-01T00:00:00Z',
      clientTs: null,
      summary: `evento ${id}`,
      confidence: 'ATTESTED' as const,
      flagCodes: [],
    })),
    nextCursor,
  });

  const serviceStub = {
    summary: {
      hasValue: (): boolean => summaryResource.hasValue(),
      value: (): unknown => summaryResource.value(),
      error: (): unknown => summaryResource.error(),
      reload: summaryResource.reload,
    },
    select: vi.fn(),
    reload: vi.fn(),
    readTimelinePage: vi.fn(),
  };

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let component: EvidencePanelPageComponent;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    vi.clearAllMocks();
    summaryResource.hasValue.set(false);
    summaryResource.value.set(undefined);
    summaryResource.error.set(undefined);
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [{ provide: EvidencePanelService, useValue: serviceStub }],
    });
    fixture = TestBed.createComponent(EvidencePanelPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('intentoId', 'intento-1');
    summaryResource.hasValue.set(true);
    summaryResource.value.set(summary);
  });

  it('appends pages without duplicating or dropping items', () => {
    serviceStub.readTimelinePage
      .mockReturnValueOnce(of(page(['a', 'b'], 'cursor-2')))
      .mockReturnValueOnce(of(page(['c', 'd'], null)));

    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual(['a', 'b']);

    component.loadNextPage();

    expect(component.items().map(i => i.eventId)).toEqual(['a', 'b', 'c', 'd']);
    expect(component.hasMore()).toBe(false);
  });

  it('stops asking once the backend returns a null cursor', () => {
    serviceStub.readTimelinePage.mockReturnValue(of(page(['a'], null)));

    fixture.detectChanges();

    const callsAfterFirst = serviceStub.readTimelinePage.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.readTimelinePage.mock.calls.length).toBe(callsAfterFirst);
    expect(nativeText()).toContain('historia completa');
  });

  it('loads the first page on detectChanges and accumulates on manual loadNextPage', () => {
    // 1st call (effect on detectChanges): page 1 with cursor.
    // 2nd call (manual loadNextPage): page 2, last page.
    serviceStub.readTimelinePage
      .mockReturnValueOnce(of(page(['a', 'b'], 'cursor-2')))
      .mockReturnValueOnce(of(page(['c'], null)));

    fixture.detectChanges();

    // The effect loaded the first page.
    expect(component.items().map(i => i.eventId)).toEqual(['a', 'b']);
    expect(component.hasMore()).toBe(true);

    component.loadNextPage();

    // The manual call appended the second page without duplicating.
    expect(component.items().map(i => i.eventId)).toEqual(['a', 'b', 'c']);
    expect(component.hasMore()).toBe(false);
  });

  it('does not re-request on every change detection', () => {
    serviceStub.readTimelinePage.mockImplementation(() => of(page(['a'], 'cursor-2')));

    fixture.detectChanges();
    const callsAfterFirst = serviceStub.readTimelinePage.mock.calls.length;

    // A second detectChanges must not re-fire the load effect.
    fixture.detectChanges();
    fixture.detectChanges();

    expect(serviceStub.readTimelinePage.mock.calls.length).toBe(callsAfterFirst);
  });

  it('keeps loaded items and offers a retry after a failed page', () => {
    // 1st call (effect on detectChanges): page with cursor.
    // 2nd call (manual loadNextPage): network error.
    serviceStub.readTimelinePage
      .mockReturnValueOnce(of(page(['a'], 'cursor-2')))
      .mockReturnValueOnce(throwError(() => new Error('network')));

    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual(['a']);

    component.loadNextPage();
    fixture.detectChanges();

    expect(component.pageFailed()).toBe(true);
    expect(component.items().map(i => i.eventId)).toEqual(['a']);
    expect(nativeText()).toContain('No se pudo cargar más');
    expect(nativeText()).toContain('Reintentar');
  });

  it('recovers on retry after a failed page', () => {
    serviceStub.readTimelinePage
      .mockReturnValueOnce(of(page(['a'], 'cursor-2')))
      .mockReturnValueOnce(throwError(() => new Error('network')))
      .mockReturnValueOnce(of(page(['b'], null)));

    fixture.detectChanges();

    component.loadNextPage();

    expect(component.pageFailed()).toBe(true);

    component.loadNextPage();

    expect(component.pageFailed()).toBe(false);
    expect(component.items().map(i => i.eventId)).toEqual(['a', 'b']);
    expect(component.hasMore()).toBe(false);
  });

  it('discards a stale page after a filter change', () => {
    serviceStub.readTimelinePage
      .mockReturnValueOnce(of(page(['a'], 'cursor-2')))
      .mockReturnValueOnce(of(page(['x'], 'cursor-3')));

    fixture.detectChanges();

    expect(component.items().map(i => i.eventId)).toEqual(['a']);

    // A filter change resets the timeline; the in-flight page for the old filter
    // must not pollute the new one.
    component.onFiltersChanged({ type: 'AI_RESPONSE', confidence: null });

    expect(component.items().map(i => i.eventId)).toEqual(['x']);
  });

  it('resets the timeline on a filter change', () => {
    // 1st call (effect on detectChanges): page 1 with cursor.
    // 2nd call (manual loadNextPage): page 2, last page (null cursor).
    // 3rd call (onFiltersChanged → loadFirstPage): new query, page 1.
    serviceStub.readTimelinePage
      .mockReturnValueOnce(of(page(['a', 'b'], 'cursor-2')))
      .mockReturnValueOnce(of(page(['c'], null)))
      .mockReturnValueOnce(of(page(['x'], null)));

    fixture.detectChanges();

    component.loadNextPage();

    expect(component.items().map(i => i.eventId)).toEqual(['a', 'b', 'c']);
    expect(component.hasMore()).toBe(false);

    component.onFiltersChanged({ type: null, confidence: 'ATTESTED' });

    expect(component.items().map(i => i.eventId)).toEqual(['x']);
    expect(component.hasMore()).toBe(false);
  });

  it('does not loop when the attempt is ready but has no events', () => {
    serviceStub.readTimelinePage.mockReturnValue(of(page([], null)));

    fixture.detectChanges();

    const calls = serviceStub.readTimelinePage.mock.calls.length;

    component.loadNextPage();
    component.loadNextPage();

    expect(serviceStub.readTimelinePage.mock.calls.length).toBe(calls);
  });

  it('shows the load-more affordance while there are more pages', () => {
    serviceStub.readTimelinePage.mockReturnValue(of(page(['a'], 'cursor-2')));

    fixture.detectChanges();

    expect(component.hasMore()).toBe(true);
    expect(nativeText()).toContain('Cargar más eventos');
  });
});
