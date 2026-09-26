import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IngestedEvent } from '../../data-access/ingestion-event.model';
import { IngestionEventsTableComponent } from './ingestion-events-table.component';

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
        receivedAt: '2026-09-26T10:00:00Z',
        sourceTeam: 'T03',
        topic: 'challenges.results',
        eventType: 'CHALLENGE_COMPLETED',
        producer: 'tema-03-challenges',
        occurredAt: '2026-09-26T09:59:58Z',
        eventId: 'evt-1',
      },
    ]);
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
