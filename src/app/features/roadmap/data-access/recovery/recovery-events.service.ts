import { InjectionToken, Injectable, inject } from '@angular/core';

import { AuthService } from '../../../../core/auth/auth.service';

/** Opens the course event stream; tests replace the browser EventSource. */
export type RecoveryEventSourceFactory = (url: string, withCredentials: boolean) => EventSource;

export const RECOVERY_EVENT_SOURCE_FACTORY = new InjectionToken<RecoveryEventSourceFactory>(
  'RECOVERY_EVENT_SOURCE_FACTORY',
  {
    providedIn: 'root',
    factory: (): RecoveryEventSourceFactory => (url, withCredentials) => {
      if (typeof EventSource === 'undefined') throw new Error('EventSource is not available');
      return new EventSource(url, { withCredentials });
    },
  },
);

export type RecoveryStreamEvent =
  | 'recovery_job_updated'
  | 'recovery_review_required'
  | 'recovery_candidate_added'
  | 'recovery_node_created'
  | 'recovery_retry_exhausted'
  | 'roadmap_section_changed'
  | 'progress_changed'
  | 'roadmaps_changed'
  | 'badges_changed'
  | 'ranking_changed';

const EVENTS: readonly RecoveryStreamEvent[] = [
  'recovery_job_updated',
  'recovery_review_required',
  'recovery_candidate_added',
  'recovery_node_created',
  'recovery_retry_exhausted',
  'roadmap_section_changed',
  'progress_changed',
  'roadmaps_changed',
  'badges_changed',
  'ranking_changed',
];

/** Shared, credentialed Roadmap SSE connections, one per course and active consumer set. */
@Injectable({ providedIn: 'root' })
export class RecoveryEventsService {
  private readonly createEventSource = inject(RECOVERY_EVENT_SOURCE_FACTORY);
  private readonly auth = inject(AuthService);
  private readonly subscribers = new Map<
    string,
    Set<(type: RecoveryStreamEvent, payload: unknown) => void>
  >();
  private readonly sources = new Map<string, EventSource>();
  private readonly legacyUnsubscribers = new Map<string, () => void>();

  /** Adds a consumer and returns the teardown callback for its course stream subscription. */
  subscribe(
    courseCohortId: string,
    onEvent: (type: RecoveryStreamEvent, payload: unknown) => void,
  ): () => void {
    let listeners = this.subscribers.get(courseCohortId);
    if (!listeners) {
      listeners = new Set();
      this.subscribers.set(courseCohortId, listeners);
    }
    listeners.add(onEvent);
    if (!this.sources.has(courseCohortId)) this.open(courseCohortId);
    return () => this.unsubscribe(courseCohortId, onEvent);
  }

  /** Backwards-compatible registration used by RecoveryStore. */
  connect(
    courseCohortId: string,
    onEvent: (type: RecoveryStreamEvent, payload: unknown) => void,
  ): void {
    this.disconnect(courseCohortId);
    this.legacyUnsubscribers.set(courseCohortId, this.subscribe(courseCohortId, onEvent));
  }

  /** Removes the RecoveryStore consumer without closing other consumers' course stream. */
  disconnect(courseCohortId: string): void {
    const unsubscribe = this.legacyUnsubscribers.get(courseCohortId);
    if (!unsubscribe) return;
    this.legacyUnsubscribers.delete(courseCohortId);
    unsubscribe();
  }

  private open(courseCohortId: string): void {
    try {
      // Students cannot open the staff stream (403): they have their own, with only what concerns them.
      const stream = this.auth.roles() === 'student' ? 'students/me/events' : 'events';
      const source = this.createEventSource(
        `/api/roadmap/courses/${encodeURIComponent(courseCohortId)}/${stream}`,
        true,
      );
      for (const type of EVENTS) {
        source.addEventListener(type, (event: Event) =>
          this.dispatch(courseCohortId, type, payloadOf(event)),
        );
      }
      source.onmessage = (event: MessageEvent<string>): void =>
        this.dispatch(courseCohortId, 'recovery_job_updated', parse(event.data));
      this.sources.set(courseCohortId, source);
    } catch {
      this.sources.delete(courseCohortId);
    }
  }

  private dispatch(courseCohortId: string, type: RecoveryStreamEvent, payload: unknown): void {
    for (const listener of this.subscribers.get(courseCohortId) ?? []) listener(type, payload);
  }

  private unsubscribe(
    courseCohortId: string,
    onEvent: (type: RecoveryStreamEvent, payload: unknown) => void,
  ): void {
    const listeners = this.subscribers.get(courseCohortId);
    listeners?.delete(onEvent);
    if (listeners?.size) return;
    this.subscribers.delete(courseCohortId);
    this.sources.get(courseCohortId)?.close();
    this.sources.delete(courseCohortId);
  }
}

function payloadOf(event: Event): unknown {
  return 'data' in event ? parse(String((event as MessageEvent<string>).data)) : null;
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
