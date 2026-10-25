import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { stripUnsupportedEmoji } from '../../data-access/chat-emoji.logic';
import { noteRead, noteTyping, othersTyping, seenByEveryone } from '../../data-access/chat-receipt';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { agentReasonKey } from '../../../../shared/agent/agent.models';
import {
  AgentNotice,
  CHAT_MESSAGE_MAX_LENGTH,
  CourseChannelStatus,
} from '../../data-access/chat.models';
import type { ChannelPresenceCount } from '../../data-access/presence.models';
import { PRESENCE_COUNT_UNAVAILABLE } from '../../data-access/presence.models';
import {
  MAX_MENTIONS,
  MentionCandidate,
  activeMentionQuery,
  MAX_MENTION_SUGGESTIONS,
  filterMentionCandidates,
  insertMention,
  mentionedUserIds,
} from '../../data-access/chat-mentions.logic';
import {
  ChannelMessageItemComponent,
  CourseChannelMessage,
} from '../channel-message-item/channel-message-item.component';
import {
  ChatReplyBarComponent,
  ChatReplyBarTarget,
} from '../chat-reply-bar/chat-reply-bar.component';
import { ChatEmojiComposerDirective } from '../chat-emoji-picker/chat-emoji-composer.directive';
import { ChatEmojiPickerComponent } from '../chat-emoji-picker/chat-emoji-picker.component';
import { ChatMuteToggleComponent } from '../chat-mute-toggle/chat-mute-toggle.component';
import { MentionSuggestionsComponent } from '../mention-suggestions/mention-suggestions.component';
import { PresenceOnlineCountComponent } from '../presence-online-count/presence-online-count.component';

/** What the composer hands up on submit: the text and the people it mentions (HU3/16). */
export interface CourseChannelDraft {
  readonly text: string;
  readonly mentions: readonly string[];
}

let nextMentionListId = 0;

/**
 * Presentational view of a course group channel: header with the channel state,
 * the live feed and the composer. It owns no domain logic; the page feeds it and
 * listens to `send` / `retry`.
 *
 * Accessibility (HU3/1 T08):
 *  - The feed is a live region (`role="log"`, `aria-live="polite"`), so incoming
 *    messages are announced without stealing focus.
 *  - Focus lands on the composer once the channel is ready, so a keyboard user
 *    can type immediately.
 *  - Typing `@` turns the text field into an APG combobox listing the members that can
 *    be mentioned (HU3/16): arrows move, Enter or Tab picks, Escape closes, and a status
 *    region announces how many people are listed.
 */
