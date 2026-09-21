import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IngestionEvent } from '../../data-access/ingestion-event.model';
import { IngestionEventsTableComponent } from './ingestion-events-table.component';

describe('IngestionEventsTableComponent', () => {
  let component: IngestionEventsTableComponent;
  let fixture: ComponentFixture<IngestionEventsTableComponent>;

  const deadLetterEvent: IngestionEvent = {
    eventId: 'evt-3',
    eventType: 'ROSTER_UPDATED',
    sourceTopic: 'courses.lifecycle',
    consumer: 'courses-lifecycle-consumer',
    status: 'dead-letter',
    receivedAt: '2026-09-21T10:10:00Z',
    dlqReason: 'envelope sin eventId/eventType',
  };

  const processedEvent: IngestionEvent = {
    eventId: 'evt-1',
    eventType: 'CHALLENGE_COMPLETED',
    sourceTopic: 'challenges.results',
    consumer: 'challenges-results-consumer',
    status: 'processed',
    receivedAt: '2026-09-21T10:00:00Z',
    dlqReason: null,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IngestionEventsTableComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionEventsTableComponent);
    component = fixture.componentInstance;
  });

  it('maps events to flat table rows, preserving a real DLT reason', () => {
    fixture.componentRef.setInput('events', [deadLetterEvent]);
    fixture.detectChanges();

    expect(component.rows()).toEqual([
      {
        eventId: 'evt-3',
        eventType: 'ROSTER_UPDATED',
        sourceTopic: 'courses.lifecycle',
        consumer: 'courses-lifecycle-consumer',
        status: 'dead-letter',
        receivedAt: '2026-09-21T10:10:00Z',
        dlqReason: 'envelope sin eventId/eventType',
      },
    ]);
  });

  it('defaults a null DLT reason to an empty string', () => {
    fixture.componentRef.setInput('events', [processedEvent]);
    fixture.detectChanges();

    expect(component.rows()[0]['dlqReason']).toBe('');
  });

  it('returns an empty row list for an empty event list', () => {
    fixture.componentRef.setInput('events', []);
    fixture.detectChanges();

    expect(component.rows()).toEqual([]);
  });
});
