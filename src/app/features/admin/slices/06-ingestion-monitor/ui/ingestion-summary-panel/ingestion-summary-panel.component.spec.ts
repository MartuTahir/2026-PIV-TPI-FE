import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IngestionEvent } from '../../data-access/ingestion-event.model';
import { IngestionSummaryPanelComponent } from './ingestion-summary-panel.component';

describe('IngestionSummaryPanelComponent', () => {
  let component: IngestionSummaryPanelComponent;
  let fixture: ComponentFixture<IngestionSummaryPanelComponent>;

  const events: IngestionEvent[] = [
    {
      eventId: 'evt-1',
      eventType: 'CHALLENGE_COMPLETED',
      sourceTopic: 'challenges.results',
      consumer: 'challenges-results-consumer',
      status: 'processed',
      receivedAt: '2026-09-21T10:00:00Z',
      dlqReason: null,
    },
    {
      eventId: 'evt-2',
      eventType: 'CHALLENGE_COMPLETED',
      sourceTopic: 'challenges.results',
      consumer: 'challenges-results-consumer',
      status: 'duplicate',
      receivedAt: '2026-09-21T10:05:00Z',
      dlqReason: null,
    },
    {
      eventId: 'evt-3',
      eventType: 'ROSTER_UPDATED',
      sourceTopic: 'courses.lifecycle',
      consumer: 'courses-lifecycle-consumer',
      status: 'dead-letter',
      receivedAt: '2026-09-21T10:10:00Z',
      dlqReason: 'envelope sin eventId/eventType',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IngestionSummaryPanelComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionSummaryPanelComponent);
    fixture.componentRef.setInput('events', events);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('counts events by status', () => {
    expect(component.summary().totalProcessed).toBe(1);
    expect(component.summary().totalDuplicates).toBe(1);
    expect(component.summary().totalDeadLettered).toBe(1);
  });

  it('counts events by source topic', () => {
    expect(component.summary().byTopic['challenges.results']).toBe(2);
    expect(component.summary().byTopic['courses.lifecycle']).toBe(1);
  });

  it('returns zeroed counters for an empty event list', () => {
    fixture.componentRef.setInput('events', []);
    fixture.detectChanges();

    expect(component.summary()).toEqual({
      totalProcessed: 0,
      totalDuplicates: 0,
      totalDeadLettered: 0,
      byTopic: { 'courses.lifecycle': 0, 'challenges.results': 0 },
    });
  });
});
