import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { IngestionMonitorPageComponent } from './ingestion-monitor-page.component';

const FRESHNESS_URL = '/api/backoffice/reports/health/freshness';

/** One element of the S3-18 response, in snake_case as the backend sends it. */
interface WireSource {
  source_team: string;
  last_event_at: string | null;
  events_processed: number;
  duplicates_discarded: number;
  dead_lettered: number;
  stale: boolean;
  minutes_since_last_event: number | null;
  threshold_minutes: number;
  events_last_hour: number;
  error_ratio: number;
  health_status: string;
}

/** A healthy source that published recently; each test overrides only what it is about. */
function wireSource(overrides: Partial<WireSource>): WireSource {
  const base: WireSource = {
    source_team: 'T03',
    last_event_at: '2026-10-22T14:58:00Z',
    events_processed: 10,
    duplicates_discarded: 0,
    dead_lettered: 0,
    stale: false,
    minutes_since_last_event: 2,
    threshold_minutes: 15,
    events_last_hour: 10,
    error_ratio: 0,
    health_status: 'HEALTHY',
  };
  return { ...base, ...overrides };
}

/**
 * Cross-testing of S3-18 and S3-20 (Bruno) from the wire to the screen: the page with the real
 * service and the real case converter, fed with the values the backend integration tests of
 * S3-18 prove against PostgreSQL. The component specs use fakes of the service, so nothing else
 * checks that what the backend sends is what the lights show.
 */
