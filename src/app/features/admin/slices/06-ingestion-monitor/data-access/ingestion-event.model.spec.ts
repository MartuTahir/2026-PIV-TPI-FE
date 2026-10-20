import {
  IngestedEvent,
  eventStatusLabel,
  eventStatusTone,
  resolveEventStatus,
} from './ingestion-event.model';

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

  describe('resolveEventStatus', () => {
    it('returnsExplicitStatus_whenProvided', () => {
      // GIVEN / WHEN / THEN
      expect(resolveEventStatus({ ...baseEvent, status: 'PROCESSED' })).toBe('PROCESSED');
      expect(resolveEventStatus({ ...baseEvent, status: 'DUPLICATE' })).toBe('DUPLICATE');
      expect(resolveEventStatus({ ...baseEvent, status: 'DEAD_LETTER' })).toBe('DEAD_LETTER');
    });

    it('infersDeadLetter_fromDltTopicOrErrorType', () => {
      // GIVEN / WHEN / THEN
      expect(resolveEventStatus({ ...baseEvent, topic: 'challenges.events.DLT' })).toBe(
        'DEAD_LETTER',
      );
      expect(resolveEventStatus({ ...baseEvent, topic: 'dead_letter.events' })).toBe('DEAD_LETTER');
      expect(resolveEventStatus({ ...baseEvent, eventType: 'PROCESSING_ERROR' })).toBe(
        'DEAD_LETTER',
      );
    });

    it('infersDuplicate_fromDuplicateType', () => {
      // GIVEN / WHEN / THEN
      expect(resolveEventStatus({ ...baseEvent, eventType: 'DUPLICATE_DISCARDED' })).toBe(
        'DUPLICATE',
      );
    });

    it('defaultsToProcessed_whenNoCluesIndicateOtherwise', () => {
      // GIVEN / WHEN / THEN
      expect(resolveEventStatus(baseEvent)).toBe('PROCESSED');
    });
  });

  describe('eventStatusLabel', () => {
    it('mapsAllStatusesToReadableLabels', () => {
      // GIVEN / WHEN / THEN
      expect(eventStatusLabel('PROCESSED')).toBe('Procesado');
      expect(eventStatusLabel('DUPLICATE')).toBe('Duplicado');
      expect(eventStatusLabel('DEAD_LETTER')).toBe('Con error');
    });
  });

  describe('eventStatusTone', () => {
    it('mapsAllStatusesToDesignTones', () => {
      // GIVEN / WHEN / THEN
      expect(eventStatusTone('PROCESSED')).toBe('success');
      expect(eventStatusTone('DUPLICATE')).toBe('neutral');
      expect(eventStatusTone('DEAD_LETTER')).toBe('danger');
    });
  });
});
