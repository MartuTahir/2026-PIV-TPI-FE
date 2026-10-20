import { ComponentFixture, TestBed } from '@angular/core/testing';
import { formatDate } from '@angular/common';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { IngestedEvent } from '../../data-access/ingestion-event.model';
import {
  EVENT_TIMESTAMP_FORMAT,
  IngestionEventsTableComponent,
} from './ingestion-events-table.component';

describe('IngestionEventsTableComponent', () => {
  let component: IngestionEventsTableComponent;
  let fixture: ComponentFixture<IngestionEventsTableComponent>;

  const event: IngestedEvent = {
    eventId: 'evt-1',
    sourceTeam: 'T03',
    topic: 'challenges.results',
    eventType: 'CHALLENGE_COMPLETED',
    producer: 'tema-03-challenges',
    occurredAt: '2026-09-26T09:59:58Z',
    receivedAt: '2026-09-26T10:00:00Z',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IngestionEventsTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionEventsTableComponent);
    component = fixture.componentInstance;
  });

  it('rows_eventGiven_mapsEveryFieldToAFlatRow', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()).toEqual([
      {
        receivedAt: formatDate(event.receivedAt, EVENT_TIMESTAMP_FORMAT, 'en-US'),
        sourceTeam: 'T03',
        topic: 'challenges.results',
        eventType: 'Desafío completado',
        eventTypeCode: 'CHALLENGE_COMPLETED',
        producer: 'tema-03-challenges',
        occurredAt: formatDate(event.occurredAt, EVENT_TIMESTAMP_FORMAT, 'en-US'),
        eventId: 'evt-1',
        status: 'PROCESSED',
        statusLabel: 'Procesado',
        statusTone: 'success',
        errorMessage: null,
        entityId: null,
      },
    ]);
  });

  it('rows_isoTimestamps_areShownInLocalTimeAndStillSortChronologically', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const [row] = component.rows();
    expect(row['receivedAt']).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(String(row['occurredAt']) < String(row['receivedAt'])).toBe(true);
  });

  it('columns_oneSourcePerTable_doNotRepeatTheSourceOrItsProducer', () => {
    // THEN
    const keys = component.columns.map(column => column.key);
    expect(keys).not.toContain('sourceTeam');
    expect(keys).not.toContain('producer');
    expect(keys).not.toContain('eventId');
  });

  it('columns_orderAndKeys_placesEventStatusAndReceivedAt', () => {
    // THEN
    const columns = component.columns;
    expect(columns.map(column => column.key)).toEqual(['eventType', 'status', 'receivedAt']);
    expect(columns[0].header).toBe('Evento');
    expect(columns[1].header).toBe('Estado');
    expect(columns[2].header).toBe('Fecha de Registro');
  });

  it('pageSize_alwaysFixedToTen', () => {
    // THEN
    expect(component.pageSize).toBe(10);
  });

  it('pagination_tenOrFewerEvents_hidesPaginationControls', () => {
    // GIVEN: 10 events
    const tenEvents: IngestedEvent[] = Array.from({ length: 10 }, (_, index) => ({
      ...event,
      eventId: `evt-${index + 1}`,
    }));
    fixture.componentRef.setInput('events', tenEvents);

    // WHEN
    fixture.detectChanges();

    // THEN: exactly 1 page means no pagination controls are rendered
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-pagination')).toBeNull();
  });

  it('pagination_moreThanTenEvents_rendersPaginationControls', () => {
    // GIVEN: 11 events (2 pages)
    const elevenEvents: IngestedEvent[] = Array.from({ length: 11 }, (_, index) => ({
      ...event,
      eventId: `evt-${index + 1}`,
    }));
    fixture.componentRef.setInput('events', elevenEvents);

    // WHEN
    fixture.detectChanges();

    // THEN: pagination controls appear to navigate pages
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-pagination')).not.toBeNull();
  });

  it('render_eventsGiven_showsTableInsteadOfEmptyState', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-table')).not.toBeNull();
    expect(element.querySelector('generic-empty-state')).toBeNull();
  });

  it('render_knownEventType_showsItsLabel', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const cell = element.querySelector('.cell-title');
    expect(cell?.textContent?.trim()).toBe('Desafío completado');
    expect(element.querySelector('table')?.textContent).not.toContain('CHALLENGE_COMPLETED');
    expect(element.querySelector('thead')?.textContent).toContain('Evento');
    expect(element.querySelector('thead')?.textContent).toContain('Estado');
    expect(element.querySelector('thead')?.textContent).toContain('Fecha de Registro');
    expect(element.querySelector('thead')?.textContent).not.toContain('Identificador');
    expect(element.querySelector('thead')?.textContent).not.toContain('eventId');
    expect(element.querySelector('generic-tooltip')).toBeNull();
  });

  it('render_unknownEventType_humanizesFallbackInsteadOfRawEnum', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [{ ...event, eventType: 'BRAND_NEW_TYPE' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const cell = (fixture.nativeElement as HTMLElement).querySelector('.cell-title');
    expect(cell?.textContent?.trim()).toBe('Brand nuevo type');
  });

  it('render_eventType_rendersWithoutHoverTooltipPopup', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('generic-tooltip')).toBeNull();
    expect(element.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('render_emptyEvents_showsEmptyStateAndNoRows', () => {
    // GIVEN
    fixture.componentRef.setInput('events', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(component.rows()).toEqual([]);
    expect(element.querySelector('generic-empty-state')).not.toBeNull();
    expect(element.querySelector('generic-table')).toBeNull();
  });

  it('filterChips_filterByProcessed_filtersOutDuplicatesAndErrors', () => {
    // GIVEN: 3 events of different statuses
    const processedEvent: IngestedEvent = { ...event, eventId: 'evt-proc', status: 'PROCESSED' };
    const duplicateEvent: IngestedEvent = { ...event, eventId: 'evt-dup', status: 'DUPLICATE' };
    const errorEvent: IngestedEvent = { ...event, eventId: 'evt-err', status: 'DEAD_LETTER' };

    fixture.componentRef.setInput('events', [processedEvent, duplicateEvent, errorEvent]);
    fixture.detectChanges();

    // WHEN: filtering by PROCESSED
    component.onStatusChange(['PROCESSED']);
    fixture.detectChanges();

    // THEN: only the processed event remains
    const rows = component.rows();
    expect(rows.length).toBe(1);
    expect(rows[0]['eventId']).toBe('evt-proc');
    expect(rows[0]['statusLabel']).toBe('Procesado');
    expect(component.hasFilters()).toBe(true);
  });

  it('filterChips_filterByDeadLetter_showsOnlyErrors', () => {
    // GIVEN: 2 events (one processed, one error)
    const processedEvent: IngestedEvent = { ...event, eventId: 'evt-proc', status: 'PROCESSED' };
    const errorEvent: IngestedEvent = {
      ...event,
      eventId: 'evt-err',
      status: 'DEAD_LETTER',
      errorMessage: 'Parsing error in JSON body',
    };

    fixture.componentRef.setInput('events', [processedEvent, errorEvent]);
    fixture.detectChanges();

    // WHEN: filtering by DEAD_LETTER
    component.onStatusChange(['DEAD_LETTER']);
    fixture.detectChanges();

    // THEN
    const rows = component.rows();
    expect(rows.length).toBe(1);
    expect(rows[0]['eventId']).toBe('evt-err');
    expect(rows[0]['statusLabel']).toBe('Con error');
    expect(rows[0]['statusTone']).toBe('danger');
    expect(rows[0]['errorMessage']).toBe('Parsing error in JSON body');
  });

  it('clearFilters_resetsActiveFilters', () => {
    // GIVEN: filtered state
    const processedEvent: IngestedEvent = { ...event, eventId: 'evt-proc', status: 'PROCESSED' };
    const duplicateEvent: IngestedEvent = { ...event, eventId: 'evt-dup', status: 'DUPLICATE' };
    fixture.componentRef.setInput('events', [processedEvent, duplicateEvent]);
    component.onStatusChange(['DUPLICATE']);
    fixture.detectChanges();
    expect(component.rows().length).toBe(1);

    // WHEN
    component.clearFilters();
    fixture.detectChanges();

    // THEN
    expect(component.hasFilters()).toBe(false);
    expect(component.rows().length).toBe(2);
  });

  it('filter_noMatchingEvents_showsFilteredEmptyState', () => {
    // GIVEN: only processed events
    fixture.componentRef.setInput('events', [{ ...event, status: 'PROCESSED' }]);
    fixture.detectChanges();

    // WHEN: filtering for DEAD_LETTER
    component.onStatusChange(['DEAD_LETTER']);
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    expect(component.rows().length).toBe(0);
    const emptyState = element.querySelector('generic-empty-state');
    expect(emptyState).not.toBeNull();
    expect(emptyState?.getAttribute('title')).toBe('Sin resultados para los filtros seleccionados');
  });

  it('render_eventStatusBadge_showsCorrectToneAndLabel', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [
      { ...event, eventId: 'e-1', status: 'PROCESSED' },
      { ...event, eventId: 'e-2', status: 'DUPLICATE' },
      { ...event, eventId: 'e-3', status: 'DEAD_LETTER' },
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const badges = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-badge'),
    ).map(b => b.textContent?.trim());
    expect(badges).toContain('Procesado');
    expect(badges).toContain('Duplicado');
    expect(badges).toContain('Con error');
  });
});
