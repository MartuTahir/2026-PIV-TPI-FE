import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SourceIngestionStats } from '../../data-access/ingestion-event.model';
import {
  describeFreshness,
  IngestionSummaryPanelComponent,
} from './ingestion-summary-panel.component';

function buildStats(overrides: Partial<SourceIngestionStats> = {}): SourceIngestionStats {
  return {
    sourceTeam: 'T03',
    lastEventAt: '2026-09-26T10:00:00Z',
    eventsProcessed: 12,
    duplicatesDiscarded: 2,
    deadLettered: 1,
    stale: false,
    minutesSinceLastEvent: 15,
    thresholdMinutes: 15,
    ...overrides,
  };
}

describe('describeFreshness', () => {
  it('describeFreshness_atThreshold_returnsUpToDateBadge', () => {
    // GIVEN
    const stats = buildStats({ minutesSinceLastEvent: 15, stale: false });

    // WHEN
    const badge = describeFreshness(stats);

    // THEN
    expect(badge).toEqual({ tone: 'success', label: 'Al día · hace 15 min' });
  });

  it('describeFreshness_oneMinuteOverThreshold_returnsStaleBadgeWithThreshold', () => {
    // GIVEN
    const stats = buildStats({ minutesSinceLastEvent: 16, stale: true });

    // WHEN
    const badge = describeFreshness(stats);

    // THEN
    expect(badge).toEqual({ tone: 'gold', label: 'Desactualizado · 16 min (umbral 15 min)' });
  });

  it('describeFreshness_neverPublished_returnsGoldNoEventsBadgeLikeTheHeader', () => {
    // GIVEN
    const stats = buildStats({ lastEventAt: null, minutesSinceLastEvent: null, stale: true });

    // WHEN
    const badge = describeFreshness(stats);

    // THEN
    expect(badge).toEqual({ tone: 'gold', label: 'Sin eventos' });
  });
});

describe('IngestionSummaryPanelComponent', () => {
  let fixture: ComponentFixture<IngestionSummaryPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IngestionSummaryPanelComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionSummaryPanelComponent);
  });

  it('cards_statsGiven_pairsEachSourceWithItsFreshness', () => {
    // GIVEN
    const upToDate = buildStats({ sourceTeam: 'T03' });
    const stale = buildStats({ sourceTeam: 'T02', minutesSinceLastEvent: 40, stale: true });

    // WHEN
    fixture.componentRef.setInput('stats', [upToDate, stale]);
    fixture.detectChanges();

    // THEN
    const cards = fixture.componentInstance.cards();
    expect(cards.map(card => card.stats.sourceTeam)).toEqual(['T03', 'T02']);
    expect(cards[1].freshness.label).toBe('Desactualizado · 40 min (umbral 15 min)');
  });

  it('render_statsGiven_showsSourceBadgeTextAndCounters', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats()]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('T03');
    expect(text).toContain('Al día · hace 15 min');
    expect(text).toContain('12');
  });

  it('render_neverPublished_showsDashAsLastEvent', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({ lastEventAt: null, minutesSinceLastEvent: null, stale: true }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const lastEvent = (fixture.nativeElement as HTMLElement).querySelector('.last-event');
    expect(lastEvent?.textContent).toContain('—');
  });

  it('render_emptyStats_showsEmptyState', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-empty-state')).not.toBeNull();
    expect(element.querySelector('.summary-grid')).toBeNull();
  });
});
