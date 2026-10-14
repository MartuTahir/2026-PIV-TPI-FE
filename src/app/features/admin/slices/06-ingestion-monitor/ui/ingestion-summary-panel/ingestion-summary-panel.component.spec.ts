import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SourceIngestionStats } from '../../data-access/ingestion-event.model';
import {
  describeAge,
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
    expect(badge).toEqual({ tone: 'success', label: 'Al día' });
  });

  it('describeFreshness_oneMinuteOverThreshold_returnsLateBadge', () => {
    // GIVEN
    const stats = buildStats({ minutesSinceLastEvent: 16, stale: true });

    // WHEN
    const badge = describeFreshness(stats);

    // THEN
    expect(badge).toEqual({ tone: 'gold', label: 'Atrasado' });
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

describe('describeAge', () => {
  it('describeAge_minutesHoursAndDays_readsNaturally', () => {
    expect(describeAge(null)).toBe('—');
    expect(describeAge(15)).toBe('hace 15 min');
    expect(describeAge(60)).toBe('hace 1 h');
    expect(describeAge(79)).toBe('hace 1 h 19 min');
    expect(describeAge(3 * 24 * 60 + 5)).toBe('hace 3 d');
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

  it('cards_statsGiven_putsLateSourcesFirstWithTheirFreshness', () => {
    // GIVEN
    const upToDate = buildStats({ sourceTeam: 'T03' });
    const stale = buildStats({ sourceTeam: 'T02', minutesSinceLastEvent: 40, stale: true });

    // WHEN
    fixture.componentRef.setInput('stats', [upToDate, stale]);
    fixture.detectChanges();

    // THEN
    const cards = fixture.componentInstance.cards();
    expect(cards.map(card => card.stats.sourceTeam)).toEqual(['T02', 'T03']);
    expect(cards[0].freshness.label).toBe('Atrasado');
    expect(cards[0].age).toBe('hace 40 min');
    expect(fixture.componentInstance.summaryLabel()).toBe('1 de 2 atrasado');
  });

  it('render_statsGiven_showsSourceBadgeTextAndCounters', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats()]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Desafíos');
    expect(text).not.toContain('T03');
    expect(text).toContain('Al día');
    expect(text).toContain('hace 15 min');
    expect(text).toContain('Todos al día');
    expect(text).toContain('Atrasado: más de 15 min sin recibir eventos.');
    expect(text).toContain('12');
  });

  it('render_knownAndUnknownSources_nameTheKnownOneAndKeepTheUnknownCode', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({ sourceTeam: 'T08' }),
      buildStats({ sourceTeam: 'T99' }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const cards = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.source-card'),
    );
    expect(cards.map(card => card.querySelector('.source-name')?.textContent)).toEqual([
      'Banco',
      'T99',
    ]);
    expect(cards.map(card => card.getAttribute('aria-label'))).toEqual([
      'Ver eventos de Banco',
      'Ver eventos de T99',
    ]);
    expect((fixture.nativeElement as HTMLElement).innerHTML).not.toContain('Dead Letter');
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
    expect(element.querySelector('.source-grid')).toBeNull();
  });

  it('cardClicked_emitsItsSourceTeam', () => {
    // GIVEN
    const opened: string[] = [];
    fixture.componentInstance.sourceSelect.subscribe(team => opened.push(team));
    fixture.componentRef.setInput('stats', [buildStats({ sourceTeam: 'T02' })]);
    fixture.detectChanges();

    // WHEN
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.source-card')
      ?.click();

    // THEN
    expect(opened).toEqual(['T02']);
  });
});
