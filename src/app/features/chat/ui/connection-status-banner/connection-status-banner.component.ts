import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import { ConnectionStatus } from '../../data-access/chat-connection.models';

/** How long the "Reconectado ✓" success message stays visible (ms). */
const RECONNECTED_VISIBLE_MS = 2500;

/**
 * Accessible banner shown whenever the WebSocket is not fully connected.
 *
 * HU3/10 T09 — Reconexión con backoff exponencial y banner accesible.
 *
 * Announces three events via `role="status"` `aria-live="polite"`:
 *  - "Reconectando…"   while the client is retrying (CONNECTING state)
 *  - "Sin conexión"    if all retries are exhausted (DISCONNECTED state)
 *  - "Reconectado ✓"   for 2.5 s after a successful re-connection
 *
 * Coordination rule: this component owns the reconnecting / no-connection
 * notice.  PresenceIndicatorComponent (HU3/14 T09) silences its own state
 * indicator while this banner is visible to avoid duplicate announcements.
 */
@Component({
  selector: 'app-connection-status-banner',
  standalone: true,
  template: `
    <div class="live-region" role="status" aria-live="polite" aria-atomic="true">
      @if (showReconnected()) {
        <div class="banner banner--reconnected">
          <span class="banner__icon" aria-hidden="true">✓</span>
          <span class="banner__text">Reconectado</span>
        </div>
      } @else if (isReconnecting()) {
        <div class="banner banner--reconnecting">
          <span class="banner__icon" aria-hidden="true">↺</span>
          <span class="banner__text">
            Reconectando…
            @if (attempt() > 1) {
              <span class="banner__attempt">(intento {{ attempt() }})</span>
            }
          </span>
        </div>
      } @else if (isDisconnected()) {
        <div class="banner banner--disconnected">
          <span class="banner__icon" aria-hidden="true">⚠</span>
          <span class="banner__text">Sin conexión</span>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      /* The live region is always in the DOM so the screen reader keeps a
         subscription to it and receives every state-change announcement. */
      .live-region {
        /* Takes no space when empty */
        min-height: 0;
      }

      .banner {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.5rem 1rem;
        font-size: 0.875rem;
        font-weight: 500;
        border-radius: var(--tpi-radius-sm, 0.25rem);
        animation: slide-in 200ms ease-out;
      }

      @keyframes slide-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .banner--reconnecting {
        background: color-mix(in srgb, var(--tpi-warning, #f59e0b) 15%, transparent);
        color: var(--tpi-warning, #b45309);
        border: 1px solid color-mix(in srgb, var(--tpi-warning, #f59e0b) 40%, transparent);
      }

      .banner--disconnected {
        background: color-mix(in srgb, var(--tpi-danger, #ef4444) 12%, transparent);
        color: var(--tpi-danger, #dc2626);
        border: 1px solid color-mix(in srgb, var(--tpi-danger, #ef4444) 30%, transparent);
      }

      .banner--reconnected {
        background: color-mix(in srgb, var(--tpi-success, #22c55e) 12%, transparent);
        color: var(--tpi-success, #16a34a);
        border: 1px solid color-mix(in srgb, var(--tpi-success, #22c55e) 30%, transparent);
      }

      .banner__icon {
        flex-shrink: 0;
        font-size: 1rem;
      }

      .banner--reconnecting .banner__icon {
        animation: spin 1.2s linear infinite;
        display: inline-block;
      }

      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }

      .banner__text {
        display: flex;
        align-items: center;
        gap: 0.25rem;
      }

      .banner__attempt {
        opacity: 0.75;
        font-weight: 400;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionStatusBannerComponent {
  private readonly destroyRef = inject(DestroyRef);

  /** Current connection lifecycle state. */
  readonly status = input<ConnectionStatus>('CONNECTED');

  /** Current reconnect attempt number (0 when connected or not retrying). */
  readonly attempt = input(0);

  readonly isReconnecting = computed(() => this.status() === 'CONNECTING');
  readonly isDisconnected = computed(() => this.status() === 'DISCONNECTED');

  /** True for RECONNECTED_VISIBLE_MS after a successful re-connection. */
  readonly showReconnected = signal(false);

  private hadFailure = false;
  private reconnectedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Track whether the connection has ever been lost in this session so we
    // know whether a CONNECTED transition is an initial connect (no banner)
    // or a recovery (show brief "Reconectado ✓" announcement).
    effect(() => {
      const s = this.status();
      if (s === 'CONNECTING' || s === 'DISCONNECTED') {
        this.hadFailure = true;
        // Clear a previous "Reconectado" banner if the connection drops again
        // before the timer fires.
        if (this.reconnectedTimer !== null) {
          clearTimeout(this.reconnectedTimer);
          this.reconnectedTimer = null;
          this.showReconnected.set(false);
        }
      } else if (s === 'CONNECTED' && this.hadFailure) {
        this.hadFailure = false;
        this.showReconnected.set(true);
        this.reconnectedTimer = setTimeout(() => {
          this.showReconnected.set(false);
          this.reconnectedTimer = null;
        }, RECONNECTED_VISIBLE_MS);
      }
    });

    this.destroyRef.onDestroy(() => {
      if (this.reconnectedTimer !== null) {
        clearTimeout(this.reconnectedTimer);
      }
    });
  }
}
