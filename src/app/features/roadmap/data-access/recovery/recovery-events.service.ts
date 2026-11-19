import { InjectionToken, Injectable, inject } from '@angular/core';

/** Abre la conexión SSE de recuperación. Los tests la reemplazan. */
export type RecoveryEventSourceFactory = (url: string, withCredentials: boolean) => EventSource;

/** Fábrica de `EventSource`; jsdom no la implementa, así que los tests la sustituyen. */
export const RECOVERY_EVENT_SOURCE_FACTORY = new InjectionToken<RecoveryEventSourceFactory>(
  'RECOVERY_EVENT_SOURCE_FACTORY',
  {
    providedIn: 'root',
    factory: (): RecoveryEventSourceFactory => {
      return (url: string, withCredentials: boolean): EventSource => {
        if (typeof EventSource === 'undefined') {
          throw new Error('EventSource is not available');
        }
        return new EventSource(url, { withCredentials });
      };
    },
  },
);

/** Eventos que publica el backend de recuperación. */
export type RecoveryStreamEvent =
  | 'recovery_job_updated'
  | 'recovery_review_required'
  | 'recovery_candidate_added'
  | 'recovery_node_created'
  | 'recovery_retry_exhausted'
  | 'roadmap_section_changed'
  | 'progress_changed';

const EVENTS: readonly RecoveryStreamEvent[] = [
  'recovery_job_updated',
  'recovery_review_required',
  'recovery_candidate_added',
  'recovery_node_created',
  'recovery_retry_exhausted',
  'roadmap_section_changed',
  'progress_changed',
];

/**
 * SSE por curso de Roadmap. La conexión usa la cookie de sesión (`withCredentials`) y se
 * reconecta sola; si el navegador no soporta `EventSource`, el store sigue con el snapshot REST.
 */
@Injectable({ providedIn: 'root' })
export class RecoveryEventsService {
  private readonly createEventSource = inject(RECOVERY_EVENT_SOURCE_FACTORY);
  private source: EventSource | null = null;

  /**
   * Abre el stream de una cohorte.
   * @param courseCohortId cohorte
   * @param onEvent qué hacer con cada evento y su payload
   */
  connect(
    courseCohortId: string,
    onEvent: (type: RecoveryStreamEvent, payload: unknown) => void,
  ): void {
    this.disconnect();
    try {
      const source = this.createEventSource(
        `/api/roadmap/courses/${encodeURIComponent(courseCohortId)}/events`,
        true,
      );
      for (const type of EVENTS) {
        source.addEventListener(type, (event: Event) => {
          onEvent(type, payloadOf(event));
        });
      }
      source.onmessage = (event: MessageEvent<string>): void => {
        onEvent('recovery_job_updated', parse(event.data));
      };
      this.source = source;
    } catch {
      this.source = null;
    }
  }

  /** Cierra la conexión. */
  disconnect(): void {
    this.source?.close();
    this.source = null;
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
