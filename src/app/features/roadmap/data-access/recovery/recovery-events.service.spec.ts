import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  RECOVERY_EVENT_SOURCE_FACTORY,
  RecoveryEventsService,
  type RecoveryStreamEvent,
} from './recovery-events.service';

class FakeEventSource {
  static last: FakeEventSource | null = null;
  readonly listeners = new Map<string, (event: Event) => void>();
  readonly close = vi.fn<() => void>();
  onmessage: ((event: MessageEvent<string>) => void) | null = null;

  constructor(
    readonly url: string,
    readonly options?: EventSourceInit,
  ) {
    FakeEventSource.last = this;
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    this.listeners.set(type, listener as (event: Event) => void);
  }

  emit(type: string, payload: unknown): void {
    const event = { data: JSON.stringify(payload) } as MessageEvent<string>;
    this.listeners.get(type)?.(event);
  }
}

describe('RecoveryEventsService', () => {
  let service: RecoveryEventsService;

  beforeEach(() => {
    FakeEventSource.last = null;
    TestBed.configureTestingModule({
      providers: [
        RecoveryEventsService,
        {
          provide: RECOVERY_EVENT_SOURCE_FACTORY,
          useValue: (url: string, withCredentials: boolean): EventSource =>
            new FakeEventSource(url, { withCredentials }) as unknown as EventSource,
        },
      ],
    });
    service = TestBed.inject(RecoveryEventsService);
  });

  it('opens the course stream with credentials and forwards each event payload', () => {
    const received: { type: RecoveryStreamEvent; payload: unknown }[] = [];
    service.connect('course 1', (type, payload) => received.push({ type, payload }));

    expect(FakeEventSource.last?.url).toBe('/api/roadmap/courses/course%201/events');
    expect(FakeEventSource.last?.options?.withCredentials).toBe(true);

    FakeEventSource.last?.emit('recovery_retry_exhausted', { job_id: 'j-1' });

    expect(received).toEqual([{ type: 'recovery_retry_exhausted', payload: { job_id: 'j-1' } }]);
  });

  it('closes the previous connection before opening another one', () => {
    service.connect('c-1', () => undefined);
    const first = FakeEventSource.last;
    service.connect('c-2', () => undefined);

    expect(first?.close).toHaveBeenCalled();
    expect(FakeEventSource.last?.url).toContain('/courses/c-2/events');
  });

  it('disconnects the active stream', () => {
    service.connect('c-1', () => undefined);
    const source = FakeEventSource.last;

    service.disconnect();

    expect(source?.close).toHaveBeenCalled();
  });
});
