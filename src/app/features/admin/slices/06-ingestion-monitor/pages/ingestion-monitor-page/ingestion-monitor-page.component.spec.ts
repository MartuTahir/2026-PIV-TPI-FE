import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { BreadcrumbService } from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';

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
  let courseNames: ReturnType<typeof signal<ReadonlyMap<string, string>>>;
  let requestCourses: ReturnType<typeof vi.fn>;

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
    courseNames = signal<ReadonlyMap<string, string>>(new Map());
    requestCourses = vi.fn();
    await TestBed.configureTestingModule({
      imports: [IngestionMonitorPageComponent],
      providers: [
        { provide: IngestionMonitorService, useValue: serviceStub },
        provideRouter([]),
        provideSpanishI18n(),
      ],
    })
      .overrideComponent(IngestionMonitorPageComponent, {
        set: {
          providers: [
            {
              provide: CourseLookupService,
              useValue: { names: courseNames, request: requestCourses },
            },
          ],
        },
      })
      .compileComponents();
    fixture = TestBed.createComponent(IngestionMonitorPageComponent);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** Shows a source's events, as the `ingestion/:team` route does. */
  function openSource(sourceTeam = 'T03'): void {
    fixture.componentRef.setInput('team', sourceTeam);
    fixture.detectChanges();
  }

  /** Back to the overview, as the `ingestion` route does. */
  function closeSource(): void {
    fixture.componentRef.setInput('team', '');
    fixture.detectChanges();
  }

  it('init_resourcesWithoutValue_defaultsToEmptyLists', async () => {
    // GIVEN / WHEN
    await createFixture({}, {});

    // THEN
    expect(fixture.componentInstance.sourceStats()).toEqual([]);
    expect(fixture.componentInstance.events()).toEqual([]);
  });

  it('overview_dataLoaded_showsOnlyTheSourcesNotTheEvents', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [event] });

    // THEN
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().querySelector('app-ingestion-events-table')).toBeNull();
    expect(element().querySelector('app-freshness-header-badge')).toBeNull();
  });

  it('cardClicked_navigatesToThatSourcesRoute', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    // WHEN
    element().querySelector<HTMLButtonElement>('.source-open')?.click();

    // THEN
    expect(navigate).toHaveBeenCalledWith(['/admin/ingestion', 'T03']);
  });

  it('routeWithTeam_showsThatSourceEventsAndNoBackButton', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN
    openSource();

    // THEN
    expect(capturedSourceTeam?.()).toBe('T03');
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
    expect(element().querySelector('app-ingestion-events-table thead')?.textContent).toContain(
      'Evento',
    );
    expect(element().querySelector('app-ingestion-events-table thead')?.textContent).toContain(
      'Fecha de Registro',
    );
    expect(element().querySelector('app-ingestion-summary-panel')).toBeNull();
    expect(element().querySelector('.view-head generic-title')?.textContent?.trim()).toBe(
      'Desafíos',
    );
    // The "Ingestión" crumb of the top bar is the way back.
    expect(element().textContent).not.toContain('← Temas');

    // WHEN
    closeSource();

    // THEN
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().querySelector('app-ingestion-events-table')).toBeNull();
  });

  it('routeWithTeam_addsTheSourceNameAsTheLastCrumb', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });
    const crumbs = TestBed.inject(BreadcrumbService);
    expect(crumbs.items().map(item => item.label)).not.toContain('Desafíos');

    // WHEN
    openSource();

    // THEN
    expect(crumbs.items().at(-1)?.label).toBe('Desafíos');

    // WHEN
    closeSource();

    // THEN
    expect(crumbs.items().map(item => item.label)).not.toContain('Desafíos');
  });

  it('detail_header_showsTheStateOfTheOpenSource', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN
    openSource();

    // THEN
    expect(element().querySelector('.view-head')?.textContent).toContain('Al día');
  });

  it('detail_header_showsTheSameHealthLightAsTheCardWithItsRule', async () => {
    // GIVEN
    const degraded: SourceIngestionStats = {
      ...stats,
      eventsLastHour: 8,
      errorRatio: 0.2,
      healthStatus: 'DEGRADED',
    };
    await createFixture({ value: [degraded] }, { value: [event] });
    const cardLight = element()
      .querySelector('.source-card app-source-health-badge')
      ?.textContent?.trim();

    // WHEN
    openSource();
    const trigger = element().querySelector('.view-head app-source-health-badge button');
    trigger?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(cardLight).toBe('Con errores');
    expect(trigger?.textContent?.trim()).toBe(cardLight);
    // The kit renders the bubble in an overlay: reach it through the trigger it describes.
    const tooltip = document.getElementById(trigger?.getAttribute('aria-describedby') ?? '');
    expect(tooltip?.textContent).toBe(
      'Con errores: más del 5 % de los eventos recibidos fallaron (histórico).',
    );
  });

  it('overview_freshnessLoading_showsASpinner', async () => {
    // GIVEN / WHEN
    await createFixture({ isLoading: true }, { value: [] });

    // THEN
    expect(element().querySelector('generic-skeleton')).not.toBeNull();
    expect(element().querySelector('app-ingestion-summary-panel')).toBeNull();
  });

  it('overview_freshnessFailed_showsTheError', async () => {
    // GIVEN / WHEN
    await createFixture({ error: new Error('boom') }, { value: [] });

    // THEN
    expect(element().textContent).toContain('No se pudo cargar la frescura por tema.');
    expect(element().querySelector('app-ingestion-summary-panel')).toBeNull();
  });

  it('freshnessReloading_withPreviousValue_keepsTheSourcesInsteadOfSpinner', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats], isLoading: true }, { value: [] });

    // THEN
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().querySelector('generic-skeleton')).toBeNull();
  });

  it('bothViews_dataLoaded_haveNoManualRefreshButton', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [event] });
    const overviewText = element().textContent;
    openSource();

    // THEN: the screens refresh by themselves, so neither offers to do it by hand
    expect(overviewText).not.toContain('Actualizar');
    expect(element().textContent).not.toContain('Actualizar');
  });

  it('sourceOpen_everyRefreshInterval_alsoReloadsItsEventsUntilClosed', async () => {
    // GIVEN
    vi.useFakeTimers();
    try {
      await createFixture({ value: [stats] }, { value: [event] });
      openSource();

      // WHEN
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS * 2);
      closeSource();
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS);

      // THEN
      expect(events.reloadCalls).toBe(2);
      expect(freshness.reloadCalls).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('eventsReloading_withPreviousValue_keepsTheTableInsteadOfSpinner', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });
    openSource();

    // WHEN: the periodic reload is in flight
    events.set({ value: [event], isLoading: true });
    fixture.detectChanges();

    // THEN
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
    expect(element().querySelector('generic-skeleton')).toBeNull();
  });

  it('eventsReloadFails_afterGoodData_keepsTheTableWithANoticeAndRetry', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });
    openSource();

    // WHEN: the periodic reload answers 5xx
    events.set({ error: new Error('503') });
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.events()).toEqual([event]);
    expect(element().querySelector('app-ingestion-events-table')).not.toBeNull();
    expect(element().textContent).toContain('No se pudieron actualizar los eventos');
    expect(element().textContent).not.toContain('No se pudieron cargar los eventos de ingesta.');

    // WHEN
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();
    events.set({ value: [] });
    fixture.detectChanges();

    // THEN
    expect(events.reloadCalls).toBe(1);
    expect(element().textContent).not.toContain('No se pudieron actualizar los eventos');
    expect(fixture.componentInstance.events()).toEqual([]);
  });

  it('eventsLoaded_thenAnotherSourceOpened_showsSpinnerNotTheOldSourceTable', async () => {
    // GIVEN: T03 events on screen
    await createFixture({ value: [stats] }, { value: [event] });
    openSource();

    // WHEN: a real httpResource changes params, so it is loading with no value
    events.set({ isLoading: true });
    openSource('T02');

    // THEN: T03 events are not shown as if they were T02's
    expect(fixture.componentInstance.events()).toEqual([]);
    expect(element().querySelector('app-ingestion-events-table')).toBeNull();
    expect(element().querySelector('generic-skeleton')).not.toBeNull();
  });

  it('tabBackAfterAMissedPeriod_readsEverythingAtOnce', async () => {
    // GIVEN: a source open and a period skipped while the tab was hidden
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    try {
      await createFixture({ value: [stats] }, { value: [event] });
      openSource();
      visibility.mockReturnValue('hidden');
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS);

      // WHEN: the tab comes back, as the browser tells it
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));

      // THEN: no waiting for the next minute
      expect(freshness.reloadCalls).toBe(1);
      expect(events.reloadCalls).toBe(1);
    } finally {
      visibility.mockRestore();
      vi.useRealTimers();
    }
  });

  it('tabBackWithoutAMissedPeriod_readsNothingMore', async () => {
    // GIVEN: the tab hidden for less than a period
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    try {
      await createFixture({ value: [stats] }, { value: [event] });
      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));

      // WHEN
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));

      // THEN: the data on screen is still the latest
      expect(freshness.reloadCalls).toBe(0);
    } finally {
      visibility.mockRestore();
    }
  });

  it('pageDestroyed_tabComesBack_readsNothing', async () => {
    // GIVEN: a period skipped while hidden, then the page left
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    try {
      await createFixture({ value: [stats] }, { value: [event] });
      visibility.mockReturnValue('hidden');
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS);
      fixture.destroy();

      // WHEN
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));

      // THEN: the listener went with the page
      expect(freshness.reloadCalls).toBe(0);
    } finally {
      visibility.mockRestore();
      vi.useRealTimers();
    }
  });

  it('pollingInterval_isConfiguredToFiveSeconds', () => {
    // GIVEN / WHEN / THEN
    expect(FRESHNESS_REFRESH_MS).toBe(5_000);
  });

  it('pageHead_rendersTheTitleWithItsHelpAndDescription', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [event] });

    // THEN: the heading includes a short description and the contextual help
    const title = element().querySelector('.page-head generic-title')?.textContent?.trim();
    expect(title).toBe('Monitor de datos');
    expect(element().querySelector('.page-description')?.textContent?.trim()).toBe(
      'Consultá la actividad reciente, el estado y los errores de cada fuente de eventos.',
    );
  });

  describe('help', () => {
    const triggers = (): HTMLButtonElement[] =>
      Array.from(
        element().querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'),
      );
    const labels = (): (string | null)[] =>
      triggers().map(button => button.getAttribute('aria-label'));

    it('overview_explainsThePageAndTheStateOfEachTopic_oneHelpPerHeading', async () => {
      // GIVEN / WHEN
      await createFixture({ value: [stats] }, { value: [event] });

      // THEN
      expect(labels()).toEqual(['Ayuda: Monitor de datos', 'Ayuda: Estado de cada tema']);
      expect(element().querySelector('.page-head .title-row app-help-hint')).not.toBeNull();
      expect(element().querySelector('.view-head .title-row app-help-hint')).not.toBeNull();
    });

    it('anyView_keepsEachHelpBesideItsHeading_outOfHeadingsAndLabels', async () => {
      // GIVEN
      await createFixture({ value: [stats] }, { value: [event] });

      // WHEN / THEN there are buttons to check, and none sits inside a heading or a label
      expect(triggers().length).toBe(2);
      for (const button of triggers()) {
        expect(button.closest('h1, h2, h3, legend, label, [role="heading"]')).toBeNull();
      }
    });

    it('sourceDetail_keepsOnlyTheHelpOfThePage', async () => {
      // GIVEN
      await createFixture({ value: [stats] }, { value: [event] });

      // WHEN the events of a source are open: its heading is the name of the source
      openSource();

      // THEN
      expect(labels()).toEqual(['Ayuda: Monitor de datos']);
    });

    it('freshnessFailed_keepsBothHelpsWhileTheErrorIsShown', async () => {
      // GIVEN / WHEN the first read of the freshness failed
      await createFixture({ error: new Error('boom') }, {});

      // THEN the help still explains the screen above the error
      expect(labels()).toEqual(['Ayuda: Monitor de datos', 'Ayuda: Estado de cada tema']);
    });

    it('opensTheHelpOfThePage_andReadsItsFirstStep', async () => {
      // GIVEN
      await createFixture({ value: [stats] }, { value: [event] });

      // WHEN
      triggers()[0].click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      // THEN
      const panel = document.querySelector<HTMLElement>('[role="dialog"]');
      expect(panel?.getAttribute('aria-label')).toBe('Monitor de datos');
      expect(panel?.querySelector('.step')?.textContent).toContain(
        'Muestra los eventos que los demás temas de la plataforma le envían al Backoffice',
      );
    });
  });

  it('render_anyView_namesThePageWithOneLevelOneTitleAndSectionsInLevelTwo', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [event] });
    const levels = (): string[] =>
      Array.from(element().querySelectorAll('[role="heading"]')).map(
        heading => heading.getAttribute('aria-level') ?? '',
      );

    // THEN: the overview
    expect(levels()[0]).toBe('1');
    expect(levels().filter(level => level === '1').length).toBe(1);
    expect(
      levels()
        .slice(1)
        .every(level => level === '2'),
    ).toBe(true);

    // WHEN: the detail of a source
    openSource();

    // THEN
    expect(levels().filter(level => level === '1').length).toBe(1);
    expect(
      levels()
        .slice(1)
        .every(level => level === '2'),
    ).toBe(true);
  });

  it('bothViews_loaded_doNotRenderUpdatedText', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [stats] }, { value: [event] });

    // THEN
    expect(element().querySelector('.view-updated')).toBeNull();

    openSource();
    expect(element().querySelector('.view-updated')).toBeNull();
  });

  it('detailView_rendersAppBackLink_pointingAtTheOverview', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN
    openSource();

    // THEN: a real link to the overview, not the kit one whose href reloaded the whole app
    expect(element().querySelector('generic-back-link')).toBeNull();
    const link = element().querySelector('app-back-link a');
    expect(link).not.toBeNull();
    expect(link?.textContent).toContain('Temas');
    expect(link?.getAttribute('href')).toBe('/admin/ingestion');
  });

  it('tabHidden_refreshIntervalElapses_skipsTheReloadUntilItIsVisibleAgain', async () => {
    // GIVEN
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    try {
      await createFixture({ value: [stats] }, { value: [event] });
      openSource();

      // WHEN: the tab goes to the background for a period
      visibility.mockReturnValue('hidden');
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS);

      // THEN
      expect(freshness.reloadCalls).toBe(0);
      expect(events.reloadCalls).toBe(0);

      // WHEN: it comes back
      visibility.mockReturnValue('visible');
      vi.advanceTimersByTime(FRESHNESS_REFRESH_MS);

      // THEN
      expect(freshness.reloadCalls).toBe(1);
      expect(events.reloadCalls).toBe(1);
    } finally {
      visibility.mockRestore();
      vi.useRealTimers();
    }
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

  it('detail_eventsLoading_showsASpinner', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { isLoading: true });

    // WHEN
    openSource();

    // THEN
    expect(element().querySelector('generic-skeleton')).not.toBeNull();
    expect(element().querySelector('app-ingestion-events-table')).toBeNull();
  });

  it('detail_eventsError_retryClicked_reloadsOnlyEvents', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { error: new Error('boom') });
    openSource();
    expect(element().textContent).toContain('No se pudieron cargar los eventos de ingesta.');

    // WHEN
    element().querySelector<HTMLElement>('generic-callout generic-button')?.click();

    // THEN
    expect(events.reloadCalls).toBe(1);
    expect(freshness.reloadCalls).toBe(0);
  });

  it('freshnessError_firstLoad_rendersWithoutThrowing', async () => {
    // GIVEN / WHEN: value() throws while in error, as in the real resource
    await createFixture({ error: new Error('boom') }, { value: [event] });

    // THEN
    expect(fixture.componentInstance.sourceStats()).toEqual([]);
  });

  it('freshnessReloadFails_afterGoodData_keepsLastDataWithANotice', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN: the periodic reload answers 5xx
    freshness.set({ error: new Error('503') });
    fixture.detectChanges();

    // THEN
    expect(element().querySelector('app-ingestion-summary-panel')).not.toBeNull();
    expect(element().textContent).toContain('No se pudo actualizar la frescura');
    expect(element().textContent).not.toContain('No se pudo cargar la frescura por tema.');
    expect(fixture.componentInstance.sourceStats().map(source => source.sourceTeam)).toEqual([
      'T03',
    ]);
  });

  it('freshnessReloadFails_thenRecovers_dropsTheStaleDataNotice', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [] });
    freshness.set({ error: new Error('503') });
    fixture.detectChanges();
    expect(element().textContent).toContain('No se pudo actualizar la frescura');

    // WHEN
    freshness.set({ value: [{ ...stats, minutesSinceLastEvent: 1 }] });
    fixture.detectChanges();

    // THEN
    expect(element().textContent).not.toContain('No se pudo actualizar la frescura');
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

  it('detail_eventsWithoutScope_asksForNoCourseAndShowsNoScopeColumn', async () => {
    // GIVEN
    await createFixture({ value: [stats] }, { value: [event] });

    // WHEN
    openSource();

    // THEN
    expect(requestCourses).not.toHaveBeenCalled();
    expect(element().querySelector('app-ingestion-events-table thead')?.textContent).not.toContain(
      'Alcance',
    );
  });

  it('detail_courseAndPlatformEvents_asksForTheCourseNamesAndShowsThem', async () => {
    // GIVEN
    const courseEvent: IngestedEvent = {
      ...event,
      eventId: 'evt-c',
      scope: 'COURSE',
      courseId: 'C-101',
    };
    const platformEvent: IngestedEvent = {
      ...event,
      eventId: 'evt-p',
      scope: 'PLATFORM',
      courseId: null,
    };
    await createFixture({ value: [stats] }, { value: [courseEvent, platformEvent] });

    // WHEN
    openSource();
    courseNames.set(new Map([['C-101', 'Programación IV']]));
    fixture.detectChanges();

    // THEN
    expect(requestCourses).toHaveBeenCalledWith(new Set(['C-101']));
    const table = element().querySelector('app-ingestion-events-table');
    expect(table?.querySelector('thead')?.textContent).toContain('Alcance');
    expect(table?.querySelector('tbody')?.textContent).toContain('Programación IV');
    expect(table?.querySelector('tbody')?.textContent).toContain('Plataforma / Global');
  });
});
