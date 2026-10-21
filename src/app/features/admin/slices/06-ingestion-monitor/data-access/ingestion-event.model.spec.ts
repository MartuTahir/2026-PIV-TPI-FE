import { INGESTION_EVENTS_LIMIT, IngestedEvent } from './ingestion-event.model';

describe('ingestion-event.model', () => {
  const baseEvent: IngestedEvent = {
    eventId: 'evt-test',
    sourceTeam: 'T03',
    topic: 'challenges.events',
    eventType: 'CHALLENGE_COMPLETED',
    producer: 'tema-03-service',
    occurredAt: '2026-09-20T10:00:00Z',
    receivedAt: '2026-09-20T10:00:01Z',
  };

  it('preservesEventContractFields', () => {
    // GIVEN / WHEN / THEN
    expect(baseEvent.eventId).toBe('evt-test');
    expect(baseEvent.sourceTeam).toBe('T03');
    expect(baseEvent.topic).toBe('challenges.events');
    expect(baseEvent.eventType).toBe('CHALLENGE_COMPLETED');
    expect(INGESTION_EVENTS_LIMIT).toBe(50);
  });
});
