import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Subscription, timer } from 'rxjs';

import { httpStatusOf } from '../../../../core/interceptors/auth.interceptor';
import { environment } from '../../../../../environments/environment';
import { camelToSnake, transformKeys } from '../../../../core/utils/case-converter.util';
import { StudentAttemptService } from './student-attempt.service';

export type IntegrityEventType =
  | 'VISIBILITY_HIDDEN'
  | 'VISIBILITY_VISIBLE'
  | 'WINDOW_BLUR'
  | 'WINDOW_FOCUS'
  | 'PASTE'
  | 'COPY'
  | 'INPUT_DELTA'
  | 'ANSWER_SNAPSHOT';

export interface IntegrityEvent {
  seq: number;
  type: IntegrityEventType;
  clientTs: string;
  itemVersionId: number | null;
  data: Record<string, unknown>;
}

const BATCH_SIZE = 200;
/** Wait before retrying a throttled batch whose Retry-After header is not available. */
const DEFAULT_RETRY_AFTER_SECONDS = 5;
const FLUSH_MS = 10_000;
const BEACON_LIMIT_BYTES = 60_000;

/** Queues telemetry for one attempt and sends idempotent batches. */
@Injectable({ providedIn: 'root' })
export class IntegrityTelemetryService {
  private readonly attempts = inject(StudentAttemptService);
  private readonly queue: IntegrityEvent[] = [];
  private readonly copiedText = new Set<string>();
  private attemptId: string | null = null;
  private activeItem: (() => number | null) | null = null;
  private sequence = 0;
  private interval: ReturnType<typeof setInterval> | undefined;
  private sending = false;
  private retryTimer: Subscription | null = null;
  private retryBatch: IntegrityEvent[] | null = null;

  start(attemptId: string, activeItem: () => number | null): void {
    this.stop();
    this.attemptId = attemptId;
    this.activeItem = activeItem;
    try {
      this.sequence = Number(sessionStorage.getItem(this.sequenceKey(attemptId))) || 0;
    } catch {
      this.sequence = 0;
    }
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    this.interval = setInterval(() => this.flush(), FLUSH_MS);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('copy', this.onClipboardCopy);
    document.addEventListener('cut', this.onClipboardCopy);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('focus', this.onFocus);
    window.addEventListener('pagehide', this.onPageHide);
  }

