import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PaginatedResponse } from '../../../../../../core/models';

import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { IngestionEvent } from '../../data-access/ingestion-event.model';
import { IngestionMonitorPageComponent } from './ingestion-monitor-page.component';

type IngestionEventsPage = PaginatedResponse<IngestionEvent>;

function toPage(events: IngestionEvent[]): IngestionEventsPage {
  return {
    data: events,
    pagination: { page: 1, pageSize: events.length, totalItems: events.length, totalPages: 1 },
    success: true,
    timestamp: '2026-09-21T10:00:00Z',
  };
}

interface FakeResourceOverrides {
  value?: () => IngestionEventsPage | undefined;
  isLoading?: () => boolean;
  error?: () => unknown;
}

function stubResource(
  overrides: FakeResourceOverrides,
): HttpResourceRef<IngestionEventsPage | undefined> {
  const fake = {
    value: (): IngestionEventsPage | undefined => undefined,
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
    reload: (): boolean => true,
    ...overrides,
  };
  return fake as unknown as HttpResourceRef<IngestionEventsPage | undefined>;
}

describe('IngestionMonitorPageComponent', () => {
  let fixture: ComponentFixture<IngestionMonitorPageComponent>;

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

  async function createFixture(
    events: IngestionEvent[] | undefined,
    overrides: FakeResourceOverrides = {},
  ): Promise<void> {
    const serviceStub = {
      events: stubResource({ value: () => (events ? toPage(events) : undefined), ...overrides }),
    };
    await TestBed.configureTestingModule({
      imports: [IngestionMonitorPageComponent],
      providers: [{ provide: IngestionMonitorService, useValue: serviceStub }],
    }).compileComponents();
    fixture = TestBed.createComponent(IngestionMonitorPageComponent);
    fixture.detectChanges();
  }

  it('defaults to an empty event list while the resource has no value yet', async () => {
    await createFixture(undefined);

    expect(fixture.componentInstance.events()).toEqual([]);
    expect(fixture.componentInstance.deadLetterEvents()).toEqual([]);
  });

  it('filters dead-lettered events out of the full event list', async () => {
    await createFixture([processedEvent, deadLetterEvent]);

    expect(fixture.componentInstance.events().length).toBe(2);
    expect(fixture.componentInstance.deadLetterEvents()).toEqual([deadLetterEvent]);
  });
});
