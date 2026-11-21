import { inject } from '@angular/core';

import { Observable } from 'rxjs';

import { snakeToCamel, transformKeys } from '../../../core/utils/case-converter.util';
import {
  EVENT_SOURCE_FACTORY,
  EventSourceFactory,
} from '../../marketplace/data-access/order-status-stream.service';

/** Name of the SSE event emitted by tpi-market casino table streams. */
const TABLE_EVENT = 'table';

/** Numeric value of `EventSource.CLOSED`, avoiding dependency on browser globals in tests. */
const EVENT_SOURCE_CLOSED = 2;

/** Delay before reconnecting after the backend closes an active stream (e.g. 5-minute timeout). */
const DEFAULT_RECONNECT_DELAY_MS = 250;

/** Maximum consecutive reconnect attempts without receiving an event before reporting an error. */
const MAX_CONSECUTIVE_RECONNECT_ERRORS = 5;

export interface CasinoTableStreamOptions<T> {
  /** Custom EventSource factory; defaults to `EVENT_SOURCE_FACTORY` when inside an injection context. */
  readonly eventSourceFactory?: EventSourceFactory;
  /** Returns true when the last received table is closed or finished and must not reconnect. */
  readonly isClosed?: (table: T) => boolean;
  /** Delay before reopening a closed live stream, in milliseconds. */
  readonly reconnectDelayMs?: number;
}

/**
 * Default terminal detector for blackjack and truco tables:
 * a table with no seats left or a finished truco match will not receive further updates.
 */
function defaultIsClosed(table: unknown): boolean {
  if (typeof table !== 'object' || table === null) return false;
  const record = table as Record<string, unknown>;
  const match = record['match'];
  if (
    typeof match === 'object' &&
    match !== null &&
    (match as Record<string, unknown>)['finished'] === true
  ) {
    return true;
  }
  const seats = record['seats'];
  return Array.isArray(seats) && seats.length === 0;
}

function resolveFactory(explicit?: EventSourceFactory): EventSourceFactory {
  if (explicit) return explicit;
  try {
    return inject(EVENT_SOURCE_FACTORY);
  } catch {
    return (url: string): EventSource => new EventSource(url);
  }
}

/**
 * Streams live casino table updates from tpi-market over SSE (`event: table`).
 *
 * - Converts snake_case payloads to camelCase with `transformKeys(snakeToCamel)`.
 * - Completes without reconnecting once the table is closed or finished.
 * - Reconnects automatically when the server closes an active stream (e.g. after the 5-minute
 *   emitter timeout), and closes the `EventSource` cleanly on unsubscribe.
 */
export function casinoTableStream<T>(
  url: string,
  options: CasinoTableStreamOptions<T> = {},
): Observable<T> {
  const createEventSource = resolveFactory(options.eventSourceFactory);
  const isClosed = options.isClosed ?? defaultIsClosed;
  const reconnectDelayMs = options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS;

  return new Observable<T>(subscriber => {
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedBySubscriber = false;
    let receivedAny = false;
    let lastTable: T | undefined;
    let consecutiveErrors = 0;

    const clearReconnect = (): void => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const closeSource = (): void => {
      if (source) {
        source.close();
        source = null;
      }
    };

    const open = (): void => {
      if (closedBySubscriber) return;
      const current = createEventSource(url);
      source = current;

      current.addEventListener(TABLE_EVENT, (message: Event): void => {
        if (closedBySubscriber || source !== current) return;
        let parsed: T;
        try {
          parsed = transformKeys(
            JSON.parse((message as MessageEvent<string>).data),
            snakeToCamel,
          ) as T;
        } catch {
          closeSource();
          subscriber.error(new Error(`Invalid casino table SSE payload from ${url}`));
          return;
        }
        receivedAny = true;
        consecutiveErrors = 0;
        lastTable = parsed;
        subscriber.next(parsed);
        if (isClosed(parsed)) {
          closeSource();
          subscriber.complete();
        }
      });

      current.onerror = (): void => {
        if (closedBySubscriber || source !== current) return;
        if (receivedAny && lastTable !== undefined && isClosed(lastTable)) {
          closeSource();
          subscriber.complete();
          return;
        }
        if (current.readyState !== EVENT_SOURCE_CLOSED) {
          // Browser EventSource is already reconnecting transparently.
          return;
        }
        closeSource();
        if (!receivedAny) {
          subscriber.error(new Error(`Casino table SSE connection closed for ${url}`));
          return;
        }
        consecutiveErrors += 1;
        if (consecutiveErrors > MAX_CONSECUTIVE_RECONNECT_ERRORS) {
          subscriber.error(new Error(`Casino table SSE reconnect failed for ${url}`));
          return;
        }
        clearReconnect();
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          open();
        }, reconnectDelayMs);
      };
    };

    open();

    return (): void => {
      closedBySubscriber = true;
      clearReconnect();
      closeSource();
    };
  });
}