  stop(): void {
    if (this.attemptId && this.queue.length > 0) this.flushOnExit();
    if (this.interval !== undefined) clearInterval(this.interval);
    this.interval = undefined;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      document.removeEventListener('copy', this.onClipboardCopy);
      document.removeEventListener('cut', this.onClipboardCopy);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.onBlur);
      window.removeEventListener('focus', this.onFocus);
      window.removeEventListener('pagehide', this.onPageHide);
    }
    this.retryTimer?.unsubscribe();
    this.retryTimer = null;
    this.attemptId = null;
    this.activeItem = null;
    this.copiedText.clear();
    this.queue.length = 0;
    this.sequence = 0;
    this.retryBatch = null;
  }

  record(
    type: IntegrityEventType,
    data: Record<string, unknown> = {},
    itemVersionId?: number,
  ): void {
    if (!this.attemptId) return;
    this.queue.push({
      seq: this.sequence++,
      type,
      clientTs: new Date().toISOString(),
      itemVersionId: itemVersionId ?? this.activeItem?.() ?? null,
      data,
    });
    try {
      sessionStorage.setItem(this.sequenceKey(this.attemptId), String(this.sequence));
    } catch {
      // Sequence numbers remain monotonic for the current page when storage is unavailable.
    }
    if (this.queue.length >= BATCH_SIZE) this.flush();
  }

  markCopied(text: string): void {
    const normalized = text.trim();
    if (normalized) this.copiedText.add(normalized);
  }

  wasCopied(text: string): boolean {
    return this.copiedText.has(text.trim());
  }

  flush(): void {
    if (this.sending || !this.attemptId || !this.queue.length) return;
    const attemptId = this.attemptId;
    const batch = this.retryBatch ?? this.queue.slice(0, BATCH_SIZE);
    this.sending = true;
    this.attempts.sendTelemetry(attemptId, batch).subscribe({
      next: () => this.accept(batch),
      error: error => this.failed(batch, error),
    });
  }

  /** Uses cookie-authenticated sendBeacon; fetch with keepalive is the jsdom/unsupported fallback. */
  flushOnExit(): void {
    if (!this.attemptId || !this.queue.length || typeof navigator === 'undefined') return;
    const batches: IntegrityEvent[][] = [];
    let batch: IntegrityEvent[] = [];
    for (const event of this.queue) {
      const candidate = [...batch, event];
      const body = JSON.stringify(transformKeys({ events: candidate }, camelToSnake));
      if (
        batch.length &&
        (candidate.length > BATCH_SIZE || new Blob([body]).size > BEACON_LIMIT_BYTES)
      ) {
        batches.push(batch);
        batch = [event];
      } else {
        batch = candidate;
      }
    }
    if (batch.length) batches.push(batch);
    const endpoint = `${environment.apiUrl}/theoretical-challenge/attempts/${this.attemptId}/telemetry`;
    const sent = new Set<number>();
    for (const events of batches) {
      const body = JSON.stringify(transformKeys({ events }, camelToSnake));
      const payload = new Blob([body], { type: 'application/json' });
      const sentWithBeacon =
        typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(endpoint, payload);
      if (sentWithBeacon) {
        for (const event of events) sent.add(event.seq);
      } else if (typeof fetch === 'function') {
        // HttpGenericService uses cookie credentials; no Authorization header is added by an interceptor.
        void fetch(endpoint, {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body,
        }).catch(() => undefined);
        for (const event of events) sent.add(event.seq);
      }
    }
    if (sent.size) {
      for (let index = this.queue.length - 1; index >= 0; index--) {
        if (sent.has(this.queue[index].seq)) this.queue.splice(index, 1);
      }
    }
  }

  pending(): readonly IntegrityEvent[] {
    return [...this.queue];
  }

  private readonly onVisibilityChange = (): void => {
    const hidden = document.visibilityState === 'hidden';
    this.record(hidden ? 'VISIBILITY_HIDDEN' : 'VISIBILITY_VISIBLE');
    if (hidden) this.flushOnExit();
  };
  private readonly onBlur = (): void => this.record('WINDOW_BLUR');
  private readonly onFocus = (): void => this.record('WINDOW_FOCUS');
  private readonly onPageHide = (): void => this.flushOnExit();
  private readonly onClipboardCopy = (event: ClipboardEvent): void => {
    const target = event.target;
    const field =
      target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
        ? target
        : document.activeElement instanceof HTMLInputElement ||
            document.activeElement instanceof HTMLTextAreaElement
          ? document.activeElement
          : null;
    const start = field?.selectionStart;
    const end = field?.selectionEnd;
    const text = field
      ? start !== null && start !== undefined && end !== null && end !== undefined && end > start
        ? field.value.slice(start, end)
        : ''
      : (document.getSelection()?.toString() ?? '');
    this.markCopied(text);
  };

  private accept(batch: readonly IntegrityEvent[]): void {
    const sent = new Set(batch.map(event => event.seq));
    for (let index = this.queue.length - 1; index >= 0; index--) {
      if (sent.has(this.queue[index].seq)) this.queue.splice(index, 1);
    }
    this.sending = false;
    this.retryBatch = null;
    if (this.queue.length >= BATCH_SIZE) this.flush();
  }

  private failed(batch: readonly IntegrityEvent[], error: unknown): void {
    this.sending = false;
    // The interceptor turns a problem body into an ApiError, so the status is read from either form.
    const status = httpStatusOf(error) ?? -1;
    if ([400, 404, 409].includes(status)) {
      this.accept(batch);
      return;
    }
    if (status === 429 || status === 0) {
      this.retryBatch = [...batch];
      const seconds = status === 429 ? this.retryAfterSeconds(error) : 1;
      this.retryTimer?.unsubscribe();
      this.retryTimer = timer(seconds * 1000).subscribe(() => this.flush());
      return;
    }
    this.retryBatch = null;
    this.accept(batch);
  }

  private retryAfterSeconds(error: unknown): number {
    // An ApiError no longer carries the headers: without Retry-After, wait a conservative default.
    const header = error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null;
    if (!header) return DEFAULT_RETRY_AFTER_SECONDS;
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.max(0, seconds);
    const date = Date.parse(header);
    return Number.isNaN(date) ? 1 : Math.max(0, (date - Date.now()) / 1000);
  }

  private sequenceKey(attemptId: string): string {
    return `tc.integrity-seq.${attemptId}`;
  }
}
