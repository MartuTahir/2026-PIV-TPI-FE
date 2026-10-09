import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TimelineItem } from '../../evidence-panel.models';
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

/**
 * The timeline of DSH-003/DSH-009/DSH-010: it renders each item with its
 * confidence and flags, offers the two filters of CON-502, and exposes the
 * load-more / retry affordances without ever showing a verdict.
 */
describe('EvidenceTimelineComponent', () => {
  let fixture: ComponentFixture<EvidenceTimelineComponent>;
  let component: EvidenceTimelineComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EvidenceTimelineComponent] });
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

    expect(component.rows().every(row => !component.isRowHighlighted(row.item.eventId))).toBe(true);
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
});