@Component({
  selector: 'app-course-channel-view',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    ChatEmojiComposerDirective,
    ChatEmojiPickerComponent,
    GenericSpinner,
    ChannelMessageItemComponent,
    ChatReplyBarComponent,
    ChatMuteToggleComponent,
    MentionSuggestionsComponent,
    PresenceOnlineCountComponent,
    TPipe,
  ],
  template: `
    <section class="channel">
      <header class="channel__header">
        <div class="channel__heading">
          <h2 class="channel__title" [class.tpi-sr-only]="compact">{{ channelName() }}</h2>
          @if (peerTyping()) {
            <span class="channel__typing" role="status">{{ 'chat.receipt.typing' | t }}</span>
          }
          <app-presence-online-count [count]="onlineCount()" />
        </div>
        @if (status() !== 'ACTIVE') {
          <generic-badge [tone]="statusTone()" appearance="soft" size="sm">
            {{ statusKey() | t }}
          </generic-badge>
        }
        @if (!readOnly()) {
          <button
            genericIconButton
            size="sm"
            type="button"
            class="channel__clear"
            [attr.aria-label]="'chat.clear.action' | t"
            [attr.title]="'chat.clear.action' | t"
            [disabled]="clearBusy()"
            (click)="clearRequested.emit()"
          >
            <generic-icon name="trash" [size]="18" />
          </button>
        }
        <app-chat-mute-toggle
          class="channel__mute"
          [muted]="muted()"
          [busy]="muteBusy()"
          (mutedChange)="mutedChange.emit($event)"
        />
      </header>

      @if (isLoading()) {
        <generic-spinner [label]="'chat.courseChannel.loading' | t" />
      } @else if (loadError(); as message) {
        <generic-callout tone="danger" [title]="'chat.courseChannel.errorTitle' | t">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="retry.emit()">
            {{ 'chat.courseChannel.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else {
        <div #feed class="channel__feed" role="log" aria-live="polite" aria-relevant="additions">
          @if (messages().length === 0) {
            <generic-empty-state
              [title]="'chat.courseChannel.emptyTitle' | t"
              [description]="'chat.courseChannel.emptyDescription' | t"
            />
          } @else {
            @for (message of messages(); track message.id) {
              <app-channel-message-item
                [attr.data-message-id]="message.id"
                [message]="message"
                [seen]="message.id === seenId()"
                (reply)="reply.emit(message)"
                (report)="report.emit(message)"
              />
            }
          }
        </div>

        @if (showingOlder()) {
          <generic-button variant="secondary" size="sm" type="button" (click)="jumpToLatest.emit()">
            {{ 'chat.mentions.backToLatest' | t }}
          </generic-button>
        }

        @if (readOnly()) {
          <generic-callout tone="warning" [title]="'chat.courseChannel.readOnlyTitle' | t">
            <p>{{ 'chat.courseChannel.readOnlyNotice' | t }}</p>
          </generic-callout>
        }

        @if (sendError(); as message) {
          <generic-callout tone="danger" [title]="'chat.courseChannel.errorTitle' | t">
            <p>{{ message }}</p>
          </generic-callout>
        }

        <!-- Always mounted, so screen readers announce every change of the agent. -->
        <p class="channel__agent-status" role="status">
          <span [class.channel__sr-only]="!agentThinking()">{{ agentStatus() }}</span>
        </p>
        @if (agentNotice(); as notice) {
          <generic-callout tone="info" [live]="false" [title]="'agent.chat.noticeTitle' | t">
            <p>{{ noticeText(notice) }}</p>
            <generic-button action variant="ghost" size="sm" (click)="agentNoticeDismiss.emit()">
              {{ 'agent.chat.dismiss' | t }}
            </generic-button>
          </generic-callout>
        }

        @if (replyingTo(); as target) {
          <app-chat-reply-bar
            [authorName]="target.authorName"
            [text]="target.text"
            (dismiss)="replyCancel.emit()"
          />
        }

        <!-- Panels the page places above the composer, such as the report form. -->
        <ng-content select="[chatComposerTop]" />

        <form
          #composer
          #emojiGuard="appChatEmojiComposer"
          appChatEmojiComposer
          class="channel__composer"
          (submit)="$event.preventDefault(); submit()"
          (keydown)="onComposerKeydown($event)"
          (keyup)="trackCaret($event)"
          (mouseup)="trackCaret($event)"
          (input)="trackCaret($event)"
        >
          @if (suggestions().length > 0) {
            <app-mention-suggestions
              class="channel__mentions"
              [listId]="mentionListId"
              [suggestions]="suggestions()"
              [activeIndex]="activeSuggestion()"
              (picked)="pickMention($event)"
            />
          }
          <p class="channel__sr-only" role="status">
            @if (suggestions().length > 0) {
              {{ 'chat.mentions.count' | t: { count: suggestions().length } }}
            }
          </p>
          <generic-input
            [label]="'chat.courseChannel.inputLabel' | t"
            [labelHidden]="true"
            [ariaLabel]="'chat.courseChannel.inputLabel' | t"
            [placeholder]="'chat.courseChannel.placeholder' | t"
            [disabled]="readOnly() || sending()"
            [maxlength]="messageMaxLength"
            [value]="draft()"
            (valueChange)="draft.set($event)"
          />
          <p class="channel__sr-only" role="status">
            @if (emojiGuard.removed()) {
              {{ 'chat.emoji.removed' | t }}
            }
          </p>
          <div class="channel__actions">
            <app-chat-emoji-picker
              [disabled]="readOnly() || sending()"
              (emojiSelected)="emojiGuard.insert($event)"
            />
            <generic-button type="submit" [disabled]="!canSend()">
              {{ 'chat.courseChannel.send' | t }}
            </generic-button>
          </div>
          @if (emojiGuard.removed()) {
            <p class="channel__notice" aria-hidden="true">{{ 'chat.emoji.removed' | t }}</p>
          }
        </form>
      }
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      width: 100%;
      min-width: 0;
      min-height: 100%;
      padding: 0.75rem 1rem 1rem;
      font-family: var(--font-ui);
    }

    .channel {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 0.75rem;
      width: 100%;
      min-height: calc(100vh - 8rem);
    }

    .channel__header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }

    /* The title and the online count stack, so the count reads under the name. */
    .channel__heading {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }

    /* The clear and mute controls sit at the end of the header, after the title and the state. The
       clear control is hidden in a read-only room, so the mute control keeps the push on its own. */
    .channel__clear,
    .channel__mute {
      margin-inline-start: auto;
    }

    .channel__clear + .channel__mute {
      margin-inline-start: 0;
    }

    .channel__typing {
      color: var(--tpi-success);
      font-size: var(--fs-small);
      font-style: italic;
    }

    .channel__title {
      margin: 0;
    }

    .channel__feed {
      display: grid;
      flex: 1 1 auto;
      align-content: start;
      gap: 0.75rem;
      min-width: 0;
      min-height: 16rem;
      overflow-x: hidden;
      overflow-y: auto;
      padding: 0.5rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-bg, #f9fafb);
    }

    .channel__agent-status {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .channel__composer {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
    }

    /* The suggestions open above the field, the side with room at the foot of the chat. */
    .channel__mentions {
      grid-column: 1 / -1;
    }

    .channel__actions {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    /* The sentence is also read through the live region, so the visible copy stays silent. */
    .channel__notice {
      grid-column: 1 / -1;
      margin: 0;
      color: var(--text-muted);
      font-size: var(--fs-small);
    }

    .channel__sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    /* Inside the chat panel: fill the panel instead of asking for the viewport height. */
    :host(.conversation-compact) {
      flex: 1 1 0;
      min-height: 0;
      padding: var(--space-2) var(--space-3) var(--space-3);
    }

    :host(.conversation-compact) .channel {
      flex: 1 1 0;
      min-height: 0;
      gap: var(--space-2);
    }

    :host(.conversation-compact) .channel__title {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
      border: 0;
    }

    :host(.conversation-compact) .channel__feed {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      padding: var(--space-1);
      border: 0;
      border-radius: 0;
      background: transparent;
    }
  `,
  host: { '[class.conversation-compact]': 'compact' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseChannelViewComponent {
  /** True when the full-page views are hosted in the chat panel (see `CHAT_COMPACT_LAYOUT`). */
  protected readonly compact = inject(CHAT_COMPACT_LAYOUT);
  readonly channelName = input.required<string>();
  readonly channelId = input<string | null>(null);
  readonly selfId = input<string | null>(null);
  readonly memberIds = input<readonly string[]>([]);
  readonly status = input.required<CourseChannelStatus>();
  /**
   * How many people are online in the channel (HU3/18 T07). Unavailable by
   * default, which renders no line: an unavailable count means the backend
   * could not determine it, not that nobody is there.
   */
  readonly onlineCount = input<ChannelPresenceCount>(PRESENCE_COUNT_UNAVAILABLE);
  readonly messages = input.required<readonly CourseChannelMessage[]>();
  readonly readOnly = input(false);
  readonly sending = input(false);
  readonly isLoading = input(false);
  readonly loadError = input<string | null>(null);
  readonly sendError = input<string | null>(null);
  /** Whether the person silenced this room (HU3/17). */
  readonly muted = input(false);
  /** True while a mute change is in flight. */
  readonly muteBusy = input(false);
  /** True while clearing the channel. */
  readonly clearBusy = input(false);
  /** Members the composer may mention; empty where mentions do not apply (HU3/16). */
  readonly mentionCandidates = input<readonly MentionCandidate[]>([]);
  /** Who the next message answers (HU3/22); null when it answers nothing. */
  readonly replyingTo = input<ChatReplyBarTarget | null>(null);
  /** True while the feed shows the lines around an older message instead of the newest ones. */
  readonly showingOlder = input(false);
  /** True while the course @agente prepares an answer to a mention of the viewer. */
  readonly agentThinking = input(false);
  /** Why the agent did not answer the last mention of the viewer. */
  readonly agentNotice = input<AgentNotice | null>(null);
  /** The viewer closed the notice about the agent. */
  readonly agentNoticeDismiss = output<void>();

  private readonly i18n = inject(I18nPort);

  /**
   * What the live region says: that the agent is writing, or why it did not answer. The notice
   * itself is not live, so the dismiss button is never read as part of the message.
   */
  protected readonly agentStatus = computed(() => {
    this.i18n.lang();
    if (this.agentThinking()) {
      return this.i18n.t('agent.chat.thinking');
    }
    const notice = this.agentNotice();
    return notice ? this.noticeText(notice) : '';
  });

  /** The reason the agent did not answer, with the wait when the service gave one. */
  protected noticeText(notice: AgentNotice): string {
    const reason = this.i18n.t(agentReasonKey(notice.reason));
    if (!notice.retryAfterSeconds) {
      return reason;
    }
    const minutes = Math.max(1, Math.ceil(notice.retryAfterSeconds / 60));
    return `${reason} ${this.i18n.t('agent.unavailable.retryAfter', { minutes })}`;
  }

  readonly send = output<CourseChannelDraft>();
  readonly retry = output<void>();
  /** The person picked "Responder" in this message. */
  readonly reply = output<CourseChannelMessage>();
  /** The person gave the reply up. */
  readonly replyCancel = output<void>();
  readonly report = output<CourseChannelMessage>();
  /** Mute state the person asked for. */
  readonly mutedChange = output<boolean>();
  /** The person asked to clear the channel. */
  readonly clearRequested = output<void>();
  /** Asks the container for the newest messages again, leaving the older window. */
  readonly jumpToLatest = output<void>();

  /** The message a notification opened the room on, once it is in the feed. */
  private readonly highlightedId = computed(
    () => this.messages().find(message => message.highlighted)?.id ?? null,
  );
  /** Last highlighted message brought into view, so it is not scrolled to again. */
  private revealedId: string | null = null;

  readonly draft = signal('');
  private readonly receiptTick = signal(0);

  /** `id` of the suggestion list, unique per view. */
  readonly mentionListId = `channel-mentions-${nextMentionListId++}`;

  /** Caret position in the text field, read after each key, click and edit. */
  private readonly caret = signal<number | null>(null);
  /** People picked from the suggestions, by id, with the name inserted for them. */
  private readonly picked = signal<ReadonlyMap<string, string>>(new Map());
  /** Start of the `@` whose suggestions were closed with Escape. */
  private readonly dismissedAt = signal<number | null>(null);

  /** The `@word` being typed, while there is someone to mention. */
  private readonly mention = computed(() =>
    this.mentionCandidates().length > 0 ? activeMentionQuery(this.draft(), this.caret()) : null,
  );

  /** People still mentioned by the text, which is what gets sent. */
  private readonly mentioned = computed(() => mentionedUserIds(this.draft(), this.picked()));

  readonly suggestions = computed<MentionCandidate[]>(() => {
    const mention = this.mention();
    const mentioned = this.mentioned();
    if (!mention || mention.start === this.dismissedAt() || mentioned.length >= MAX_MENTIONS) {
      return [];
    }
    return filterMentionCandidates(
      this.mentionCandidates(),
      mention.query,
      new Set(mentioned),
      MAX_MENTION_SUGGESTIONS,
      this.i18n.locale(),
    );
  });

  /** Highlighted suggestion; back to the first one whenever the list changes. */
  readonly activeSuggestion = linkedSignal({
    source: this.suggestions,
    computation: () => 0,
  });

  private readonly composer = viewChild<ElementRef<HTMLElement>>('composer');
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');
  private readonly injector = inject(Injector);
  private hasAutoFocused = false;

  readonly peerTyping = computed(() => {
    this.receiptTick();
    const channelId = this.channelId();
    return channelId
      ? othersTyping(channelId, this.selfId()) || this.agentThinking()
      : this.agentThinking();
  });

  readonly seenId = computed(() => {
    this.receiptTick();
    const channelId = this.channelId();
    if (!channelId) return null;
    const lastOwn = [...this.messages()]
      .reverse()
      .find(
        message => message.from === 'me' && message.status === 'DELIVERED' && message.createdAt,
      );
    if (!lastOwn?.createdAt) return null;
    return seenByEveryone(channelId, this.selfId(), this.memberIds(), Date.parse(lastOwn.createdAt))
      ? lastOwn.id
      : null;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    const onStorage = (): void => this.receiptTick.update(tick => tick + 1);
    window.addEventListener('storage', onStorage);
    const timer = window.setInterval(onStorage, 1000);
    destroyRef.onDestroy(() => {
      window.removeEventListener('storage', onStorage);
      window.clearInterval(timer);
    });
    effect(() => {
      this.receiptTick();
      const channelId = this.channelId();
      const selfId = this.selfId();
      if (channelId && selfId) noteRead(channelId, selfId);
    });
    effect(() => {
      const channelId = this.channelId();
      const selfId = this.selfId();
      if (channelId && selfId && this.draft().trim()) noteTyping(channelId, selfId);
    });
    // A reply starts from the menu of a message: the text field takes the focus, so it can be written.
    effect(() => {
      if (this.replyingTo() !== null) {
        afterNextRender(
          () =>
            this.composer()?.nativeElement.querySelector<HTMLElement>('input, textarea')?.focus(),
          { injector: this.injector },
        );
      }
    });

    // The kit's field does not take combobox attributes, so they are set on its native control.
    // TODO(ui-kit#145): pass them through the kit's mention/autocomplete component instead.
    effect(() => {
      const field = this.composer()?.nativeElement.querySelector('input');
      if (!field) {
        return;
      }
      const enabled = this.mentionCandidates().length > 0;
      const open = this.suggestions().length > 0;
      setAttribute(field, 'role', enabled ? 'combobox' : null);
      setAttribute(field, 'aria-autocomplete', enabled ? 'list' : null);
      setAttribute(field, 'aria-expanded', enabled ? String(open) : null);
      setAttribute(field, 'aria-controls', open ? this.mentionListId : null);
      setAttribute(
        field,
        'aria-activedescendant',
        open ? `${this.mentionListId}-option-${this.activeSuggestion()}` : null,
      );
    });

    // A chat opens on its newest message and follows new ones: the feed scrolls on its own
    // inside the panel, so after every change of the messages it is moved to its end.
    // Opened on a mentioned message instead, it centres that message once and moves the focus
    // there, so a screen reader reads it; the older window does not jump to the end afterwards.
    effect(() => {
      this.messages();
      const feed = this.feed();
      const highlighted = this.highlightedId();
      const older = this.showingOlder();
      if (feed === undefined) {
        return;
      }
      const reveal = highlighted !== null && highlighted !== this.revealedId;
      if (!reveal && older) {
        return;
      }
      afterNextRender(
        () => {
          if (!reveal) {
            feed.nativeElement.scrollTop = feed.nativeElement.scrollHeight;
            return;
          }
          this.revealedId = highlighted;
          const target = feed.nativeElement.querySelector<HTMLElement>(
            `[data-message-id="${CSS.escape(highlighted)}"]`,
          );
          target?.scrollIntoView?.({ block: 'center' });
          target?.querySelector<HTMLElement>('.message')?.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
    });

    // Move focus to the composer once, when the channel is ready to be written to.
    effect(() => {
      const host = this.composer();
      const ready = host !== undefined && !this.readOnly();
      if (ready && !this.hasAutoFocused) {
        this.hasAutoFocused = true;
        // A room opened on a mentioned message gives the focus to that message instead.
        if (this.highlightedId() === null) {
          this.focusComposer();
        }
      }
    });
  }

  readonly statusKey = computed(() => {
    switch (this.status()) {
      case 'DRAFT':
        return 'chat.courseChannel.statusDraft';
      case 'READ_ONLY':
        return 'chat.courseChannel.statusReadOnly';
      default:
        return 'chat.courseChannel.statusActive';
    }
  });

  readonly statusTone = computed<'primary' | 'gold' | 'neutral'>(() => {
    switch (this.status()) {
      case 'READ_ONLY':
        return 'gold';
      case 'DRAFT':
        return 'neutral';
      default:
        return 'primary';
    }
  });

  readonly messageMaxLength = CHAT_MESSAGE_MAX_LENGTH;

  readonly canSend = computed(() => {
    const trimmed = this.draft().trim();
    return (
      Boolean(trimmed) &&
      trimmed.length <= CHAT_MESSAGE_MAX_LENGTH &&
      !this.readOnly() &&
      !this.sending()
    );
  });

  /** Moves focus into the text field; used on load and by the accessible shortcut. */
  focusComposer(): void {
    this.composer()?.nativeElement.querySelector<HTMLElement>('input, textarea')?.focus();
  }

  submit(): void {
    const text = stripUnsupportedEmoji(this.draft()).text.trim();
    if (!text || text.length > CHAT_MESSAGE_MAX_LENGTH || this.readOnly() || this.sending()) {
      return;
    }
    this.send.emit({ text, mentions: mentionedUserIds(text, this.picked()) });
    this.draft.set('');
    this.picked.set(new Map());
    this.caret.set(null);
  }

  /** Reads where the caret is, so the `@word` before it can be suggested. */
  trackCaret(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    this.caret.set(target.selectionStart);
    if (this.mention() === null) {
      this.dismissedAt.set(null);
    }
  }

  /** Keyboard of the open suggestion list; any other key reaches the field untouched. */
  onComposerKeydown(event: KeyboardEvent): void {
    const options = this.suggestions();
    if (options.length === 0) {
      this.cancelReplyOnEscape(event);
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        this.activeSuggestion.update(index => (index + 1) % options.length);
        break;
      case 'ArrowUp':
        this.activeSuggestion.update(index => (index - 1 + options.length) % options.length);
        break;
      case 'Enter':
      case 'Tab':
        this.pickMention(options[this.activeSuggestion()]);
        break;
      case 'Escape':
        // Only the list closes: the panel hosting the chat must not take the key too.
        event.stopPropagation();
        this.dismissedAt.set(this.mention()?.start ?? null);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /** Escape in the text field gives the reply up, without closing what hosts the chat. */
  private cancelReplyOnEscape(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.replyingTo() !== null) {
      event.stopPropagation();
      event.preventDefault();
      this.replyCancel.emit();
    }
  }

  /** Writes `@Name ` over the typed query and remembers who it names. */
  pickMention(candidate: MentionCandidate): void {
    const mention = this.mention();
    const caret = this.caret();
    if (!mention || caret === null) {
      return;
    }
    const result = insertMention(this.draft(), caret, mention, candidate.name);
    this.picked.update(current => new Map(current).set(candidate.userId, candidate.name));
    this.draft.set(result.text);
    this.caret.set(result.caret);
    afterNextRender(
      () => {
        const field = this.composer()?.nativeElement.querySelector('input');
        field?.focus();
        field?.setSelectionRange(result.caret, result.caret);
      },
      { injector: this.injector },
    );
  }
}

function setAttribute(element: HTMLElement, name: string, value: string | null): void {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}
