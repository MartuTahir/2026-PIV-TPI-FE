import { formatDate } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceGap, TimelineItem } from '../../evidence-panel.models';
import { EVIDENCE_TIMESTAMP_FORMAT } from '../../evidence-timestamps';
import { EvidenceTimelineComponent, TIMELINE_TYPE_FILTERS } from './evidence-timeline.component';

/** One timeline item, minimal but complete. */
const item = (overrides: Partial<TimelineItem> = {}): TimelineItem => ({
  eventId: 'evt-1',
  sessionId: 's-1',
  type: 'FILE_CHANGED',
  serverTs: '2026-01-01T00:00:00Z',
  clientTs: null,
  confidence: 'ATTESTED',
  confidenceExplanation: 'observed',
  confidenceReferences: [],
  source: 'SERVER',
  summary: 'changed Main.java',
  payloadAvailable: false,
  payloadErased: false,
  flagCodes: [],
  ...overrides,
});

/** One gap, a time-anchored silence by default. */
const gap = (overrides: Partial<EvidenceGap> = {}): EvidenceGap => ({
  kind: 'HEARTBEAT_GAP',
  from: 0,
  to: 0,
  fromAt: '2026-01-01T00:10:00Z',
  toAt: '2026-01-01T00:15:00Z',
  status: 'UNEXPLAINED',
  ...overrides,
});

/**
 * The timeline of DSH-003/DSH-009/DSH-010: it renders each item with its
 * confidence and flags, offers the two filters of CON-502, and exposes the
 * load-more / retry affordances without ever showing a verdict.
 */