describe('IngestionMonitorPageComponent health lights from the wire (S3-18, S3-20)', () => {
  let fixture: ComponentFixture<IngestionMonitorPageComponent>;
  let httpTesting: HttpTestingController;

  async function renderWith(body: Partial<WireSource>[]): Promise<void> {
    TestBed.configureTestingModule({
      imports: [IngestionMonitorPageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(IngestionMonitorPageComponent);
    fixture.detectChanges();
    httpTesting.expectOne(FRESHNESS_URL).flush(body);
    await TestBed.inject(ApplicationRef).whenStable();
    fixture.detectChanges();
  }

  function cards(): HTMLElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.source-card'));
  }

  function text(element: HTMLElement): string {
    return element.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  /** The light itself. The card also repeats the status in its "Ver eventos" button, so only the badge counts. */
  function badgeText(card: HTMLElement): string {
    const badge = card.querySelector<HTMLElement>('app-source-health-badge');
    expect(badge).not.toBeNull();
    return text(badge!);
  }

  afterEach(() => {
    httpTesting.verify();
  });

  it('render_backendResponseWithAllStates_showsEachLightWithItsLabelAndTheRightOrder', async () => {
    // GIVEN the states of S3-18: late with errors (STALE wins), never published,
    // with errors and healthy
    await renderWith([
      wireSource({ source_team: 'T02', events_last_hour: 10, health_status: 'HEALTHY' }),
      wireSource({
        source_team: 'T03',
        events_processed: 8,
        dead_lettered: 2,
        events_last_hour: 8,
        error_ratio: 0.2,
        health_status: 'DEGRADED',
      }),
      wireSource({
        source_team: 'T04',
        events_processed: 5,
        dead_lettered: 5,
        stale: true,
        minutes_since_last_event: 45,
        events_last_hour: 0,
        error_ratio: 0.5,
        health_status: 'STALE',
      }),
      wireSource({
        source_team: 'T09',
        last_event_at: null,
        events_processed: 0,
        stale: true,
        minutes_since_last_event: null,
        events_last_hour: 0,
        error_ratio: 0,
        health_status: 'STALE',
      }),
    ]);

    // WHEN
    const rendered = cards();
    const states = rendered.map(card => {
      if (card.classList.contains('is-late')) {
        return 'STALE';
      }
      return card.classList.contains('is-degraded') ? 'DEGRADED' : 'HEALTHY';
    });

    // THEN the cards come late first, then with errors, then healthy
    expect(rendered.length).toBe(4);
    expect(states).toEqual(['STALE', 'STALE', 'DEGRADED', 'HEALTHY']);

    // AND the two late cards keep their order: T04 (late) before T09 (never published)
    expect(badgeText(rendered[0])).toContain('Atrasado');
    expect(badgeText(rendered[1])).toContain('Sin eventos');

    // AND each light says its state in words, never by color alone
    const badges = rendered.map(badgeText).join(' | ');
    expect(badges).toContain('Atrasado');
    expect(badges).toContain('Sin eventos');
    expect(badges).toContain('Con errores');
    expect(badges).toContain('Al día');
  });

  it('render_staleSourceWithManyErrors_showsLateNotDegraded', async () => {
    // GIVEN the backend rule "STALE wins over DEGRADED": 50 % errors but 45 minutes without events
    await renderWith([
      wireSource({
        source_team: 'T04',
        events_processed: 5,
        dead_lettered: 5,
        stale: true,
        minutes_since_last_event: 45,
        error_ratio: 0.5,
        health_status: 'STALE',
      }),
    ]);

    // WHEN
    const [card] = cards();

    // THEN
    expect(card.classList).toContain('is-late');
    expect(card.classList).not.toContain('is-degraded');
    expect(badgeText(card)).toContain('Atrasado');
    expect(badgeText(card)).not.toContain('Con errores');
  });

  it('render_ratioAroundTheFivePercentThreshold_showsTheNumberThatAgreesWithTheLight', async () => {
    // GIVEN the boundary cases the backend proves on PostgreSQL: 5001 of 100000 rounds to 0.0500
    // (HEALTHY) and 501 of 10000 is 0.0501 (DEGRADED). The light itself comes from the backend;
    // the front only shows the number it receives.
    await renderWith([
      wireSource({
        source_team: 'T02',
        events_processed: 94999,
        dead_lettered: 5001,
        error_ratio: 0.05,
        health_status: 'HEALTHY',
      }),
      wireSource({
        source_team: 'T03',
        events_processed: 9499,
        dead_lettered: 501,
        error_ratio: 0.0501,
        health_status: 'DEGRADED',
      }),
    ]);

    // WHEN: the degraded card goes before the healthy one
    const [degraded, healthy] = cards();

    // THEN 0.0501 reads "5,01 %" beside "Con errores", and 0.05 reads "5 %" beside "Al día"
    expect(badgeText(degraded)).toContain('Con errores');
    expect(text(degraded)).toContain('5,01 % de errores');
    expect(text(degraded)).toContain('en la última hora');
    expect(badgeText(healthy)).toContain('Al día');
    expect(text(healthy)).toContain('5 % de errores');
    expect(badgeText(healthy)).not.toContain('Con errores');
  });

  it('render_neverPublishedSource_hidesTheRatesInsteadOfShowingZero', async () => {
    // GIVEN a counter row without events: ratio 0 and 0 events in the last hour on the wire
    await renderWith([
      wireSource({
        source_team: 'T09',
        last_event_at: null,
        events_processed: 0,
        stale: true,
        minutes_since_last_event: null,
        events_last_hour: 0,
        error_ratio: 0,
        health_status: 'STALE',
      }),
    ]);

    // WHEN
    const [card] = cards();

    // THEN "Sin eventos" never sits beside "0 % de errores"
    expect(badgeText(card)).toContain('Sin eventos');
    expect(text(card)).not.toContain('de errores');
    expect(text(card)).not.toContain('en la última hora');
  });

  it('render_backendWithoutHealthFields_derivesTheLightFromTheFreshness', async () => {
    // GIVEN a backend from before S3-18 (no health_status, error_ratio or events_last_hour)
    await renderWith([
      {
        source_team: 'T02',
        last_event_at: '2026-10-22T14:58:00Z',
        events_processed: 3,
        duplicates_discarded: 0,
        dead_lettered: 0,
        stale: false,
        minutes_since_last_event: 1,
        threshold_minutes: 15,
      },
      {
        source_team: 'T03',
        last_event_at: '2026-10-22T10:00:00Z',
        events_processed: 3,
        duplicates_discarded: 0,
        dead_lettered: 0,
        stale: true,
        minutes_since_last_event: 300,
        threshold_minutes: 15,
      },
    ]);

    // WHEN: the late one goes first
    const [late, fresh] = cards();

    // THEN the lights still work and the new counters stay hidden
    expect(badgeText(late)).toContain('Atrasado');
    expect(badgeText(fresh)).toContain('Al día');
    expect(text(fresh)).not.toContain('de errores');
    expect(text(fresh)).not.toContain('en la última hora');
  });
});
