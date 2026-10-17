import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { LocalMessageDeliveryStatus } from '../../data-access/chat.models';
import { InstitutionalMessageBadgeComponent } from '../institutional-message-badge/institutional-message-badge.component';

const SERVER_MESSAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One line of a course channel, already resolved for the view. */
export interface CourseChannelMessage {
  readonly id: string;
  readonly text: string;
  readonly from: 'me' | 'them';
  /** Platform role of the author, or `null` when it cannot be resolved. */
  readonly authorRole: string | null;
  /** Person's name. When present it replaces the generic "Alumno" label. */
  readonly authorName?: string | null;
  /** Accent of the course, applied to a teacher's bubble. */
  readonly courseAccent?: string | null;
  readonly status: LocalMessageDeliveryStatus;
  /** Neutral text from moderation. Absent uses the shared blocked notice. */
  readonly displayMessage?: string;
  readonly appealPending?: boolean;
}

/**
 * One chat bubble. A blocked send replaces the original text with the red notice
 * and offers the appeal. A teacher's bubble takes the course colour.
 */
@Component({
  selector: 'app-channel-message-item',
  standalone: true,
  imports: [TPipe, GenericButton, InstitutionalMessageBadgeComponent],
  template: `
    <article
      class="message"
      [class.message--me]="message().from === 'me'"
      [class.message--professor]="isTeacher()"
      [class.message--blocked]="isBlocked()"
      [class.message--pending]="isPending()"
      [style.--course-accent]="message().courseAccent || '#f59e0b'"
    >
      <div class="message__meta">
        <span class="message__name">{{ heading() }}</span>
        @if (showInstitutional()) {
          <app-institutional-message-badge />
        }
      </div>
      @if (isBlocked()) {
        <p class="message__text">{{ 'chat.channel.blockedNotice' | t }}</p>
        @if (canAppeal()) {
          @if (message().appealPending) {
            <span class="message__status">{{ 'chat.appeal.pendingLabel' | t }}</span>
          } @else {
            <generic-button variant="danger" size="sm" type="button" (click)="appeal.emit()">
              {{ 'chat.channel.actionAppeal' | t }}
            </generic-button>
          }
        }
      } @else {
        <p class="message__text">{{ message().text }}</p>
        @if (message().status === 'SENDING') {
          <span class="message__status" role="status">{{ 'chat.courseChannel.sending' | t }}</span>
        } @else if (isPending()) {
          <span
            class="message__status"
            role="status"
            [attr.title]="'chat.channel.pendingReviewTooltip' | t"
            [attr.aria-describedby]="'pending-hint-' + message().id"
          >
            <span aria-hidden="true">🕒</span>
            {{ 'chat.channel.statusPendingReview' | t }}
            <span [id]="'pending-hint-' + message().id" class="sr-only">
              {{ 'chat.channel.pendingReviewTooltip' | t }}
            </span>
          </span>
        }
      }
    </article>
  `,
  styles: `
    :host {
      display: flex;
    }

    :host:has(.message--me) {
      justify-content: flex-end;
    }

    .message {
      display: grid;
      gap: 0.35rem;
      max-width: min(36rem, 85%);
      padding: 0.8rem 1rem;
      border: 1px solid var(--border-subtle, var(--tpi-border));
      border-radius: 1.15rem 1.15rem 1.15rem 0.35rem;
      background: var(--bg-surface-alt, var(--tpi-surface));
      box-shadow: 0 8px 18px rgb(0 0 0 / 12%);
      color: var(--text-primary, var(--tpi-text));
    }

    .message--me {
      border: 0;
      border-radius: 1.15rem 1.15rem 0.35rem 1.15rem;
      background: var(--accent-primary);
      box-shadow: 0 8px 18px color-mix(in srgb, var(--accent-primary) 35%, transparent);
      color: var(--bg-app, #fff);
    }

    .message--professor {
      border-color: var(--course-accent);
      box-shadow:
        0 0 0 1px var(--course-accent),
        0 14px 30px color-mix(in srgb, var(--course-accent) 35%, transparent);
    }

    .message--blocked {
      background: color-mix(in srgb, #ef4444 16%, var(--bg-surface, #fff));
      box-shadow: 0 8px 18px rgb(239 68 68 / 20%);
      color: #fecaca;
    }

    :host-context([data-theme='light']) .message--blocked {
      color: #991b1b;
    }

    .message__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .message__name {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .message--professor .message__name {
      color: var(--course-accent);
    }

    .message__text {
      margin: 0;
      overflow-wrap: anywhere;
      line-height: 1.4;
    }

    .message--blocked .message__text {
      color: inherit;
      font-weight: 600;
    }

    .message--pending .message__text {
      opacity: 0.75;
    }

    .message--pending .message__status {
      opacity: 1;
    }

    .message__status {
      font-size: 0.75rem;
      opacity: 0.8;
    }

    /* Inside the chat panel: smaller text, tighter bubble and no glow, as in the panel mock. */
        :host(.message-compact) .message {
          gap: var(--space-1);
          max-width: 88%;
          padding: var(--space-2) var(--space-3);
          box-shadow: none;
        }

        :host(.message-compact) .message__text {
          font-size: var(--fs-ui);
          line-height: 1.35;
        }

        .sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
    }
  `,
  host: { '[class.message-compact]': 'compact' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelMessageItemComponent {
  /** True when the message is shown inside the chat panel (see `CHAT_COMPACT_LAYOUT`). */
  protected readonly compact = inject(CHAT_COMPACT_LAYOUT);
  readonly message = input.required<CourseChannelMessage>();
  /** When true, teacher messages also carry the institutional badge (HU3/4). */
  readonly institutional = input(false);
  readonly appeal = output<void>();

  readonly isTeacher = computed(() => {
    const role = this.message().authorRole;
    return role === 'PROFESSOR' || role === 'TEACHER';
  });

  readonly isBlocked = computed(
    () => this.message().status === 'BLOCKED' && this.message().from === 'me',
  );

  readonly isPending = computed(() => this.message().status === 'PENDING_REVIEW');

  readonly canAppeal = computed(
    () => this.isBlocked() && SERVER_MESSAGE_ID.test(this.message().id),
  );

  readonly showInstitutional = computed(() => this.institutional() && this.isTeacher());

  readonly heading = computed(() => {
    const name = this.message().authorName?.trim();
    if (name) return name;
    if (this.message().from === 'me') return 'Vos';
    if (this.isTeacher()) return 'Docente';
    if (this.message().authorRole === 'STUDENT') return 'Alumno';
    return 'Participante';
  });
}
