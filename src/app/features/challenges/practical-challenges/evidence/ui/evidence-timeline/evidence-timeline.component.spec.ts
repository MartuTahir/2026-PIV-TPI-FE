import { formatDate } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';

import { vi } from 'vitest';

import { GenericIcon } from '@2026-p4-fe/ui';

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

  /** Paints the virtual rows: the viewport only renders them once it has a height. */
  const renderRows = async (count = 1): Promise<void> => {
    const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
      .componentInstance as CdkVirtualScrollViewport;
    Object.defineProperty(viewport.elementRef.nativeElement, 'clientHeight', { value: 500 });
    viewport.checkViewportSize();
    viewport.setRenderedRange({ start: 0, end: count });
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
    fixture.detectChanges();
  };

  afterEach(() => {
    try {
      fixture.destroy();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('names the subject of a fact in its row, not only its type', async () => {
    render([
      item({
        preview: {
          subject: 'src/Main.java',
          detail: 'MODIFY',
          addedLines: 4,
          removedLines: 2,
          lines: null,
          characters: null,
          bytes: null,
          applied: null,
        },
      }),
    ]);
    await renderRows();

    const row = (fixture.nativeElement as HTMLElement).querySelector('.timeline__row');
    expect(row?.querySelector('.timeline__subject')?.textContent).toContain('src/Main.java');
    expect(row?.querySelector('.timeline__qualifier')?.textContent).toContain('Modificación');
    expect(row?.querySelector('.timeline__qualifier')?.textContent).toContain('+4');
    // The type stays visible as its own label, so group > type > fact reads in order.
    expect(row?.querySelector('.timeline__kind')?.textContent).toContain(
      'Cambio de archivo capturado',
    );
  });

  it('falls back to the event type when the record carries no preview', async () => {
    render([item({ preview: null })]);
    await renderRows();

    const row = (fixture.nativeElement as HTMLElement).querySelector('.timeline__row');
    expect(row?.querySelector('.timeline__subject')?.textContent).toContain(
      'Cambio de archivo capturado',
    );
    expect(row?.querySelector('.timeline__kind')).toBeNull();
  });

  it('filters the list and chronology by the five shared evidence groups', () => {
    render([
      item({ eventId: 'file', type: 'FILE_CHANGED' }),
      item({ eventId: 'session', type: 'SESSION_STARTED' }),
      item({ eventId: 'run', type: 'RUN_FINISHED' }),
      item({ eventId: 'ai', type: 'AI_RESPONSE' }),
      item({ eventId: 'quality', type: 'BATCH_REJECTED' }),
    ]);
    expect(component.groupOptions().length).toBe(5);
    for (const [group, id] of [
      ['workspace', 'file'],
      ['connection', 'session'],
      ['execution', 'run'],
      ['ai', 'ai'],
      ['quality', 'quality'],
    ]) {
      fixture.componentRef.setInput('groupSelections', [group]);
      fixture.detectChanges();
      expect(component.eventDots().map(dot => dot.key)).toEqual([id]);
    }
    fixture.componentRef.setInput('groupSelections', []);
    fixture.detectChanges();
    expect(component.eventDots().length).toBe(5);
  });

  it('explains each current event icon above the chronology rather than showing confidence keys', () => {
    render([
      item({ eventId: 'connection', type: 'SESSION_STARTED' }),
      item({ eventId: 'workspace', type: 'FILE_CHANGED' }),
      item({ eventId: 'execution', type: 'RUN_STARTED' }),
      item({ eventId: 'ai', type: 'AI_REQUEST' }),
      item({ eventId: 'quality', type: 'BATCH_REJECTED' }),
    ]);
    const legend = (fixture.nativeElement as HTMLElement).querySelector('.timeline__legend');
    expect(legend?.tagName).toBe('UL');
    expect(legend?.getAttribute('aria-label')).toBe(
      'Significado de los íconos de la línea de tiempo',
    );
    const legendIcons = fixture.debugElement
      .query(By.css('.timeline__legend'))
      .queryAll(By.directive(GenericIcon))
      .map(icon => (icon.componentInstance as GenericIcon).name());
    for (const entry of component.iconLegend()) {
      expect(legendIcons).toContain(entry.icon);
      expect(legend?.textContent).toContain(entry.name);
    }
    expect(legend?.textContent).toContain('Eventos cercanos (×N)');
    expect(legend?.querySelector('.timeline__legend-mark')).toBeNull();
    expect(legend?.textContent).not.toContain('Comprobado por el servidor');
  });

  it('uses the clustered-events icon instead of implying all nearby events belong to the first group', () => {
    render([
      item({ eventId: 'file', type: 'FILE_CHANGED' }),
      item({ eventId: 'request', type: 'AI_REQUEST' }),
    ]);
    const root = fixture.nativeElement as HTMLElement;
    expect(component.chartMarkers()[0].count).toBe(2);
    const icon = fixture.debugElement.query(By.css('.timeline__dot--cluster generic-icon'));
    expect((icon.componentInstance as GenericIcon).name()).toBe('more-vertical');
    expect(root.querySelector('.timeline__dot--cluster')?.getAttribute('aria-label')).toContain(
      '2 eventos cercanos',
    );
  });

  it('keeps pagination available when a selected group has no loaded events yet', () => {
    fixture.componentRef.setInput('hasMore', true);
    render([item()]);
    const next = vi.fn();
    component.loadMore.subscribe(next);
    fixture.componentRef.setInput('groupSelections', ['ai']);
    fixture.detectChanges();
    expect(component.rows()).toEqual([]);
    expect(text()).toContain('cargados');
    expect(text()).not.toContain('historia completa');
    component.onScrolledIndex(0);
    expect(next).toHaveBeenCalled();
  });

  it('reveals only the selected group types and never shows a confidence select', () => {
    render([item()]);
    fixture.componentRef.setInput('availableTypes', ['FILE_CHANGED', 'RUN_STARTED']);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const filters = root.querySelector('.timeline__filters');
    expect(filters?.querySelectorAll('generic-popover').length).toBe(1);
    expect(filters?.querySelector('.timeline__filter-label')?.textContent).toContain('Grupo');
    expect(filters?.querySelector('generic-icon[name="chevron"]')).not.toBeNull();
    expect(root.querySelector('.timeline__filters')).toBe(filters);
    fixture.componentRef.setInput('groupSelections', ['execution']);
    fixture.detectChanges();
    expect(filters?.querySelectorAll('generic-popover').length).toBe(2);
    expect(filters?.querySelectorAll('.timeline__filter-trigger').length).toBe(2);
    expect(component.typeOptions().some(option => option.value === 'RUN_STARTED')).toBe(true);
    expect(component.typeOptions().some(option => option.value === 'FILE_CHANGED')).toBe(false);
    expect(root.querySelector('generic-select[label="Confianza"]')).toBeNull();
    fixture.componentRef.setInput('groupSelections', []);
    fixture.detectChanges();
    expect(filters?.querySelectorAll('generic-popover').length).toBe(1);
  });

  it('offers only recorded types and retains range-wide options when a filtered page is empty', () => {
    render([item()]);
    fixture.componentRef.setInput('availableTypes', [
      'FILE_CHANGED',
      'RUN_FINISHED',
      'FUTURE_EVENT',
    ]);
    fixture.detectChanges();
    expect(component.groupOptions().map(option => option.value)).toEqual([
      'workspace',
      'execution',
      'quality',
    ]);
    expect(component.typeOptions().map(option => option.value)).toEqual([
      'FILE_CHANGED',
      'RUN_FINISHED',
      'FUTURE_EVENT',
    ]);
    fixture.componentRef.setInput('groupSelections', ['workspace', 'execution']);
    fixture.componentRef.setInput('items', []);
    fixture.detectChanges();
    expect(component.typeOptions().map(option => option.value)).toEqual([
      'FILE_CHANGED',
      'RUN_FINISHED',
    ]);
    expect(component.typeOptions().some(option => option.value === 'SESSION_REVOKED')).toBe(false);
    expect(component.groupOptions().length).toBe(3);
  });

  it('clears the server type when returning to all groups or selecting an incompatible group', () => {
    render([item()]);
    component.onGroupChange('workspace');
    fixture.componentRef.setInput('typeFilter', 'FILE_CHANGED');
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    component.onGroupChange('');
    component.onGroupChange('execution');
    expect(emitted).toEqual([
      { type: null, types: [], groups: [], confidence: null },
      { type: null, types: [], groups: ['execution'], confidence: null },
    ]);
  });

  it('offers contextual event help outside the row selection button', async () => {
    render([item()]);
    const root = fixture.nativeElement as HTMLElement;
    const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
      .componentInstance as CdkVirtualScrollViewport;
    Object.defineProperty(viewport.elementRef.nativeElement, 'clientHeight', { value: 500 });
    viewport.checkViewportSize();
    viewport.setRenderedRange({ start: 0, end: 1 });
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
    fixture.detectChanges();
    const help = root.querySelector('app-evidence-event-help');
    expect(help).not.toBeNull();
    expect(help?.closest('.timeline__row-hit')).toBeNull();
    expect(
      help?.closest('.timeline__actions')?.querySelector('app-evidence-entry-detail-action'),
    ).not.toBeNull();
    expect(root.querySelector('.timeline__summary')?.textContent).toBe(
      'Cambio de archivo capturado',
    );
    expect(root.querySelector('.timeline__summary')?.textContent).not.toContain('Origen');
    expect(root.querySelector('.timeline__labels app-confidence-label')).not.toBeNull();
    expect(root.querySelector('button button')).toBeNull();
  });

  it('groups nearby chronology markers without dropping events from the list', () => {
    render([
      item({ eventId: 'first', serverTs: '2026-01-01T00:00:00Z' }),
      item({ eventId: 'second', serverTs: '2026-01-01T00:00:01Z' }),
      item({ eventId: 'last', serverTs: '2026-01-01T01:00:00Z' }),
    ]);
    expect(component.rows().length).toBe(3);
    expect(component.chartMarkers().length).toBe(2);
    expect(component.chartMarkers()[0].count).toBe(2);
    expect(component.chartMarkers()[0].rowIndex).toBe(0);
    expect(component.chartMarkers()[0].ariaLabel).toContain('2 eventos');
  });

  it('keeps a single instant centered with a readable session band and a useful time scale', () => {
    render([item()]);
    expect(component.eventDots()[0].position).toBe(50);
    expect(component.sessionBands()[0].width).toBeGreaterThanOrEqual(14);
    expect(component.timelineTicks().length).toBeGreaterThan(0);
    expect(component.chartMarkers()[0].name).toContain('Cambio de archivo');
    expect(component.chartMarkers()[0].icon).toBe('folder');
    expect(component.viewportContentHeight()).toBe(component.rowHeight() + 2);
  });

  it('omits the finished pager instead of reserving a footer row', () => {
    render([item()]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.timeline__pager')).toBeNull();
  });

  it('opens a resizable inline detail pane beside the list without a modal drawer', () => {
    render([item()]);
    fixture.componentRef.setInput('selectedItem', item());
    fixture.componentRef.setInput('detailState', 'ready');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const pane = root.querySelector('.timeline__detail-pane');
    expect(pane).not.toBeNull();
    expect(root.querySelector('generic-drawer')).toBeNull();
    expect(root.querySelector('.timeline__list-col')).not.toBeNull();
    expect(text()).toContain('Origen del registro');
    expect(text()).toContain('Recepción en el servidor');
    expect(text()).toContain('No dice nada sobre la intención');
    expect(pane?.querySelectorAll('.timeline__detail-head').length).toBe(1);
  });

  it('measures the list column, updates row height and cleans up its observer', () => {
    fixture.destroy();
    const callbacks: ResizeObserverCallback[] = [];
    const observe = vi.fn();
    const unobserve = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          callbacks.push(callback);
        }
        observe = observe;
        unobserve = unobserve;
        disconnect = disconnect;
      },
    );
    fixture = TestBed.createComponent(EvidenceTimelineComponent);
    component = fixture.componentInstance;
    render([item()]);
    expect(observe).toHaveBeenCalled();
    const resize = (width: number): void =>
      callbacks.forEach(callback =>
        callback([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver),
      );
    resize(320);
    expect(component.rowHeight()).toBe(176);
    resize(1200);
    expect(component.rowHeight()).toBe(96);
    fixture.destroy();
    expect(unobserve).toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalled();
  });

  it('restores a scrolled list after appending rather than moving the reader to the start', () => {
    render([item()]);
    const viewport = component.viewport()!;
    vi.spyOn(viewport, 'getOffsetToRenderedContentStart').mockReturnValue(96);
    vi.spyOn(viewport, 'getRenderedRange').mockReturnValue({ start: 1, end: 2 });
    const scroll = vi.spyOn(viewport, 'scrollToIndex').mockImplementation(() => undefined);
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.push(callback);
      return frames.length;
    });
    component.savePosition();
    render([item(), item({ eventId: 'evt-2' })]);
    frames.forEach(callback => callback(0));
    expect(scroll).toHaveBeenCalledWith(1, 'auto');
  });

  it('renders an empty time window, trailing gaps and confidence changes without inventing anchors', () => {
    render([]);
    expect(component.sessionBands()).toEqual([]);
    expect(component.timelineTicks()).toEqual([]);
    fixture.componentRef.setInput('gaps', [gap()]);
    fixture.detectChanges();
    expect(component.rows()).toEqual([{ kind: 'gap', gap: gap() }]);
    expect(component.flagCountLabel(1)).not.toContain('evidencePanel.');
    expect(component.flagCountLabel(2)).not.toContain('evidencePanel.');
    expect(component.clockSkewLabel(null)).not.toContain('evidencePanel.');
  });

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
    const positions = component.eventDots().map(dot => dot.position);
    expect(positions[0]).toBeGreaterThan(0);
    expect(positions[1]).toBeLessThan(100);
    expect(positions[0]).toBeLessThan(positions[1]);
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
    fixture.componentRef.setInput('groupSelections', ['workspace']);
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    component.toggleType('FILE_CHANGED', true);

    expect(emitted).toEqual([
      { type: 'FILE_CHANGED', types: ['FILE_CHANGED'], groups: ['workspace'], confidence: null },
    ]);
  });

  it('clears a filter when the empty option is chosen', () => {
    render([]);
    fixture.componentRef.setInput('groupSelections', ['workspace']);
    fixture.componentRef.setInput('typeSelections', ['FILE_CHANGED']);
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    component.clearTypes();

    expect(emitted).toEqual([{ type: null, types: [], groups: ['workspace'], confidence: null }]);
  });

  it('tracks a row by its event id, never by index (DSH-010)', () => {
    const first = item({ eventId: 'evt-a' });
    const second = item({ eventId: 'evt-b' });

    expect(component.trackRow(0, { kind: 'item', item: first })).toBe('evt-a');
    expect(component.trackRow(0, { kind: 'item', item: second })).toBe('evt-b');
  });

  it('labels a row accessibly with its event name and confidence', () => {
    expect(component.rowLabel({ kind: 'item', item: item() })).toBe(
      'Cambio de archivo capturado · Comprobado por el servidor',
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

  it('keeps signal frames on chart markers and captured rows independently of selection', async () => {
    render([
      item({ eventId: 'evt-flagged', flagCodes: ['CLOCK_SKEW'] }),
      item({ eventId: 'evt-plain', serverTs: '2026-01-01T00:01:00Z' }),
    ]);
    await renderRows(2);

    const rows = (): NodeListOf<HTMLElement> =>
      (fixture.nativeElement as HTMLElement).querySelectorAll('.timeline__row');
    expect(rows()[0].classList.contains('timeline__row--flagged')).toBe(true);
    expect(rows()[1].classList.contains('timeline__row--flagged')).toBe(false);
    expect(component.eventDots().map(dot => dot.highlighted)).toEqual([true, false]);

    fixture.componentRef.setInput('highlightEventId', 'evt-plain');
    fixture.detectChanges();
    fixture.componentRef.setInput('highlightEventId', null);
    fixture.detectChanges();

    expect(rows()[0].classList.contains('timeline__row--flagged')).toBe(true);
    expect(rows()[0].textContent).toContain('1 señal');
    expect(rows()[1].classList.contains('timeline__row--highlighted')).toBe(false);
    expect(component.eventDots().map(dot => dot.highlighted)).toEqual([true, false]);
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
    expect(silence).toBe(`Hueco por latido (${from} a ${to}), Sin explicación registrada`);

    const seq = component.rowLabel({
      kind: 'gap',
      gap: gap({ kind: 'SEQ_GAP', from: 5, to: 9, fromAt: null, toAt: null }),
    });

    expect(seq).toBe('Hueco de secuencia (del 5 al 9), Sin explicación registrada');
  });

  it('carries the active confidence filter when the type changes', () => {
    render([]);
    fixture.componentRef.setInput('groupSelections', ['workspace']);
    fixture.componentRef.setInput('confidenceFilter', 'ATTESTED');
    fixture.detectChanges();
    const emitted: unknown[] = [];
    component.filtersChanged.subscribe(value => emitted.push(value));
    component.toggleType('PTY_COMMAND', true);

    expect(emitted).toEqual([
      {
        type: 'PTY_COMMAND',
        types: ['PTY_COMMAND'],
        groups: ['workspace'],
        confidence: 'ATTESTED',
      },
    ]);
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
