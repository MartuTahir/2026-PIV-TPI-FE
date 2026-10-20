import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { chatRoleLabelKey } from '../../data-access/course-people.logic';
import { LocalMessageDeliveryStatus } from '../../data-access/chat.models';
import { mentionSegments } from '../../data-access/chat-mentions.logic';
import { ReplyQuote } from '../../data-access/chat-reply.logic';
import { UserMiniProfileComponent } from '../../../../shared/ui/user-mini-profile/user-mini-profile.component';
import { isPlaceholderPersonName } from '../../data-access/person-name';
import { InstitutionalMessageBadgeComponent } from '../institutional-message-badge/institutional-message-badge.component';
import { ResolvedPersonNameComponent } from '../resolved-person-name/resolved-person-name.component';

const SERVER_MESSAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One entry of the actions menu of a message. */
interface MessageMenuItem {
  readonly id: 'reply' | 'copy' | 'report';
  readonly label: string;
  readonly danger?: boolean;
}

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
  /** The teacher kept the block after the review. */
  readonly appealRemoved?: boolean;
  /** Names of the people the message mentions, marked in the text (HU3/16). */
  readonly mentions?: readonly string[];
  /** The message a mention notification opened the room on. */
  readonly highlighted?: boolean;
  /** The message this one answers, already with the author named (HU3/22). */
  readonly replyTo?: ReplyQuote;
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
    GenericButtonStyle,
    GenericIcon,
    InstitutionalMessageBadgeComponent,
    ResolvedPersonNameComponent,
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
      [class.message--with-menu]="hasMenu()"
      [style.--course-accent]="message().courseAccent || '#f59e0b' | visionColor"
    >
      <div class="message__meta">
        @if (miniProfileUserId(); as userId) {
          <app-user-mini-profile [userId]="userId" [name]="heading() || userId">
            @if (heading(); as name) {
              <span class="message__name">{{ name }}</span>
            } @else {
              <app-resolved-person-name [userId]="userId" />
            }
          </app-user-mini-profile>
        } @else if (heading(); as name) {
          <span class="message__name">{{ name }}</span>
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
        <p class="message__text">
          {{
            (message().appealRemoved ? 'chat.appeal.removedLabel' : 'chat.channel.blockedNotice')
              | t
          }}
        </p>
        @if (message().appealPending) {
          <span class="message__status">{{ 'chat.appeal.pendingLabel' | t }}</span>
        } @else if (canAppeal() && !message().appealRemoved) {
          <generic-button variant="danger" size="sm" type="button" (click)="appeal.emit()">
            {{ 'chat.channel.actionAppeal' | t }}
          </generic-button>
        }
      } @else {
        @if (message().replyTo; as quote) {
          <div class="message__quote" [class.message__quote--unavailable]="!quote.available">
            <span class="message__sr-only">{{ 'chat.reply.inReplyTo' | t }}</span>
            @if (quote.available) {
              <span class="message__quote-name">
                {{ quote.authorName ?? ('chat.reply.participant' | t) }}
              </span>
            }
            <span class="message__quote-text">
              {{ quote.available ? quote.text : ('chat.reply.unavailable' | t) }}
            </span>
          </div>
        }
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
        }
      }
      @if (hasMenu()) {
        <div class="message__actions">
          <button
            genericButton
            type="button"
            variant="quiet"
            size="sm"
            class="message__menu-trigger"
            aria-haspopup="dialog"
            [attr.aria-label]="menuLabel()"
            [attr.aria-expanded]="menuOpen()"
            [attr.aria-controls]="menuOpen() ? menuDomId() : null"
            (click)="toggleMenu()"
          >
            <span class="message__chevron" aria-hidden="true">
              <generic-icon name="chevron" [size]="14" />
            </span>
          </button>
        </div>
        @if (menuOpen()) {
          <ul class="message-menu" role="list" [id]="menuDomId()">
            @for (item of menuItems(); track item.id) {
              <li class="message-menu__row" [class.message-menu__row--danger]="item.danger">
                <button
                  genericButton
                  type="button"
                  variant="quiet"
                  size="sm"
                  class="message-menu__item"
                  [class.message-menu__item--danger]="item.danger"
                  (click)="onMenuSelect(item)"
                >
                  {{ item.label }}
                </button>
              </li>
            }
          </ul>
        }
      }
    </article>
  `,
  styles: `
    :host {
      display: flex;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
    }

    :host:has(.message--me) {
      justify-content: flex-end;
    }

    .message {
      position: relative;
      display: grid;
      box-sizing: border-box;
      gap: 0.35rem;
      max-width: min(36rem, 100%);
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

    /* A small down arrow in the corner of the bubble: it takes no room of its own. */
    .message__actions {
      position: absolute;
      top: 0.25rem;
      right: 0.25rem;
      border-radius: var(--radius-control);
      background: inherit;
      opacity: 0;
      transition: opacity 120ms ease;
    }

    .message--with-menu .message__meta {
      padding-right: 1.75rem;
    }

    /* The arrow is small, but the click target keeps 24px (WCAG 2.2 target size). */
    .message__chevron {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.5rem;
      height: 1.5rem;
    }

    .message__chevron generic-icon {
      transform: rotate(90deg);
    }

    .message__menu-trigger {
      display: inline-flex;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: var(--radius-control);
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .message__menu-trigger:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    /* The menu stays inside the bubble, so it cannot leave the chat frame. */
    .message-menu {
      position: absolute;
      z-index: 2;
      top: 2rem;
      right: 0.35rem;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      gap: var(--space-1);
      width: min(10.5rem, calc(100% - 0.7rem));
      margin: 0;
      padding: var(--space-1);
      list-style: none;
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-card);
      background: var(--bg-surface);
      box-shadow: var(--shadow-card);
      color: var(--text-primary);
    }

    .message-menu__item {
      width: 100%;
      justify-content: flex-start;
    }

    .message-menu__item--danger {
      color: var(--tpi-danger);
    }

    .message-menu__row--danger {
      margin-top: var(--space-1);
      padding-top: var(--space-1);
      border-top: 1px solid var(--border-subtle);
    }

    .message:hover .message__actions,
    .message:focus-within .message__actions,
    .message__actions:has([aria-expanded='true']) {
      opacity: 1;
    }

    /* No hover on touch screens: the dots stay visible there. */
    @media (hover: none) {
      .message__actions {
        opacity: 1;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .message__actions {
        transition: none;
      }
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

    /* The answered message above the text, as in a messaging app: a bar, its author and two lines. */
    .message__quote {
      display: grid;
      gap: var(--space-1);
      padding: var(--space-1) var(--space-2);
      border-left: 3px solid color-mix(in srgb, currentColor 60%, transparent);
      border-radius: var(--radius-control);
      background: color-mix(in srgb, currentColor 12%, transparent);
    }

    .message__quote-name {
      font-size: var(--fs-small);
      font-weight: 700;
    }

    .message__quote-text {
      display: -webkit-box;
      overflow: hidden;
      font-size: var(--fs-small);
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    .message__quote--unavailable .message__quote-text {
      font-style: italic;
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
  /** Report of someone else's message, or appeal of the author's own blocked one: same flow. */
  readonly appeal = output<void>();
  /** The person picked "Responder". The reply itself is built by a later feature. */
  readonly reply = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // The popover ignores a click that lands in another overlay, and the chat panel is itself
    // inside the overlay of the topbar: so while the menu is open, any click outside it closes it.
    effect(onCleanup => {
      if (!this.menuOpen()) return;
      const closeOnOutsideClick = (event: Event): void => {
        const target = event.target instanceof Element ? event.target : null;
        // This arrow toggles the menu by itself and a click inside the menu is a choice.
        if (target?.closest('.message-menu')) return;
        const arrow = target?.closest('.message__actions');
        if (arrow && this.host.nativeElement.contains(arrow)) return;
        this.menuOpen.set(false);
      };
      this.document.addEventListener('click', closeOnOutsideClick);
      onCleanup(() => this.document.removeEventListener('click', closeOnOutsideClick));
    });
  }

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

  /** Only a message the server has stored can be answered: the backend refuses a parent it does not know. */
  private readonly canReply = computed(() => SERVER_MESSAGE_ID.test(this.message().id));

  /** A message the dictionary let through can be reported with the same appeal. */
  readonly canReport = computed(
    () =>
      this.message().from === 'them' &&
      this.message().status === 'DELIVERED' &&
      !this.message().appealPending &&
      !this.message().appealRemoved &&
      SERVER_MESSAGE_ID.test(this.message().id),
  );

  /** Only a delivered message has actions: the others are still being sent, reviewed or blocked. */
  protected readonly hasMenu = computed(() => this.message().status === 'DELIVERED');

  protected readonly menuLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('chat.channel.menuLabel', { name: this.heading() });
  });

  protected readonly menuOpen = signal(false);

  protected menuDomId(): string {
    return `message-menu-${this.message().id || 'local'}`;
  }

  protected toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }

  protected readonly menuItems = computed<MessageMenuItem[]>(() => {
    this.i18n.lang();
    const items: MessageMenuItem[] = [
      { id: 'copy', label: this.i18n.t('chat.channel.actionCopy') },
    ];
    if (this.canReply()) {
      items.unshift({ id: 'reply', label: this.i18n.t('chat.channel.actionReply') });
    }
    if (this.canReport()) {
      items.push({ id: 'report', label: this.i18n.t('chat.channel.actionReport'), danger: true });
    }
    return items;
  });

  protected onMenuSelect(item: MessageMenuItem): void {
    this.menuOpen.set(false);
    if (item.id === 'reply') {
      this.reply.emit();
    } else if (item.id === 'copy') {
      void this.copyText();
    } else if (item.id === 'report') {
      this.appeal.emit();
    }
  }

  private async copyText(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.message().text);
      this.toast.success(this.i18n.t('chat.channel.copied'));
    } catch {
      // No clipboard in an insecure context, or the browser refused it.
      this.toast.error(this.i18n.t('chat.channel.copyFailed'));
    }
  }

  readonly showInstitutional = computed(() => this.institutional() && this.isTeacher());

  readonly segments = computed(() =>
    mentionSegments(this.message().text, this.message().mentions ?? []),
  );

  /** Role announced to assistive tech. The visible heading stays the person's name. */
  readonly roleLabelKey = computed(() => chatRoleLabelKey(this.message().authorRole));

  readonly heading = computed(() => {
    const name = this.message().authorName?.trim();
    if (name && !isPlaceholderPersonName(name)) return name;
    if (this.message().from === 'me') return 'Vos';
    return '';
  });
}
