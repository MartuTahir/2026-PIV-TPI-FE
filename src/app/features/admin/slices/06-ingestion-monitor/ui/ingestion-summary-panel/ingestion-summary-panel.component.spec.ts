import {
  provideEnglishI18n,
  provideSpanishI18n,
  provideSwitchableI18n,
} from '../../../../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../../../../core/i18n';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SourceIngestionStats } from '../../data-access/ingestion-event.model';
import {
  describeAge,
  IngestionSummaryPanelComponent,
  sourceStatusLabel,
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

describe('describeAge', () => {
  it('describeAge_minutesHoursAndDays_readsNaturally', () => {
    expect(describeAge(null)).toBe('—');
    expect(describeAge(15)).toBe('hace 15 min');
    expect(describeAge(60)).toBe('hace 1 h');
    expect(describeAge(79)).toBe('hace 1 h 19 min');
    expect(describeAge(3 * 24 * 60 + 5)).toBe('hace 3 d');
  });
});

describe('sourceStatusLabel', () => {
  it('sourceStatusLabel_mapsAllHealthStates', () => {
    expect(sourceStatusLabel('HEALTHY')).toBe('Saludable');
    expect(sourceStatusLabel('DEGRADED')).toBe('Con errores');
    expect(sourceStatusLabel('STALE')).toBe('Sin actividad');
  });
});

describe('IngestionSummaryPanelComponent', () => {
  let fixture: ComponentFixture<IngestionSummaryPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IngestionSummaryPanelComponent],
      providers: [provideSpanishI18n()],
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
    expect(cards[0].health).toBe('STALE');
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
    expect(
      cards.map(card => card.querySelector('.source-open')?.getAttribute('aria-label')),
    ).toEqual(['Ver eventos de Banco, estado Saludable', 'Ver eventos de T99, estado Saludable']);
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
    expect(lastEvent?.getAttribute('title')).toBeNull();
    expect(lastEvent?.getAttribute('datetime')).toBeNull();
  });

  it('render_lastEventKnown_keepsItsExactDateInATimeElement', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats({ lastEventAt: '2026-09-26T10:00:00Z' })]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const lastEvent = element.querySelector('time.last-event');
    expect(lastEvent?.getAttribute('datetime')).toBe('2026-09-26T10:00:00Z');
    expect(lastEvent?.getAttribute('title')).toMatch(/^Último evento: 26\/09\/2026 \d{2}:00:00$/);
    expect(element.querySelector('.dead-letters')?.getAttribute('title')).toBe(
      'Eventos que no se pudieron procesar',
    );
  });

  it('render_neverPublishedWithHealthFields_hidesTheRatesBesideNoEvents', () => {
    // GIVEN: the backend sends error_ratio 0 for a source that never published
    fixture.componentRef.setInput('stats', [
      buildStats({
        lastEventAt: null,
        minutesSinceLastEvent: null,
        stale: true,
        eventsProcessed: 0,
        duplicatesDiscarded: 0,
        deadLettered: 0,
        eventsLastHour: 0,
        errorRatio: 0,
        healthStatus: 'STALE',
      }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sin eventos');
    expect(text).not.toContain('de errores');
    expect(text).not.toContain('en la última hora');
  });

  it('summaryLabel_severalLateAndOneDegraded_pluralizesOnlyTheLateOnes', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({ sourceTeam: 'T01', healthStatus: 'HEALTHY' }),
      buildStats({ sourceTeam: 'T02', healthStatus: 'HEALTHY' }),
      buildStats({ sourceTeam: 'T03', healthStatus: 'DEGRADED' }),
      buildStats({ sourceTeam: 'T05', healthStatus: 'HEALTHY' }),
      buildStats({ sourceTeam: 'T07', healthStatus: 'STALE', stale: true }),
      buildStats({ sourceTeam: 'T08', healthStatus: 'STALE', stale: true }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.summaryLabel()).toBe('2 de 6 atrasados y 1 con errores');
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
      .querySelector<HTMLButtonElement>('.source-open')
      ?.click();

    // THEN
    expect(opened).toEqual(['T02']);
  });

  it('render_cardOpenHint_showsEventStatus', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({ sourceTeam: 'T01', healthStatus: 'HEALTHY' }),
      buildStats({ sourceTeam: 'T03', healthStatus: 'DEGRADED', errorRatio: 0.2 }),
      buildStats({ sourceTeam: 'T08', healthStatus: 'STALE', stale: true }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const hints = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.open-hint'),
    ).map(el => el.textContent?.trim());
    expect(hints).toContain('Ver eventos (Saludable) →');
    expect(hints).toContain('Ver eventos (Con errores) →');
    expect(hints).toContain('Ver eventos (Sin actividad) →');
  });

  it('cards_degradedSource_goesAfterTheLateOnesAndBeforeTheHealthyOnes', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({ sourceTeam: 'T01', healthStatus: 'HEALTHY', errorRatio: 0 }),
      buildStats({ sourceTeam: 'T03', healthStatus: 'DEGRADED', errorRatio: 0.2 }),
      buildStats({ sourceTeam: 'T08', healthStatus: 'STALE', stale: true }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const cards = fixture.componentInstance.cards();
    expect(cards.map(card => card.stats.sourceTeam)).toEqual(['T08', 'T03', 'T01']);
    expect(fixture.componentInstance.summaryLabel()).toBe('1 de 3 atrasado y 1 con errores');
  });

  it('summaryLabel_onlyDegradedSources_countsThemWithErrors', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({ sourceTeam: 'T01', healthStatus: 'HEALTHY' }),
      buildStats({ sourceTeam: 'T03', healthStatus: 'DEGRADED' }),
      buildStats({ sourceTeam: 'T08', healthStatus: 'DEGRADED' }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const summary = (fixture.nativeElement as HTMLElement).querySelector('.sources-summary');
    expect(summary?.textContent?.trim()).toBe('2 de 3 con errores');
    expect(summary?.classList).toContain('needs-attention');
  });

  it('render_healthFieldsSent_showsEventsPerHourErrorRatioAndTheLight', () => {
    // GIVEN: T03 with 10 events, 2 of them to the DLT
    fixture.componentRef.setInput('stats', [
      buildStats({
        eventsProcessed: 8,
        deadLettered: 2,
        eventsLastHour: 8,
        errorRatio: 0.2,
        healthStatus: 'DEGRADED',
      }),
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const card = (fixture.nativeElement as HTMLElement).querySelector('.source-card');
    const text = card?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Con errores');
    expect(text).toContain('8 en la última hora');
    expect(text).toContain('20 % de errores (histórico)');
    expect(card?.classList).toContain('is-degraded');
  });

  it('render_olderBackendWithoutHealthFields_showsNeitherRatioNorEventsPerHour', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats()]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Al día');
    expect(text).not.toContain('en la última hora');
    expect(text).not.toContain('de errores');
    const [card] = fixture.componentInstance.cards();
    expect(card.eventsLastHour).toBeNull();
    expect(card.errorRatio).toBeNull();
  });

  it('healthLight_clicked_opensItsTooltipAndDoesNotEmitTheSource', () => {
    // GIVEN
    const opened: string[] = [];
    fixture.componentInstance.sourceSelect.subscribe(team => opened.push(team));
    fixture.componentRef.setInput('stats', [
      buildStats({ healthStatus: 'STALE', stale: true, minutesSinceLastEvent: 40 }),
    ]);
    fixture.detectChanges();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'app-source-health-badge button',
    );

    // WHEN
    trigger?.click();
    trigger?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(opened).toEqual([]);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="tooltip"]')?.textContent,
    ).toBe('Atrasado: más de 15 min sin recibir eventos.');
  });

  it('viewMode_initiallyCards_rendersCardsGrid', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats()]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.viewMode()).toBe('cards');
    expect(element.querySelector('.source-grid')).not.toBeNull();
    expect(element.querySelector('generic-table')).toBeNull();
    expect(element.querySelector('generic-view-toggle')).not.toBeNull();
  });

  it('viewMode_switchedToList_rendersGenericTableWithColumns', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({
        sourceTeam: 'T03',
        eventsProcessed: 10,
        deadLettered: 2,
        errorRatio: 0.2,
        healthStatus: 'DEGRADED',
      }),
    ]);
    fixture.detectChanges();

    // WHEN
    fixture.componentInstance.viewMode.set('list');
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.source-grid')).toBeNull();
    expect(element.querySelector('generic-table')).not.toBeNull();
  });

  it('table_actionClick_emitsSourceTeam', () => {
    // GIVEN
    const opened: string[] = [];
    fixture.componentInstance.sourceSelect.subscribe(team => opened.push(team));
    fixture.componentRef.setInput('stats', [buildStats({ sourceTeam: 'T03' })]);
    fixture.componentInstance.viewMode.set('list');
    fixture.detectChanges();

    // WHEN
    fixture.componentInstance.onTableAction({
      row: { team: 'T03', name: 'Desafíos' },
      action: { id: 'view-events', label: 'Ver eventos' },
    });

    // THEN
    expect(opened).toEqual(['T03']);
  });

  it('table_sourceButtonClick_emitsSourceTeam', () => {
    // GIVEN
    const opened: string[] = [];
    fixture.componentInstance.sourceSelect.subscribe(team => opened.push(team));
    fixture.componentRef.setInput('stats', [buildStats({ sourceTeam: 'T03' })]);
    fixture.componentInstance.viewMode.set('list');
    fixture.detectChanges();

    // WHEN
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.table-source-button',
    );
    button?.click();

    // THEN
    expect(opened).toEqual(['T03']);
  });

  it('table_actionButtonClick_emitsSourceTeamWithStatus', () => {
    // GIVEN
    const opened: string[] = [];
    fixture.componentInstance.sourceSelect.subscribe(team => opened.push(team));
    fixture.componentRef.setInput('stats', [
      buildStats({ sourceTeam: 'T03', healthStatus: 'DEGRADED' }),
    ]);
    fixture.componentInstance.viewMode.set('list');
    fixture.detectChanges();

    // WHEN
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'generic-table button.action',
    );
    expect(button?.textContent?.trim()).toBe('Ver eventos');
    button?.click();

    // THEN
    expect(opened).toEqual(['T03']);
  });

  it('tableRows_computesFormattedFieldsAndErrorRatio', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({
        sourceTeam: 'T03',
        eventsProcessed: 20,
        duplicatesDiscarded: 5,
        deadLettered: 2,
        errorRatio: 0.1,
        eventsLastHour: 7,
        healthStatus: 'HEALTHY',
      }),
    ]);
    fixture.detectChanges();

    // WHEN
    const rows = fixture.componentInstance.tableRows();

    // THEN
    expect(rows.length).toBe(1);
    expect(rows[0]['team']).toBe('T03');
    expect(rows[0]['name']).toBe('Desafíos');
    expect(rows[0]['processed']).toBe(20);
    expect(rows[0]['duplicates']).toBe(5);
    expect(rows[0]['deadLettered']).toBe(2);
    expect(rows[0]['errorRatioDisplay']).toBe('10 %');
    expect(rows[0]['eventsLastHour']).toBe(7);
    expect(rows[0]['statusLabel']).toBe('Saludable');
    expect(fixture.componentInstance.tableColumns.map(c => c.key)).toContain('errorRatio');
    expect(fixture.componentInstance.tableColumns.map(c => c.key)).not.toContain('actions');
  });

  it('tableRows_withoutErrorRatio_fallsBackToEmDashInsteadOfZero', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [
      buildStats({
        sourceTeam: 'T08',
        eventsProcessed: 0,
        duplicatesDiscarded: 0,
        deadLettered: 0,
        errorRatio: undefined,
      }),
    ]);
    fixture.detectChanges();

    // WHEN
    const rows = fixture.componentInstance.tableRows();

    // THEN
    expect(rows[0]['errorRatioDisplay']).toBe('—');
  });

  it('summary_statsGiven_hasTheHelpOfTheStatesBesideItOutOfTheLiveLine', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats()]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const summary = element.querySelector('.sources-summary');
    const button = element.querySelector('app-help-hint button[aria-haspopup]');
    expect(button?.getAttribute('aria-label')).toBe('Ayuda: Estados de los temas');
    expect(summary?.nextElementSibling?.tagName).toBe('APP-HELP-HINT');
    expect(summary?.contains(button ?? null)).toBe(false);
  });

  it('summary_tableView_keepsTheHelpOfTheStates', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', [buildStats()]);
    fixture.componentInstance.viewMode.set('list');

    // WHEN
    fixture.detectChanges();

    // THEN
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'app-help-hint button[aria-haspopup]',
    );
    expect(buttons.length).toBe(1);
    expect(buttons[0].getAttribute('aria-label')).toBe('Ayuda: Estados de los temas');
  });

  it('noSources_showsNoHelp', () => {
    // GIVEN
    fixture.componentRef.setInput('stats', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect((fixture.nativeElement as HTMLElement).querySelector('app-help-hint')).toBeNull();
  });

  describe('English localization', () => {
    let enFixture: ComponentFixture<IngestionSummaryPanelComponent>;

    beforeEach(async () => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [IngestionSummaryPanelComponent],
        providers: [provideEnglishI18n()],
      }).compileComponents();
      enFixture = TestBed.createComponent(IngestionSummaryPanelComponent);
    });

    it('summaryLabel_inEnglish_displaysCorrectStrings', () => {
      // GIVEN
      const upToDate = buildStats({ sourceTeam: 'T03', healthStatus: 'HEALTHY' });
      const stale = buildStats({
        sourceTeam: 'T02',
        minutesSinceLastEvent: 40,
        stale: true,
        healthStatus: 'STALE',
      });

      // WHEN
      enFixture.componentRef.setInput('stats', [upToDate, stale]);
      enFixture.detectChanges();

      // THEN
      const cards = enFixture.componentInstance.cards();
      expect(cards[0].health).toBe('STALE');
      expect(cards[0].age).toBe('40 min ago');
      expect(cards[0].statusLabel).toBe('Inactive');
      expect(enFixture.componentInstance.summaryLabel()).toBe('1 of 2 delayed');
      const openButton = (enFixture.nativeElement as HTMLElement).querySelector('.source-open');
      expect(openButton?.getAttribute('aria-label')).toBe('View events of Cursos, status Inactive');
    });

    it('summaryLabel_bothLateAndDegradedInEnglish', () => {
      // GIVEN
      enFixture.componentRef.setInput('stats', [
        buildStats({ sourceTeam: 'T01', healthStatus: 'HEALTHY' }),
        buildStats({ sourceTeam: 'T03', healthStatus: 'DEGRADED', errorRatio: 0.2 }),
        buildStats({ sourceTeam: 'T08', healthStatus: 'STALE', stale: true }),
      ]);
      enFixture.detectChanges();

      // THEN
      expect(enFixture.componentInstance.summaryLabel()).toBe('1 of 3 delayed and 1 with errors');
    });
  });

  describe('language switch', () => {
    it('summaryLabel_languageChanged_translatesWithoutNewStats', async () => {
      // GIVEN: stats rendered in Spanish
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [IngestionSummaryPanelComponent],
        providers: [provideSwitchableI18n()],
      }).compileComponents();
      const switchFixture = TestBed.createComponent(IngestionSummaryPanelComponent);
      switchFixture.componentRef.setInput('stats', [
        buildStats({ sourceTeam: 'T03', healthStatus: 'HEALTHY' }),
      ]);
      switchFixture.detectChanges();
      expect(switchFixture.componentInstance.summaryLabel()).toBe('Todos al día');

      // WHEN: the language changes and the stats stay the same
      await TestBed.inject(I18nPort).setLang('en');
      switchFixture.detectChanges();

      // THEN
      expect(switchFixture.componentInstance.summaryLabel()).toBe('All up to date');

      // AND: back to Spanish
      await TestBed.inject(I18nPort).setLang('es');
      switchFixture.detectChanges();
      expect(switchFixture.componentInstance.summaryLabel()).toBe('Todos al día');
    });
  });
});
