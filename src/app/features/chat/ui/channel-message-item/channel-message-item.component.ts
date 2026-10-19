import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { chatRoleLabelKey } from '../../data-access/course-people.logic';
import { LocalMessageDeliveryStatus } from '../../data-access/chat.models';
import { mentionSegments } from '../../data-access/chat-mentions.logic';
import { UserMiniProfileComponent } from '../../../../shared/ui/user-mini-profile/user-mini-profile.component';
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
  /** Account of the author; with it, another person's name opens their profile card. */
  readonly authorId?: string | null;
  /** Accent of the course, applied to a teacher's bubble. */
  readonly courseAccent?: string | null;
  readonly status: LocalMessageDeliveryStatus;
  /** Neutral text from moderation. Absent uses the shared blocked notice. */
  readonly displayMessage?: string;
  readonly appealPending?: boolean;
  /** Names of the people the message mentions, marked in the text (HU3/16). */
  readonly mentions?: readonly string[];
  /** The message a mention notification opened the room on. */
  readonly highlighted?: boolean;
}

/**
 * One chat bubble. A blocked send replaces the original text with the red notice
 * and offers the appeal. A teacher's bubble takes the course colour.
 *
 * Mentions (HU3/16): each `@Name` is a focusable mark announced as "mención a {name}" and
 * styled with weight and an underline, not only colour. The message a notification opened
 * the room on carries a thick outline and a text badge, and can take the focus.
 */
@Component({
  selector: 'app-channel-message-item',
  standalone: true,
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    InstitutionalMessageBadgeComponent,
    VisionColorPipe,
    UserMiniProfileComponent,
  ],
  template: `
    <article
      class="message"
      tabindex="-1"
      [class.message--me]="message().from === 'me'"
      [class.message--professor]="isTeacher()"
      [class.message--role-admin]="message().authorRole === 'ADMIN'"
      [class.message--role-student]="message().authorRole === 'STUDENT'"
      [class.message--blocked]="isBlocked()"
      [class.message--highlighted]="message().highlighted"
      [class.message--pending]="isPending()"
      [style.--course-accent]="message().courseAccent || '#f59e0b' | visionColor"
    >
      <div class="message__meta">
        @if (miniProfileUserId(); as userId) {
          <app-user-mini-profile [userId]="userId" [name]="heading()">
            <span class="message__name">{{ heading() }}</span>
          </app-user-mini-profile>
        } @else {
          <span class="message__name">{{ heading() }}</span>
        }
        @if (roleLabelKey(); as key) {
          <span class="message__sr-only">{{ key | t }}</span>
        }
        @if (showInstitutional()) {
          <app-institutional-message-badge />
        }
        @if (message().highlighted) {
          <generic-badge tone="gold" appearance="soft" size="sm">
            {{ 'chat.mentions.highlighted' | t }}
          </generic-badge>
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
        <p class="message__text">
          @for (segment of segments(); track $index) {
            @if (segment.mention; as name) {
              <mark class="message__mention" tabindex="0">
                <span class="message__sr-only">
                  {{ 'chat.mentions.mentionOf' | t: { name: name } }}
                </span>
                <span aria-hidden="true">{{ segment.text }}</span>
              </mark>
            } @else {
              <!-- Wrapped so the template's line breaks do not add spaces around the text. -->
              <span>{{ segment.text }}</span>
            }
          }
        </p>
        @if (message().status === 'SENDING') {
          <span class="message__status" role="status">{{ 'chat.courseChannel.sending' | t }}</span>
        } @else if (isPending()) {
          <span
            class="message__status"
            role="status"
            [attr.title]="'chat.channel.pendingReviewTooltip' | t"
          >
            <span aria-hidden="true">🕒</span>
            {{ 'chat.channel.statusPendingReview' | t }}
          </span>
        } @else if (message().appealPending) {
          <span class="message__status">{{ 'chat.appeal.pendingLabel' | t }}</span>
        } @else if (canReport()) {
          <generic-button variant="ghost" size="sm" type="button" (click)="appeal.emit()">
            {{ 'chat.channel.actionReport' | t }}
          </generic-button>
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

    .message--professor .message__name,
    .message--role-admin .message__name {
      color: var(--course-accent);
    }

    .message--role-admin {
      --course-accent: var(--tpi-secondary);
    }

    .message--role-student .message__name {
      box-shadow: inset 0 -2px 0 color-mix(in srgb, currentColor 35%, transparent);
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

    /* A mention reads as one: bold and underlined, in the bubble's own text colour. */
    .message__mention {
      border-radius: var(--radius-control);
      background: transparent;
      color: inherit;
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }

    .message__mention:focus-visible,
    .message:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    .message--highlighted {
      outline: 3px solid var(--tpi-warning);
      outline-offset: 2px;
    }

    .message__sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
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

  /** Author whose card the name opens: someone else's, never the viewer's own line. */
  readonly miniProfileUserId = computed(() =>
    this.message().from === 'me' ? null : (this.message().authorId ?? null),
  );

  readonly isBlocked = computed(
    () => this.message().status === 'BLOCKED' && this.message().from === 'me',
  );

  readonly isPending = computed(() => this.message().status === 'PENDING_REVIEW');

  readonly canAppeal = computed(
    () => this.isBlocked() && SERVER_MESSAGE_ID.test(this.message().id),
  );

  /** A message the dictionary let through can be reported with the same appeal. */
  readonly canReport = computed(
    () =>
      this.message().from === 'them' &&
      this.message().status === 'DELIVERED' &&
      !this.message().appealPending &&
      SERVER_MESSAGE_ID.test(this.message().id),
  );

  readonly showInstitutional = computed(() => this.institutional() && this.isTeacher());

  readonly segments = computed(() =>
    mentionSegments(this.message().text, this.message().mentions ?? []),
  );

  /** Role announced to assistive tech. The visible heading stays the person's name. */
  readonly roleLabelKey = computed(() => chatRoleLabelKey(this.message().authorRole));

  readonly heading = computed(() => {
    const name = this.message().authorName?.trim();
    if (name) return name;
    if (this.message().from === 'me') return 'Vos';
    return 'Participante';
  });
}
