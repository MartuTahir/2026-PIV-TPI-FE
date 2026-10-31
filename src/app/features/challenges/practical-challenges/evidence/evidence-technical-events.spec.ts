import { isTechnicalEvent } from './evidence-technical-events';

describe('isTechnicalEvent', () => {
  it('hides the types that only say the capture was working', () => {
    for (const type of [
      'HEARTBEAT',
      'FILE_SNAPSHOT',
      'REDACTION_APPLIED',
      'BUFFER_RESUMED',
      'GIT_FETCH',
    ]) {
      expect(isTechnicalEvent({ type })).toBe(true);
    }
  });

  it('hides a push the client made on its own schedule and keeps the ones a student asked for', () => {
    const push = (detail: string | null): Parameters<typeof isTechnicalEvent>[0] => ({
      type: 'GIT_PUSH_ACCEPTED',
      preview: { subject: 'main', detail } as never,
    });
    expect(isTechnicalEvent(push('AUTO_PERIODIC'))).toBe(true);
    expect(isTechnicalEvent(push('STUDENT'))).toBe(false);
    expect(isTechnicalEvent(push(null))).toBe(false);
    expect(isTechnicalEvent({ type: 'GIT_PUSH_ACCEPTED' })).toBe(false);
  });

  it('keeps the facts of the work', () => {
    for (const type of ['EDITOR_PASTE', 'RUN_STARTED', 'PTY_COMMAND', 'FILE_CHANGED']) {
      expect(isTechnicalEvent({ type })).toBe(false);
    }
  });
});
