import { ComponentFixture, TestBed } from '@angular/core/testing';
import { formatDate } from '@angular/common';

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

  it('render_knownEventType_showsItsLabelAndKeepsTheCodeInTheTooltip', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [event]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const element = fixture.nativeElement as HTMLElement;
    const cell = element.querySelector('.cell-title');
    expect(cell?.textContent?.trim()).toBe('Desafío completado');
    expect(cell?.getAttribute('title')).toBe(
      'Código: CHALLENGE_COMPLETED · Tópico: challenges.results',
    );
    expect(element.querySelector('table')?.textContent).not.toContain('CHALLENGE_COMPLETED');
    expect(element.querySelector('thead')?.textContent).toContain('Identificador');
    expect(element.querySelector('thead')?.textContent).not.toContain('eventId');
  });

  it('render_unknownEventType_keepsTheRawCodeSoTheMissingMappingShows', () => {
    // GIVEN
    fixture.componentRef.setInput('events', [{ ...event, eventType: 'BRAND_NEW_TYPE' }]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const cell = (fixture.nativeElement as HTMLElement).querySelector('.cell-title');
    expect(cell?.textContent?.trim()).toBe('BRAND_NEW_TYPE');
    expect(cell?.getAttribute('title')).toContain('BRAND_NEW_TYPE');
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
});