describe('EvidenceTimelineComponent', () => {
  let fixture: ComponentFixture<EvidenceTimelineComponent>;
  let component: EvidenceTimelineComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EvidenceTimelineComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvidenceTimelineComponent);
    component = fixture.componentInstance;
  });

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const render = (items: readonly TimelineItem[]): void => {
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
  };

  it('offers the type filters of the real event catalog', () => {
    // A type no producer writes would only return an empty page, so the list
    // mirrors the backend catalog instead of a made-up set.
    expect(TIMELINE_TYPE_FILTERS).toContain('FILE_CHANGED');
    expect(TIMELINE_TYPE_FILTERS).toContain('SESSION_STARTED');
    expect(TIMELINE_TYPE_FILTERS).toContain('GIT_PUSH_ACCEPTED');
    expect(TIMELINE_TYPE_FILTERS).toContain('AI_RESPONSE');
    expect(TIMELINE_TYPE_FILTERS).toContain('EDITOR_PASTE');
    expect(TIMELINE_TYPE_FILTERS).toContain('BATCH_REJECTED');
  });

  it('maps each item to one row, keeping its payload', () => {
    const first = item({ eventId: 'evt-a' });
    render([first]);

    expect(component.rows()).toEqual([{ kind: 'item', item: first }]);
  });

  it('formats the server instant in local time, never the raw ISO string', () => {
    const serverTs = '2026-01-01T00:05:00Z';
    render([item({ serverTs })]);

    const shown = formatDate(serverTs, EVIDENCE_TIMESTAMP_FORMAT, 'es-AR');
    expect(component.timestamp(serverTs)).toBe(shown);
    expect(component.timestamp(serverTs)).not.toContain('T00:05:00Z');
  });

  it('orders loaded events by server time and places them on the horizontal overview', () => {
    render([
      item({ eventId: 'later', serverTs: '2026-01-01T00:20:00Z' }),
      item({ eventId: 'earlier', serverTs: '2026-01-01T00:05:00Z' }),
    ]);

    expect(component.rows()).toEqual([
      { kind: 'item', item: item({ eventId: 'earlier', serverTs: '2026-01-01T00:05:00Z' }) },
      { kind: 'item', item: item({ eventId: 'later', serverTs: '2026-01-01T00:20:00Z' }) },
    ]);
    expect(component.eventDots().map(dot => dot.key)).toEqual(['earlier', 'later']);
    expect(component.eventDots().map(dot => dot.position)).toEqual([0, 100]);
  });

  it('reports the loaded count and the complete-history state', () => {
    render([item()]);
    fixture.componentRef.setInput('hasMore', false);
    fixture.detectChanges();

    expect(text()).toContain('historia completa');
  });

  it('shows the load-more affordance while more pages exist', () => {
    render([item()]);
    fixture.componentRef.setInput('hasMore', true);
    fixture.detectChanges();

    expect(text()).toContain('Cargar más eventos');
  });

  it('shows the retry affordance when the last page failed', () => {
    render([item()]);
    fixture.componentRef.setInput('pageFailed', true);
    fixture.detectChanges();

    expect(text()).toContain('Reintentar');
  });

  it('reports the loading state in the count message', () => {
    render([item()]);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    expect(component.loadedMessage()).toContain('Cargando más eventos');
  });

  it('emits a filter change carrying both filters', () => {
    render([]);
    const emitted: { type: string | null; confidence: string | null }[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    select.value = 'FILE_CHANGED';
    select.dispatchEvent(new Event('change'));

    expect(emitted).toEqual([{ type: 'FILE_CHANGED', confidence: null }]);
  });

  it('clears a filter when the empty option is chosen', () => {
    render([]);
    fixture.componentRef.setInput('typeFilter', 'FILE_CHANGED');
    fixture.detectChanges();
    const emitted: { type: string | null; confidence: string | null }[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    select.value = '';
    select.dispatchEvent(new Event('change'));

    expect(emitted).toEqual([{ type: null, confidence: null }]);
  });

  it('tracks a row by its event id, never by index (DSH-010)', () => {
    const first = item({ eventId: 'evt-a' });
    const second = item({ eventId: 'evt-b' });

    expect(component.trackRow(0, { kind: 'item', item: first })).toBe('evt-a');
    expect(component.trackRow(0, { kind: 'item', item: second })).toBe('evt-b');
  });

  it('labels a row accessibly with its type and summary', () => {
    expect(component.rowLabel({ kind: 'item', item: item() })).toBe(
      'FILE_CHANGED changed Main.java',
    );
  });

  it('detects CLOCK_SKEW for the client-timestamp affordance', () => {
    expect(component.hasClockSkew(item({ flagCodes: [] }))).toBe(false);
    expect(component.hasClockSkew(item({ flagCodes: ['CLOCK_SKEW'] }))).toBe(true);
  });

  it('highlights the flag-selected event row, not by colour alone (#6443)', () => {
    render([item({ eventId: 'evt-1' }), item({ eventId: 'evt-2' })]);
    expect(component.isRowHighlighted('evt-1')).toBe(false);

    fixture.componentRef.setInput('highlightEventId', 'evt-2');
    fixture.detectChanges();

    expect(component.isRowHighlighted('evt-2')).toBe(true);
    expect(component.isRowHighlighted('evt-1')).toBe(false);
  });

  it('does not highlight an event that is not part of the loaded rows', () => {
    render([item({ eventId: 'evt-1' })]);
    fixture.componentRef.setInput('highlightEventId', 'evt-99');
    fixture.detectChanges();

    expect(
      component
        .rows()
        .every(row => row.kind !== 'item' || !component.isRowHighlighted(row.item.eventId)),
    ).toBe(true);
  });

  it('interleaves a time-anchored gap between the events around its window (DSH-003)', () => {
    render([
      item({ eventId: 'evt-a', serverTs: '2026-01-01T00:05:00Z' }),
      item({ eventId: 'evt-b', serverTs: '2026-01-01T00:20:00Z' }),
    ]);
    fixture.componentRef.setInput('gaps', [gap()]);
    fixture.detectChanges();

    expect(component.rows()).toEqual([
      { kind: 'item', item: item({ eventId: 'evt-a', serverTs: '2026-01-01T00:05:00Z' }) },
      { kind: 'gap', gap: gap() },
      { kind: 'item', item: item({ eventId: 'evt-b', serverTs: '2026-01-01T00:20:00Z' }) },
    ]);
  });

  it('places a gap whose window closes before every event at the start', () => {
    render([item({ serverTs: '2026-01-01T00:20:00Z' })]);
    fixture.componentRef.setInput('gaps', [gap({ toAt: '2026-01-01T00:10:00Z' })]);
    fixture.detectChanges();

    expect(component.rows()).toEqual([
      { kind: 'gap', gap: gap({ toAt: '2026-01-01T00:10:00Z' }) },
      { kind: 'item', item: item({ serverTs: '2026-01-01T00:20:00Z' }) },
    ]);
  });

  it('appends a sequence gap, which carries no window, after the events', () => {
    render([item({ eventId: 'evt-a' })]);
    fixture.componentRef.setInput('gaps', [
      gap({ kind: 'SEQ_GAP', from: 5, to: 9, fromAt: null, toAt: null }),
    ]);
    fixture.detectChanges();

    expect(component.rows()).toEqual([
      { kind: 'item', item: item({ eventId: 'evt-a' }) },
      { kind: 'gap', gap: gap({ kind: 'SEQ_GAP', from: 5, to: 9, fromAt: null, toAt: null }) },
    ]);
  });

  it('keeps one row per event when the gap list is empty', () => {
    render([item({ eventId: 'evt-a' }), item({ eventId: 'evt-b' })]);

    expect(component.rows().every(row => row.kind === 'item')).toBe(true);
    expect(component.rows().length).toBe(2);
  });

  it('tracks a gap row by its kind, range, window and status', () => {
    const seqGap = gap({ kind: 'SEQ_GAP', from: 5, to: 9, fromAt: null, toAt: null });
    const silenceB = gap({ fromAt: '2026-01-01T00:30:00Z', toAt: '2026-01-01T00:35:00Z' });

    expect(component.trackRow(0, { kind: 'gap', gap: seqGap })).toBe(
      'gap-SEQ_GAP-5-9---UNEXPLAINED',
    );
    expect(component.trackRow(1, { kind: 'gap', gap: silenceB })).toBe(
      'gap-HEARTBEAT_GAP-0-0-2026-01-01T00:30:00Z-2026-01-01T00:35:00Z-UNEXPLAINED',
    );
  });

  it('labels a gap row accessibly with its kind, range and status', () => {
    const silence = component.rowLabel({ kind: 'gap', gap: gap() });

    const from = formatDate('2026-01-01T00:10:00Z', EVIDENCE_TIMESTAMP_FORMAT, 'es-AR');
    const to = formatDate('2026-01-01T00:15:00Z', EVIDENCE_TIMESTAMP_FORMAT, 'es-AR');
    expect(silence).toBe(`Hueco por latido (${from} a ${to}), UNEXPLAINED`);

    const seq = component.rowLabel({
      kind: 'gap',
      gap: gap({ kind: 'SEQ_GAP', from: 5, to: 9, fromAt: null, toAt: null }),
    });

    expect(seq).toBe('Hueco de secuencia (del 5 al 9), UNEXPLAINED');
  });

  it('carries the active confidence filter when the type changes', () => {
    render([]);
    fixture.componentRef.setInput('confidenceFilter', 'ATTESTED');
    fixture.detectChanges();
    const emitted: { type: string | null; confidence: string | null }[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    select.value = 'PTY_COMMAND';
    select.dispatchEvent(new Event('change'));

    expect(emitted).toEqual([{ type: 'PTY_COMMAND', confidence: 'ATTESTED' }]);
  });

  it('requests the next page when the visible window nears the end', () => {
    render([item(), item({ eventId: 'evt-2' })]);
    fixture.componentRef.setInput('hasMore', true);
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.loadMore.subscribe(() => emitted.push(undefined));

    component.onScrolledIndex(0);

    expect(emitted.length).toBe(1);
  });

  it('never prefetches while a page is already in flight', () => {
    render([item()]);
    fixture.componentRef.setInput('hasMore', true);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.loadMore.subscribe(() => emitted.push(undefined));

    component.onScrolledIndex(0);

    expect(emitted.length).toBe(0);
  });

  it('never prefetches once the timeline is exhausted', () => {
    render([item()]);
    fixture.componentRef.setInput('hasMore', false);
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.loadMore.subscribe(() => emitted.push(undefined));

    component.onScrolledIndex(0);

    expect(emitted.length).toBe(0);
  });

  it('maps the item payload flags to the tri-state of the detail action', () => {
    expect(
      component.detailActionState(item({ payloadAvailable: true, payloadErased: false })),
    ).toBe('available');
    expect(
      component.detailActionState(item({ payloadAvailable: false, payloadErased: true })),
    ).toBe('erased');
    expect(component.detailActionState(item({ payloadAvailable: true, payloadErased: true }))).toBe(
      'erased',
    );
    expect(
      component.detailActionState(item({ payloadAvailable: false, payloadErased: false })),
    ).toBe('unavailable');
  });

  it('opens the detail of the clicked row, and follows the last row clicked', () => {
    const first = item({ eventId: 'evt-a', payloadAvailable: true });
    const second = item({ eventId: 'evt-b', payloadAvailable: true });
    render([first, second]);
    const emitted: TimelineItem[] = [];
    component.detailRequested.subscribe(value => emitted.push(value));

    component.selectRow(0, first);
    component.selectRow(1, second);

    // The detail follows the last click instead of staying pinned to the first.
    expect(emitted.map(value => value.eventId)).toEqual(['evt-a', 'evt-b']);
  });

  it('marks the clicked row on the chart', () => {
    render([item({ eventId: 'evt-a' }), item({ eventId: 'evt-b' })]);

    component.selectRow(1, item({ eventId: 'evt-b' }));

    expect(component.selectedTimelineRow()).toBe(1);
  });

  it('never opens a detail for a row whose payload cannot be read', () => {
    const unavailable = item({ payloadAvailable: false, payloadErased: false });
    render([unavailable]);
    const emitted: TimelineItem[] = [];
    component.detailRequested.subscribe(value => emitted.push(value));

    component.selectRow(0, unavailable);

    // The chart still marks the row; only the read is skipped.
    expect(component.selectedTimelineRow()).toBe(0);
    expect(emitted).toEqual([]);
  });

  it('marks a gap row without opening any detail', () => {
    render([item({ eventId: 'evt-a' })]);
    const emitted: TimelineItem[] = [];
    component.detailRequested.subscribe(value => emitted.push(value));

    component.selectRow(1);

    expect(component.selectedTimelineRow()).toBe(1);
    expect(emitted).toEqual([]);
  });

  it('reports a row picked in the list, so the signal mark can be dropped', () => {
    render([item({ eventId: 'evt-a' })]);
    let selected = 0;
    component.rowSelected.subscribe(() => (selected += 1));

    component.selectRow(0, item({ eventId: 'evt-a' }));

    expect(selected).toBe(1);
  });

  it('reports a dot picked on the chart, so the signal mark can be dropped', () => {
    render([item({ eventId: 'evt-a' })]);
    let selected = 0;
    component.rowSelected.subscribe(() => (selected += 1));

    component.scrollToRow(0);

    // Picking a dot is the professor navigating on their own: the mark must go.
    expect(selected).toBe(1);
  });
});
