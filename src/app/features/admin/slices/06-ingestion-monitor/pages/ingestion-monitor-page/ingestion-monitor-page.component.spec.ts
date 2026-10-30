import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import {
  failure,
  MonitorFakes,
  monitorFakes,
  overview,
  page,
  sourceOverview,
} from '../../testing/ingestion-monitor.testing';
import {
  IngestionMonitorPageComponent,
  MONITOR_REFRESH_MS,
} from './ingestion-monitor-page.component';

describe('IngestionMonitorPageComponent', () => {
  let fixture: ComponentFixture<IngestionMonitorPageComponent>;
  let fakes: MonitorFakes;

  async function createFixture(team = ''): Promise<void> {
    fakes = monitorFakes();
    await TestBed.configureTestingModule({
      imports: [IngestionMonitorPageComponent],
      providers: [
        { provide: IngestionMonitorService, useValue: fakes.service },
        provideRouter([]),
        provideSpanishI18n(),
      ],
    })
      .overrideComponent(IngestionMonitorPageComponent, {
        set: {
          providers: [
            {
              provide: CourseLookupService,
              useValue: { names: signal<ReadonlyMap<string, string>>(new Map()), request: vi.fn() },
            },
          ],
        },
      })
      .compileComponents();
    fixture = TestBed.createComponent(IngestionMonitorPageComponent);
    fixture.componentRef.setInput('team', team);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  afterEach(() => vi.useRealTimers());

  it('init_overviewLoading_showsBusyStatus', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.overview.set({ isLoading: true });
    fixture.detectChanges();

    // THEN
    const busy = (fixture.nativeElement as HTMLElement).querySelector('[aria-busy="true"]');
    expect(busy).not.toBeNull();
  });

  it('overview_loaded_showsEverySourceEvenDisabledOnes', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.overview.set({
      value: overview([
        sourceOverview({ sourceTeam: 'T03', status: 'FAILING', openFailures: 4, failures: 4 }),
        sourceOverview({
          sourceTeam: 'T07',
          topic: 'llm.events',
          status: 'DISABLED',
          enabled: false,
          disabledReason: 'FLAG_OFF',
          connection: 'NO_LISTENER',
          lastEventAt: null,
        }),
      ]),
    });
    fakes.failures.set({ value: page([failure()]) });
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Con errores');
    expect(text()).toContain('Apagada');
    expect(text()).toContain('La recepción de eventos de esta fuente está apagada');
    expect(text()).toContain('Nunca envió eventos');
    expect(text()).toContain('1 de 2');
  });

  it('sourceAction_opensTheListAndTakesTheReaderDownToIt', async () => {
    // GIVEN
    await createFixture();
    fakes.overview.set({ value: overview([sourceOverview({ sourceTeam: 'T03' })]) });
    fixture.detectChanges();
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;

    // WHEN
    (
      fixture.componentInstance as unknown as {
        onSourceAction: (event: { sourceTeam: string; action: 'history' }) => void;
      }
    ).onSourceAction({ sourceTeam: 'T03', action: 'history' });
    fixture.detectChanges();
    await fixture.whenStable();

    // THEN
    const panel = (fixture.nativeElement as HTMLElement).querySelector('[role="tabpanel"]');
    expect(fixture.componentInstance.activeTab()).toBe('history');
    expect(fixture.componentInstance.sourceTeam()).toBe('T03');
    expect(scrolled).toHaveBeenCalled();
    expect(document.activeElement).toBe(panel);
  });

  it('refresh_isAutomaticWithoutAnUpdateButton', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.overview.set({ value: overview([sourceOverview()]) });
    fixture.detectChanges();

    // THEN
    expect(text()).toMatch(/Actualizado a las \d{2}:\d{2}/);
    expect(text()).not.toContain('se actualiza solo');
    expect(text()).not.toContain('Actualizar');
  });

  it('overview_withoutRecords_showsNoDataInsteadOfZeroPercent', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.overview.set({ value: overview([sourceOverview()], { errorRate: null }) });
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Sin datos');
    expect(text()).not.toContain('0 %');
  });

  it('reloadFails_keepsTheLastOverviewAndSaysItIsStale', async () => {
    // GIVEN
    await createFixture();
    fakes.overview.set({ value: overview([sourceOverview({ status: 'ACTIVE' })]) });
    fixture.detectChanges();

    // WHEN
    fakes.overview.set({ error: new Error('down') });
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Funcionando');
    expect(text()).toContain('No se pudo actualizar');
  });

  it('periodChangeThenReadFails_showsNoFigureOfThePreviousPeriod', async () => {
    // GIVEN the figures of 24 h on screen
    await createFixture();
    fakes.overview.set({ value: overview([sourceOverview({ status: 'ACTIVE' })]) });
    fixture.detectChanges();

    // WHEN the admin picks 7 days and that read fails
    fixture.componentInstance.period.set('7d');
    fixture.detectChanges();
    expect(text()).not.toContain('Funcionando');
    fakes.overview.set({ error: new Error('down') });
    fixture.detectChanges();

    // THEN nothing of 24 h stays under "7 days": the error is the one of a first read
    expect(text()).not.toContain('Funcionando');
    expect(text()).toContain('No se pudo cargar el estado de los eventos');
  });

  it('overviewNeverLoads_showsTheErrorWithRetry', async () => {
    // GIVEN
    await createFixture();

    // WHEN
    fakes.overview.set({ error: new Error('down') });
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('No se pudo cargar el estado de los eventos');
  });

  it('routeTeam_opensTheHistoryFilteredBySource', async () => {
    // GIVEN / WHEN
    await createFixture('T02');
    fakes.overview.set({ value: overview([sourceOverview({ sourceTeam: 'T02' })]) });
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.activeTab()).toBe('history');
    expect(fixture.componentInstance.sourceTeam()).toBe('T02');
  });

  it('period_isTheChosenWindowEndingNow', async () => {
    // GIVEN
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-10-28T12:00:00.500Z'));
    await createFixture();

    // WHEN
    const from = fakes.overviewFrom[0]();

    // THEN
    expect(from).toBe('2026-10-27T12:00:00.000Z');
  });

  it('polling_movesThePeriodToNowWhileVisible', async () => {
    // GIVEN
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-10-28T12:00:00Z'));
    await createFixture();
    const before = fakes.overviewFrom[0]();

    // WHEN
    vi.setSystemTime(new Date('2026-10-28T12:00:10Z'));
    vi.advanceTimersByTime(MONITOR_REFRESH_MS);

    // THEN
    expect(fakes.overviewFrom[0]()).not.toBe(before);
  });

  it('refreshTwiceInTheSameSecond_reloadsAnyway', async () => {
    // GIVEN
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-10-28T12:00:00Z'));
    await createFixture();

    // WHEN
    fixture.componentInstance.refresh();

    // THEN
    expect(fakes.overview.reloadCalls).toBe(1);
  });
});
