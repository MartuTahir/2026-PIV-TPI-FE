import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { IngestedEvent, SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import {
  FRESHNESS_REFRESH_MS,
  IngestionMonitorPageComponent,
} from './ingestion-monitor-page.component';

interface FakeResourceState<T> {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource<T> {
  value: () => T | undefined;
  hasValue: () => boolean;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  /** Moves the fake to a new state, e.g. a reload that failed. */
  set: (next: FakeResourceState<T>) => void;
  reloadCalls: number;
}

/**
 * Signal-backed fake of an httpResource. Like the real one, value() throws
 * while the resource is in error, so the specs catch unsafe reads.
 */
function stubResource<T>(initial: FakeResourceState<T>): FakeResource<T> {
  const state = signal(initial);
  const fake: FakeResource<T> = {
    value: (): T | undefined => {
      const current = state();
      if (current.error) {
        throw new Error('Resource is currently in an error state');
      }
      return current.value;
    },
    hasValue: (): boolean => !state().error && state().value !== undefined,
    isLoading: (): boolean => state().isLoading ?? false,
    error: (): unknown => state().error,
    reload: (): boolean => {
      fake.reloadCalls++;
      return true;
    },
    set: (next: FakeResourceState<T>): void => state.set(next),
    reloadCalls: 0,
  };
  return fake;
}

const stats: SourceIngestionStats = {
  sourceTeam: 'T03',
  lastEventAt: '2026-09-26T10:00:00Z',
  eventsProcessed: 12,
  duplicatesDiscarded: 2,
  deadLettered: 1,
  stale: false,
  minutesSinceLastEvent: 3,
  thresholdMinutes: 15,
};

const event: IngestedEvent = {
  eventId: 'evt-1',
  sourceTeam: 'T03',
  topic: 'challenges.results',
  eventType: 'CHALLENGE_COMPLETED',
  producer: 'tema-03-challenges',
  occurredAt: '2026-09-26T09:59:58Z',
  receivedAt: '2026-09-26T10:00:00Z',
};

describe('IngestionMonitorPageComponent', () => {
  let fixture: ComponentFixture<IngestionMonitorPageComponent>;
  let freshness: FakeResource<SourceIngestionStats[]>;
  let events: FakeResource<IngestedEvent[]>;
  let capturedSourceTeam: (() => string) | undefined;

  async function createFixture(
    freshnessState: FakeResourceState<SourceIngestionStats[]>,
    eventsState: FakeResourceState<IngestedEvent[]>,
  ): Promise<void> {
    freshness = stubResource(freshnessState);
    events = stubResource(eventsState);
    const serviceStub = {
      freshnessResource: (): HttpResourceRef<SourceIngestionStats[] | undefined> =>
        freshness as unknown as HttpResourceRef<SourceIngestionStats[] | undefined>,
      eventsResource: (sourceTeam: () => string): HttpResourceRef<IngestedEvent[] | undefined> => {
        capturedSourceTeam = sourceTeam;
        return events as unknown as HttpResourceRef<IngestedEvent[] | undefined>;
      },
    };
    await TestBed.configureTestingModule({
      imports: [IngestionMonitorPageComponent],
      providers: [{ provide: IngestionMonitorService, useValue: serviceStub }],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionMonitorPageComponent);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('init_resourcesWithoutValue_defaultsToEmptyLists', async () => {
    // GIVEN / WHEN
    await createFixture({}, {});

    // THEN
    expect(fixture.componentInstance.sourceStats()).toEqual([]);
    expect(fixture.componentInstance.events()).toEqual([]);
    expect(fixture.componentInstance.sourceOptions()).toEqual([
      { value: '', label: 'Todos los temas' },
    ]);
  });

  it('init_dataLoaded_rendersSummaryAndTable', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [event] });

    // THEN
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
    expect(element().textContent).toContain('Últimos 50 eventos');
  });

  it('header_freshnessLoaded_showsOverallFreshnessBadge', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [] });

    // THEN
    const badge = element().querySelector('header app-freshness-header-badge');
    expect(badge?.textContent).toContain('✓ Datos sincronizados');
  });

  it('header_freshnessLoading_hidesTheBadge', async () => {
    // GIVEN / WHEN
    await createFixture({ isLoading: true }, { value: [] });

    // THEN
    expect(element().querySelector('app-freshness-header-badge')).toBeNull();
  });

  it('header_freshnessFailed_hidesTheBadge', async () => {
    // GIVEN / WHEN
    await createFixture({ error: new Error('boom') }, { value: [] });

    // THEN
    expect(element().querySelector('app-freshness-header-badge')).toBeNull();
  });

  it('freshnessReloading_withPreviousValue_keepsBadgeAndCardsInsteadOfSpinner', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats], isLoading: true }, { value: [] });

    // THEN
    expect(element().querySelector('app-freshness-header-badge')).not.toBeNull();
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().querySelector('generic-spinner')).toBeNull();
  });

  it('refreshClicked_reloadsFreshnessAndEvents', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN
    element().querySelector<HTMLElement>('header generic-button')?.click();

    // THEN
    expect(freshness.reloadCalls).toBe(1);
    expect(events.reloadCalls).toBe(1);
  });

  it('pageOpen_everyRefreshInterval_reloadsFreshnessUntilDestroyed', async () => {
    // GIVEN
    vi.useFakeTimers();
    try {
      await createFixture({ value: [stats] }, { value: [] });

      // WHEN
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS * 2);
      fixture.destroy();
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS);

      // THEN
      expect(freshness.reloadCalls).toBe(2);
      expect(events.reloadCalls).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sourceOptions_statsLoaded_addsOneOptionPerSourceAfterAll', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats, { ...stats, sourceTeam: 'T02' }] }, { value: [] });

    // THEN
    expect(fixture.componentInstance.sourceOptions()).toEqual([
      { value: '', label: 'Todos los temas' },
      { value: 'T03', label: 'T03' },
      { value: 'T02', label: 'T02' },
    ]);
  });

  it('selectedSourceTeam_changed_isForwardedToEventsResource', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });
    expect(capturedSourceTeam?.()).toBe('');

    // WHEN
    fixture.componentInstance.selectedSourceTeam.set('T03');

    // THEN
    expect(capturedSourceTeam?.()).toBe('T03');
  });

  it('init_bothLoading_showsTwoSpinners', async () => {
    // GIVEN / WHEN
    await createFixture({ isLoading: true }, { isLoading: true });

    // THEN
    expect(element().querySelectorAll('generic-spinner').length).toBe(2);
    expect(element().querySelector('app-ingestion-summary-panel')).toBeNull();
  });

  it('freshnessError_eventsOk_showsErrorOnlyForSummary', async () => {
    // GIVEN / WHEN
    await createFixture({ error: new Error('boom') }, { value: [event] });

    // THEN
    expect(element().textContent).toContain('No se pudo cargar la frescura por tema.');
    expect(element().querySelector('app-ingestion-summary-panel')).toBeNull();
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
  });

  it('eventsError_retryClicked_reloadsOnlyEvents', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { error: new Error('boom') });
    expect(element().textContent).toContain('No se pudieron cargar los eventos de ingesta.');

    // WHEN
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();

    // THEN
    expect(events.reloadCalls).toBe(1);
    expect(freshness.reloadCalls).toBe(0);
  });

  it('freshnessError_firstLoad_rendersWithoutThrowingAndKeepsTheEventsTable', async () => {
    // GIVEN / WHEN: value() throws while in error, as in the real resource
    await createFixture({ error: new Error('boom') }, { value: [event] });

    // THEN
    expect(fixture.componentInstance.sourceOptions()).toEqual([
      { value: '', label: 'Todos los temas' },
    ]);
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
  });

  it('freshnessReloadFails_afterGoodData_keepsLastDataWithANotice', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN: the periodic reload answers 5xx
    freshness.set({ error: new Error('503') });
    fixture.detectChanges();

    // THEN
    expect(element().querySelector('app-freshness-header-badge')).not.toBeNull();
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().textContent).toContain('No se pudo actualizar la frescura');
    expect(element().textContent).not.toContain('No se pudo cargar la frescura por tema.');
    expect(fixture.componentInstance.sourceOptions().map(option => option.value)).toEqual([
      '',
      'T03',
    ]);
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
  });

  it('freshnessReloadFails_afterSyncedData_headerBadgeStopsShowingSynced', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [] });
    // Only the visible badge: the hidden detail names the last known status.
    const badge = (): Element | null =>
      element().querySelector('header app-freshness-header-badge generic-badge');
    expect(badge()?.textContent).toContain('✓ Datos sincronizados');

    // WHEN
    freshness.set({ error: new Error('503') });
    fixture.detectChanges();

    // THEN
    expect(badge()?.textContent).toContain('Sin actualizar');
    expect(badge()?.textContent).not.toContain('✓ Datos sincronizados');
  });

  it('freshnessReloadFails_thenRecovers_headerBadgeShowsSyncedAgain', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [] });
    freshness.set({ error: new Error('503') });
    fixture.detectChanges();

    // WHEN
    freshness.set({ value: [{ ...stats, minutesSinceLastEvent: 1 }] });
    fixture.detectChanges();

    // THEN
    const badge = element().querySelector('header app-freshness-header-badge generic-badge');
    expect(badge?.textContent).toContain('✓ Datos sincronizados');
    expect(badge?.textContent).not.toContain('Sin actualizar');
  });

  it('freshnessReloadFails_retryClicked_reloadsAndRecovers', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [] });
    freshness.set({ error: new Error('503') });
    fixture.detectChanges();

    // WHEN
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();
    freshness.set({ value: [{ ...stats, minutesSinceLastEvent: 1 }] });
    fixture.detectChanges();

    // THEN
    expect(freshness.reloadCalls).toBe(1);
    expect(fixture.componentInstance.refreshFailed()).toBe(false);
    expect(fixture.componentInstance.sourceStats()[0].minutesSinceLastEvent).toBe(1);
  });

  it('eventsError_readsEventsWithoutThrowing', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { error: new Error('boom') });

    // THEN
    expect(fixture.componentInstance.events()).toEqual([]);
  });

  it('freshnessError_retryClicked_reloadsFreshness', async () => {
    // GIVEN
    await createFixture({ error: new Error('boom') }, { value: [] });

    // WHEN
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();

    // THEN
    expect(freshness.reloadCalls).toBe(1);
    expect(events.reloadCalls).toBe(0);
  });
});
