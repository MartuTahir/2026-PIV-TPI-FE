import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ConnectionStatus, PresenceParticipant } from '../../data-access/chat-connection.models';

/** Maximum avatars to display before the "y N más" overflow badge. */
const DEFAULT_MAX_VISIBLE = 5;

/**
 * Shows who is present in the chat room and the state of the current connection.
 *
 * HU3/14 T09 — Componente UI Angular 22: indicador de presencia en la sala
 * y estado de conexión.
 *
 * Coordination rule: when the connection is not CONNECTED, this component
 * hides the participant list entirely (no error) because ConnectionStatusBanner
 * (HU3/10 T09) already announces the reconnecting/no-connection state.  Only
 * the inline connection dot is kept visible so the header retains a minimal
 * spatial hint without duplicating the banner's live region.
 */
@Component({
  selector: 'app-presence-indicator',
  standalone: true,
  template: `
    <div class="presence" aria-label="Estado de la sala">
      <!-- Connection dot (always visible, no duplicate announcement) -->
      <span
        class="presence__dot"
        [class.presence__dot--connected]="isConnected()"
        [class.presence__dot--connecting]="isConnecting()"
        [class.presence__dot--disconnected]="isDisconnected()"
        [attr.title]="connectionLabel()"
        aria-hidden="true"
      ></span>

      <!-- Participant avatars — hidden when presence is unavailable -->
      @if (showParticipants()) {
        <div
          class="presence__avatars"
          aria-live="polite"
          aria-atomic="false"
          [attr.aria-label]="participantsLabel()"
        >
          @for (p of visibleParticipants(); track p.userId) {
            <span
              class="presence__avatar"
              [title]="p.displayName"
              [attr.aria-label]="p.displayName"
            >
              {{ initials(p.displayName) }}
            </span>
          }
          @if (overflow() > 0) {
            <span class="presence__overflow" [title]="overflowTitle()">+{{ overflow() }}</span>
          }
          @if (participants().length === 0) {
            <span class="presence__empty">Sin participantes</span>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
      }

      .presence {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
      }

      /* Connection dot */

      .presence__dot {
        display: inline-block;
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        flex-shrink: 0;
        transition: background-color 200ms ease;
      }

      .presence__dot--connected {
        background: var(--tpi-success, #22c55e);
      }

      .presence__dot--connecting {
        background: var(--tpi-warning, #f59e0b);
        animation: pulse 1.2s ease-in-out infinite;
      }

      .presence__dot--disconnected {
        background: var(--tpi-text-secondary, #9ca3af);
      }

      @keyframes pulse {
        0%,
        100% {
          opacity: 1;
        }
        50% {
          opacity: 0.4;
        }
      }

      /* Participant avatars */

      .presence__avatars {
        display: inline-flex;
        align-items: center;
        gap: 0.125rem;
      }

      .presence__avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 50%;
        font-size: 0.625rem;
        font-weight: 600;
        background: var(--tpi-primary, #6366f1);
        color: #fff;
        border: 1px solid var(--tpi-bg, #ffffff);
        cursor: default;
        user-select: none;
      }

      .presence__overflow {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 1.5rem;
        padding: 0 0.375rem;
        border-radius: 0.75rem;
        font-size: 0.625rem;
        font-weight: 600;
        background: var(--tpi-surface, #f3f4f6);
        color: var(--tpi-text-secondary, #6b7280);
        border: 1px solid var(--tpi-border, #e5e7eb);
        cursor: default;
        user-select: none;
      }

      .presence__empty {
        font-size: 0.75rem;
        color: var(--tpi-text-secondary, #9ca3af);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresenceIndicatorComponent {
  /** Current connection lifecycle state. */
  readonly status = input<ConnectionStatus>('CONNECTED');

  /** Participants in this channel as reported by the server. */
  readonly participants = input<PresenceParticipant[]>([]);

  /**
   * Whether presence data is available (false when Redis is in degraded mode).
   * When false, the participant list is hidden — no error is shown.
   */
  readonly available = input(true);

  /** Maximum participant avatars to show before the overflow badge. */
  readonly maxVisible = input(DEFAULT_MAX_VISIBLE);

  // ── Derived ───────────────────────────────────────────────────────────────

  readonly isConnected = computed(() => this.status() === 'CONNECTED');
  readonly isConnecting = computed(() => this.status() === 'CONNECTING');
  readonly isDisconnected = computed(() => this.status() === 'DISCONNECTED');

  /**
   * Presence is shown only when available AND connected.
   * When the banner (HU3/10 T09) is visible, we hide the list to avoid
   * showing two notices about the same disconnection event.
   */
  readonly showParticipants = computed(() => this.available() && this.isConnected());

  readonly visibleParticipants = computed(() => this.participants().slice(0, this.maxVisible()));

  readonly overflow = computed(() => Math.max(0, this.participants().length - this.maxVisible()));

  readonly connectionLabel = computed(() => {
    switch (this.status()) {
      case 'CONNECTED':
        return 'Conectado';
      case 'CONNECTING':
        return 'Reconectando…';
      case 'DISCONNECTED':
        return 'Sin conexión';
    }
  });

  readonly participantsLabel = computed(() => {
    const total = this.participants().length;
    if (total === 0) {
      return 'Sin participantes presentes';
    }
    const names = this.visibleParticipants()
      .map(p => p.displayName)
      .join(', ');
    const extra = this.overflow();
    return extra > 0 ? `${names} y ${extra} más` : names;
  });

  readonly overflowTitle = computed(() => {
    const extra = this.participants().slice(this.maxVisible());
    return extra.map(p => p.displayName).join(', ');
  });

  initials(displayName: string): string {
    return displayName
      .split(' ')
      .slice(0, 2)
      .map(w => w.charAt(0).toUpperCase())
      .join('');
  }
}
