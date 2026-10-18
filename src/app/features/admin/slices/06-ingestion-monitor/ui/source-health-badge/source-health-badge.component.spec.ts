import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SourceHealthStatus, SourceIngestionStats } from '../../data-access/ingestion-event.model';
import {
  describeHealth,
  formatErrorRatio,
  SourceHealthBadgeComponent,
  sourceHealth,
} from './source-health-badge.component';

/** Stats as an older backend sends them: no health fields. */
function buildStats(overrides: Partial<SourceIngestionStats> = {}): SourceIngestionStats {
  return {
    sourceTeam: 'T03',
    lastEventAt: '2026-10-17T14:58:00Z',
    eventsProcessed: 8,
    duplicatesDiscarded: 1,
    deadLettered: 2,
    stale: false,
    minutesSinceLastEvent: 2,
    thresholdMinutes: 15,
    ...overrides,
  };
}

/** Stats with the health fields of S3-18. */
function buildHealthStats(
  healthStatus: SourceHealthStatus,
  overrides: Partial<SourceIngestionStats> = {},
): SourceIngestionStats {
  return buildStats({ eventsLastHour: 8, errorRatio: 0.01, healthStatus, ...overrides });
}

describe('describeHealth', () => {
  it('describeHealth_healthy_returnsUpToDateLightWithTheRule', () => {
    // GIVEN
    const stats = buildHealthStats('HEALTHY');

    // WHEN
    const badge = describeHealth(stats);

    // THEN
    expect(badge).toEqual({
      tone: 'success',
      label: 'Al día',
      detail:
        'Al día: recibió eventos en los últimos 15 min y no más del 5 % de sus eventos fallaron.',
    });
  });

  it('describeHealth_degraded_returnsErrorsLightExplainingTheCumulativeRatio', () => {
    // GIVEN: T03 with 10 events, 2 of them to the DLT
    const stats = buildHealthStats('DEGRADED', { errorRatio: 0.2 });

    // WHEN
    const badge = describeHealth(stats);

    // THEN
    expect(badge).toEqual({
      tone: 'danger',
      label: 'Con errores',
      detail: 'Con errores: más del 5 % de los eventos recibidos fallaron (histórico).',
    });
  });

  it('describeHealth_staleWithAThirtyMinuteThreshold_returnsLateLightWithThatThreshold', () => {
    // GIVEN
    const stats = buildHealthStats('STALE', {
      stale: true,
      minutesSinceLastEvent: 31,
      thresholdMinutes: 30,
    });

    // WHEN
    const badge = describeHealth(stats);

    // THEN
    expect(badge).toEqual({
      tone: 'gold',
      label: 'Atrasado',
      detail: 'Atrasado: más de 30 min sin recibir eventos.',
    });
  });

  it('describeHealth_neverPublished_saysNoEvents', () => {
    // GIVEN
    const stats = buildHealthStats('STALE', {
      lastEventAt: null,
      minutesSinceLastEvent: null,
      stale: true,
      errorRatio: 0,
    });

    // WHEN
    const badge = describeHealth(stats);

    // THEN
    expect(badge.label).toBe('Sin eventos');
    expect(badge.tone).toBe('gold');
    expect(badge.detail).toBe('Sin eventos: esta fuente todavía no publicó ningún evento.');
  });

  it('describeHealth_olderBackendUpToDate_explainsOnlyTheFreshness', () => {
    // GIVEN
    const stats = buildStats();

    // WHEN
    const badge = describeHealth(stats);

    // THEN
    expect(badge.label).toBe('Al día');
    expect(badge.detail).toBe('Al día: recibió eventos en los últimos 15 min.');
  });
});

describe('sourceHealth', () => {
  it('sourceHealth_olderBackend_derivesItFromTheFreshness', () => {
    expect(sourceHealth(buildStats())).toBe('HEALTHY');
    expect(sourceHealth(buildStats({ stale: true, minutesSinceLastEvent: 16 }))).toBe('STALE');
    expect(sourceHealth(buildStats({ minutesSinceLastEvent: null }))).toBe('STALE');
  });

  it('sourceHealth_sentByTheBackend_trustsIt', () => {
    expect(sourceHealth(buildHealthStats('DEGRADED'))).toBe('DEGRADED');
  });

  it('sourceHealth_unknownValueOnTheWire_derivesItInstead', () => {
    // GIVEN
    const stats = buildStats({ healthStatus: 'UNKNOWN' as SourceHealthStatus, stale: true });

    // WHEN / THEN
    expect(sourceHealth(stats)).toBe('STALE');
  });
});

describe('formatErrorRatio', () => {
  it('formatErrorRatio_ratios_readAsPercentWithTwoDecimalsAtMost', () => {
    expect(formatErrorRatio(0.2)).toBe('20 %');
    expect(formatErrorRatio(1 / 30)).toBe('3,33 %');
    expect(formatErrorRatio(0.0501)).toBe('5,01 %');
    expect(formatErrorRatio(1)).toBe('100 %');
    expect(formatErrorRatio(0)).toBe('0 %');
  });
});

describe('SourceHealthBadgeComponent', () => {
  let fixture: ComponentFixture<SourceHealthBadgeComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SourceHealthBadgeComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SourceHealthBadgeComponent);
  });

  it('render_degradedTriggerFocused_showsTheLabelAsTextAndTheRuleAsDescription', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', buildHealthStats('DEGRADED', { errorRatio: 0.2 }));
    fixture.detectChanges();
    const trigger = element().querySelector('button.trigger');

    // WHEN
    trigger?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();

    // THEN: the kit links the open tooltip to the button, once
    expect(trigger?.getAttribute('type')).toBe('button');
    expect(trigger?.textContent).toContain('Con errores');
    const tooltip = element().querySelector('[role="tooltip"]');
    expect(tooltip?.textContent).toBe(
      'Con errores: más del 5 % de los eventos recibidos fallaron (histórico).',
    );
    expect(trigger?.getAttribute('aria-describedby')).toBe(tooltip?.id);
  });

  it('tooltip_triggerFocused_showsTheRuleAndEscapeHidesIt', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', buildHealthStats('STALE', { stale: true }));
    fixture.detectChanges();
    expect(element().querySelector('[role="tooltip"]')).toBeNull();
    const trigger = element().querySelector('button.trigger');

    // WHEN
    trigger?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(element().querySelector('[role="tooltip"]')?.textContent).toBe(
      'Atrasado: más de 15 min sin recibir eventos.',
    );

    // WHEN
    trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(element().querySelector('[role="tooltip"]')).toBeNull();
  });

  it('tooltip_triggerTapped_focusesItSoTheRuleOpensOnTouch', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', buildHealthStats('HEALTHY'));
    fixture.detectChanges();
    const trigger = element().querySelector<HTMLButtonElement>('button.trigger');

    // WHEN
    trigger?.click();
    fixture.detectChanges();

    // THEN
    expect(document.activeElement).toBe(trigger);
    expect(element().querySelector('[role="tooltip"]')?.textContent).toContain('Al día');
  });
});
