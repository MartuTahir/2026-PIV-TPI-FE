import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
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
  let sessionRole: string;

  beforeEach(() => {
    FakeEventSource.last = null;
    sessionRole = 'teacher';
    TestBed.configureTestingModule({
      providers: [
        RecoveryEventsService,
        { provide: AuthService, useValue: { roles: (): string => sessionRole } },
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

  it.each(['teacher', 'admin', 'gestor'])('opens the staff stream for a %s session', role => {
    sessionRole = role;

    service.connect('c-1', () => undefined);

    expect(FakeEventSource.last?.url).toBe('/api/roadmap/courses/c-1/events');
  });

  it('opens the student stream for a student session, which cannot open the staff one', () => {
    sessionRole = 'student';
    const received: { type: RecoveryStreamEvent; payload: unknown }[] = [];

    service.connect('course 1', (type, payload) => received.push({ type, payload }));

    expect(FakeEventSource.last?.url).toBe('/api/roadmap/courses/course%201/students/me/events');
    expect(FakeEventSource.last?.options?.withCredentials).toBe(true);

    FakeEventSource.last?.emit('ranking_changed', {});
    FakeEventSource.last?.emit('badges_changed', { change: 'awarded' });

    expect(received).toEqual([
      { type: 'ranking_changed', payload: {} },
      { type: 'badges_changed', payload: { change: 'awarded' } },
    ]);
  });

  it('forwards roadmap, badge and ranking invalidation events', () => {
    const received: RecoveryStreamEvent[] = [];
    service.connect('c-1', type => received.push(type));

    FakeEventSource.last?.emit('roadmaps_changed', { change: 'updated' });
    FakeEventSource.last?.emit('badges_changed', { change: 'awarded', student_id: 's-1' });
    FakeEventSource.last?.emit('ranking_changed', { change: 'recalculated' });

    expect(received).toEqual(['roadmaps_changed', 'badges_changed', 'ranking_changed']);
  });

  it('opens independent course streams for their consumers', () => {
    service.connect('c-1', () => undefined);
    const first = FakeEventSource.last;
    service.connect('c-2', () => undefined);

    expect(first?.close).not.toHaveBeenCalled();
    expect(FakeEventSource.last?.url).toContain('/courses/c-2/events');
    service.disconnect('c-1');
    expect(first?.close).toHaveBeenCalledOnce();
  });

  it('shares one course stream until its last consumer unsubscribes', () => {
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = service.subscribe('c-1', first);
    const source = FakeEventSource.last;
    const unsubscribeSecond = service.subscribe('c-1', second);

    expect(FakeEventSource.last).toBe(source);
    FakeEventSource.last?.emit('ranking_changed', {});
    expect(first).toHaveBeenCalledWith('ranking_changed', {});
    expect(second).toHaveBeenCalledWith('ranking_changed', {});

    unsubscribeFirst();
    expect(source?.close).not.toHaveBeenCalled();
    unsubscribeSecond();
    expect(source?.close).toHaveBeenCalledOnce();
  });

  it('disconnects the active stream', () => {
    service.connect('c-1', () => undefined);
    const source = FakeEventSource.last;

    service.disconnect('c-1');

    expect(source?.close).toHaveBeenCalled();
  });
});
