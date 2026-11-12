import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { errorReason, errorStatus } from '../../../core/http';
import { AssistantKeyService } from './assistant-key.service';
import {
  ASSISTANT_KEY_ERROR_REASONS,
  AssistantKeyItem,
  AssistantKeyOverview,
} from './assistant-key.models';

export type AssistantKeyLoadStatus = 'loading' | 'ready' | 'unavailable' | 'error';
export type AssistantKeyOperation = 'save' | 'test' | 'remove';

/** What the last operation told the person: a dictionary key, never raw backend text. */
export interface AssistantKeyFeedback {
  readonly tone: 'success' | 'danger';
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>>;
}

const FEEDBACK_ROOT = 'profile.assistantKey.feedback';

/**
 * State of the student's "Mi key de IA" screen. It holds the stored keys (masked) and the outcome
 * of each operation, and nothing else: the typed key goes through the methods straight to the
 * request and is never kept here, in a signal or in a log.
 */
@Injectable({ providedIn: 'root' })
export class AssistantKeyFacade {
  private readonly service = inject(AssistantKeyService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<AssistantKeyLoadStatus>('loading');
  readonly overview = signal<AssistantKeyOverview | null>(null);
  readonly busy = signal<AssistantKeyOperation | null>(null);
  readonly feedback = signal<AssistantKeyFeedback | null>(null);

  readonly providers = computed(() => this.overview()?.admittedProviders ?? []);
  readonly keys = computed(() => this.overview()?.keys ?? []);

  /** Stored key of a provider, if any. */
  keyOf(provider: string): AssistantKeyItem | undefined {
    return this.keys().find(item => item.provider === provider);
  }

  /** Label the backend gives a provider, or its id while the list is not loaded. */
  labelOf(provider: string): string {
    return this.providers().find(item => item.provider === provider)?.label ?? provider;
  }

  private hasLoaded = false;

  ensureLoaded(): void {
    if (!this.hasLoaded) this.load();
  }

  load(): void {
    this.hasLoaded = true;
    this.status.set('loading');
    this.service
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: overview => {
          this.overview.set(overview);
          this.status.set('ready');
        },
        error: (error: unknown) =>
          this.status.set(errorStatus(error) === 404 ? 'unavailable' : 'error'),
      });
  }

  /**
   * Stores or rotates a key. The caller clears its input right after calling: the key lives only
   * in the request.
   */
  save(provider: string, apiKey: string, consentAccepted: boolean): void {
    const overview = this.overview();
    if (!overview || !consentAccepted || !apiKey.trim() || this.busy()) return;
    const rotating = this.keyOf(provider) !== undefined;
    this.run('save', this.service.save(provider, apiKey, overview.consentVersion), item => {
      this.replaceKey(item);
      this.feedback.set({
        tone: 'success',
        key: `${FEEDBACK_ROOT}.${rotating ? 'rotated' : 'saved'}`,
      });
    });
  }

  /** Tests the typed key, or the stored one when `apiKey` is empty. */
  test(provider: string, apiKey: string): void {
    if (this.busy()) return;
    const typed = apiKey.trim() ? apiKey : undefined;
    this.run('test', this.service.test(provider, typed), result => {
      this.feedback.set({
        tone: 'success',
        key: `${FEEDBACK_ROOT}.tested`,
        params: { latency: result.latencyMs ?? 0 },
      });
    });
  }

  remove(provider: string): void {
    if (this.busy()) return;
    this.run('remove', this.service.remove(provider), () => {
      this.overview.update(current =>
        current
          ? { ...current, keys: current.keys.filter(item => item.provider !== provider) }
          : current,
      );
      this.feedback.set({ tone: 'success', key: `${FEEDBACK_ROOT}.removed` });
    });
  }

  dismissFeedback(): void {
    this.feedback.set(null);
  }

  private run<T>(
    operation: AssistantKeyOperation,
    request: Observable<T>,
    onDone: (value: T) => void,
  ): void {
    this.busy.set(operation);
    this.feedback.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.busy.set(null);
        onDone(value);
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.feedback.set({ tone: 'danger', key: errorKeyOf(error) });
      },
    });
  }

  private replaceKey(item: AssistantKeyItem): void {
    this.overview.update(current =>
      current
        ? {
            ...current,
            keys: [...current.keys.filter(key => key.provider !== item.provider), item].sort(
              (a, b) => a.provider.localeCompare(b.provider),
            ),
          }
        : current,
    );
  }
}

/** Dictionary key of the failure: by the `reason` of the ProblemDetail, then by status. */
export function errorKeyOf(error: unknown): string {
  const reason = errorReason(error);
  if (
    typeof reason === 'string' &&
    (ASSISTANT_KEY_ERROR_REASONS as readonly string[]).includes(reason)
  ) {
    return `${FEEDBACK_ROOT}.errors.${reason}`;
  }
  const status = errorStatus(error);
  if (status === 404) return `${FEEDBACK_ROOT}.errors.providerNotAdmitted`;
  if (status === 0) return `${FEEDBACK_ROOT}.errors.network`;
  return `${FEEDBACK_ROOT}.errors.generic`;
}
