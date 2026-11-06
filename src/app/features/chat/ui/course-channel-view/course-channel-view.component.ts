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
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format/regional-format.service';
import { chatMessageDays, indexOfDayOnTop } from '../../data-access/chat-message-days.logic';
import { ChatDaySeparatorComponent } from '../chat-day-separator/chat-day-separator.component';
import { ChatTypingIndicatorComponent } from '../chat-typing-indicator/chat-typing-indicator.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { stripUnsupportedEmoji } from '../../data-access/chat-emoji.logic';
import {
  lastSeenOwnId,
  lastSeenOwnIdFromReads,
  noteRead,
  noteTyping,
  othersTyping,
} from '../../data-access/chat-receipt';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { agentReasonKey } from '../../../../shared/agent/agent.models';
import {
  AgentNotice,
  CHAT_MESSAGE_MAX_LENGTH,
  ChannelMessageKind,
  CourseChannelStatus,
  SeenReadState,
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
import {
  ChatAudioRecorderComponent,
  ChatRecordedAudio,
} from '../chat-audio-recorder/chat-audio-recorder.component';
import {
  ChatPollComposerComponent,
  ChatPollDraft,
} from '../chat-poll-composer/chat-poll-composer.component';
import { MentionSuggestionsComponent } from '../mention-suggestions/mention-suggestions.component';
import { PresenceOnlineCountComponent } from '../presence-online-count/presence-online-count.component';

/** One pinned message, as the "Anclados" list shows it. */
export interface ChannelPinnedView {
  readonly id: string;
  /** Name of the author; null when the roster does not know them. */
  readonly authorName: string | null;
  readonly text: string;
  /** What the pinned line holds: text, a poll or a voice note. */
  readonly kind: ChannelMessageKind;
}

/** A vote of the viewer in the poll of a line. */
export interface ChannelPollVote {
  readonly messageId: string;
  readonly pollId: string;
  readonly optionIds: readonly string[];
}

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
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    ChatEmojiComposerDirective,
    ChatEmojiPickerComponent,
    GenericSpinner,
    ChannelMessageItemComponent,
    ChatDaySeparatorComponent,
    ChatTypingIndicatorComponent,
    ChatReplyBarComponent,
    ChatMuteToggleComponent,
    ChatAudioRecorderComponent,
    ChatPollComposerComponent,
    MentionSuggestionsComponent,
    PresenceOnlineCountComponent,
    TPipe,
  ],
  template: `
    <section class="channel" [class.channel--polling]="tool() === 'poll'">
      <header class="channel__header">
        <div class="channel__heading">
          <h2 class="channel__title">{{ channelName() }}</h2>
          <app-chat-typing-indicator [active]="peerTyping()" />
          <app-presence-online-count [count]="onlineCount()" />
        </div>
        @if (status() !== 'ACTIVE') {
          <generic-badge [tone]="statusTone()" appearance="soft" size="sm">
            {{ statusKey() | t }}
          </generic-badge>
        }
        <div class="channel__controls">
          @if (dayOnTop(); as day) {
            <app-chat-day-separator
              class="channel__current-day"
              [label]="day.labelKey ? (day.labelKey | t) : day.date"
            />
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
        </div>
      </header>

      @if (pinned().length > 0) {
        <div
          class="channel__pins-accordion"
          [class.channel__pins-accordion--open]="!pinsCollapsed()"
        >
          <button
            genericButton
            variant="quiet"
            class="channel__pins-header"
            type="button"
            [attr.aria-expanded]="!pinsCollapsed()"
            [attr.aria-label]="'chat.pins.title' | t"
            (click)="pinsCollapsed.update(v => !v)"
          >
            <svg
              class="channel__pin-clip"
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              aria-hidden="true"
            >
              <path d="M16 6.5v8a4 4 0 0 1-8 0V7a2.5 2.5 0 0 1 5 0v7a1 1 0 0 1-2 0V8" />
            </svg>
            <span class="channel__pins-label">{{ 'chat.pins.title' | t }}</span>
            <span class="channel__pins-count">{{ pinned().length }}</span>
            <svg
              class="channel__pins-chevron"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          @if (!pinsCollapsed()) {
            <ul class="channel__pins" [attr.aria-label]="'chat.pins.title' | t">
              @for (pin of pinned(); track pin.id) {
                <li class="channel__pin">
                  <button
                    genericButton
                    variant="quiet"
                    type="button"
                    class="channel__pin-note"
                    [attr.title]="'chat.pins.goTo' | t"
                    (click)="goToPinned(pin.id)"
                  >
                    @if (pin.authorName) {
                      <span class="channel__pin-author">{{ pin.authorName }}</span>
                    }
                    <span class="channel__pin-text">{{ pin.text }}</span>
                  </button>
                  <svg
                    class="channel__pin-arrow"
                    viewBox="0 0 24 24"
                    width="12"
                    height="12"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14m-7-7 7 7-7 7" />
                  </svg>
                  <button
                    genericIconButton
                    type="button"
                    class="channel__pin-remove"
                    [disabled]="pinBusy()"
                    [attr.aria-label]="'chat.pins.unpin' | t"
                    [attr.title]="'chat.pins.unpin' | t"
                    (click)="pinToggle.emit({ messageId: pin.id, pin: false })"
                  >
                    <generic-icon name="close" [size]="12" />
                  </button>
                </li>
              }
            </ul>
          }
        </div>
      }
      @if (pinError(); as message) {
        <generic-callout tone="warning" [title]="'chat.pins.errorTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      }

      <!-- The spinner only stands in for an empty feed: a reload keeps the messages, busy. -->
      @if (isLoading() && messages().length === 0) {
        <generic-spinner size="sm" [label]="'chat.courseChannel.loading' | t" />
      } @else if (loadError(); as message) {
        <generic-callout tone="danger" [title]="'chat.courseChannel.errorTitle' | t">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="retry.emit()">
            {{ 'chat.courseChannel.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else {
        <div
          #feed
          class="channel__feed"
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          [attr.aria-busy]="isLoading()"
          (scroll)="syncDayOnTop()"
        >
          @if (messages().length === 0) {
            <generic-empty-state
              [title]="'chat.courseChannel.emptyTitle' | t"
              [description]="'chat.courseChannel.emptyDescription' | t"
            />
          } @else {
            @for (day of messageDays(); track day.key) {
              <div class="channel__day">
                @if (day.day) {
                  <app-chat-day-separator [label]="day.labelKey ? (day.labelKey | t) : day.date" />
                }
                @for (message of day.messages; track message.id) {
                  <app-channel-message-item
                    [attr.data-message-id]="message.id"
                    [message]="message"
                    [seen]="message.id === seenId()"
                    [pinnable]="!readOnly()"
                    (reply)="reply.emit(message)"
                    (report)="report.emit(message)"
                    (pinToggle)="pinToggle.emit({ messageId: message.id, pin: $event })"
                    (vote)="emitVote(message, $event)"
                    (closePoll)="emitClosePoll(message)"
                    (loadAudio)="emitLoadAudio(message)"
                  />
                }
              </div>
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

        @if (!readOnly()) {
          @switch (tool()) {
            @case ('poll') {
              <app-chat-poll-composer
                [busy]="pollBusy()"
                [error]="pollError()"
                (create)="createPoll.emit($event)"
                (cancelled)="closeTool()"
              />
            }
            @case ('audio') {
              <app-chat-audio-recorder
                [busy]="audioBusy()"
                [error]="audioError()"
                (recorded)="sendAudio.emit($event)"
                (closed)="closeTool()"
              />
            }
          }
        }

        <form
          #composer
          #emojiGuard="appChatEmojiComposer"
          appChatEmojiComposer
          class="channel__composer"
          (submit)="$event.preventDefault(); submit()"
          (focusout)="typingChange.emit(false)"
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
            (valueChange)="onDraftChange($event)"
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
            <button
              genericIconButton
              class="channel__control"
              type="button"
              [disabled]="readOnly()"
              [attr.aria-label]="'chat.poll.open' | t"
              [attr.title]="'chat.poll.tooltip' | t"
              [attr.aria-pressed]="tool() === 'poll'"
              (click)="toggleTool('poll')"
            >
              <generic-icon name="survey" [size]="18" />
            </button>
            <button
              genericIconButton
              class="channel__control"
              type="button"
              [disabled]="readOnly()"
              [attr.aria-label]="'chat.audio.open' | t"
              [attr.title]="'chat.audio.tooltip' | t"
              [attr.aria-pressed]="tool() === 'audio'"
              (click)="toggleTool('audio')"
            >
              <svg
                class="channel__mic"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                aria-hidden="true"
              >
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M6 11a6 6 0 0 0 12 0" />
                <path d="M12 17v3" />
                <path d="M8 21h8" />
              </svg>
            </button>
            <button
              genericButton
              iconOnly
              class="channel__control channel__send"
              type="submit"
              [disabled]="!canSend()"
              [attr.aria-label]="'chat.courseChannel.send' | t"
              [attr.title]="'chat.courseChannel.send' | t"
            >
              <generic-icon name="arrow-right" [size]="18" />
            </button>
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

    /* The clear and mute controls sit together at the end of the header, after the title and the
       state, whichever of them the room shows. The day takes the free space at the start. */
    .channel__controls {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .channel__current-day {
      margin-inline-end: auto;
    }

    /* In the dropdown the name is hidden: it may not keep a gap of the header, so the day starts at
       the edge of the feed. */
    :host-context(.panel-conversation) .channel__heading {
      display: contents;
    }

    :host-context(.panel-conversation) app-chat-typing-indicator {
      --chat-typing-closed-margin: -0.75rem;
    }

    .channel__title {
      margin: 0;
    }

    /* ── Accordion container ── */
    .channel__pins-accordion {
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control, 0.5rem);
      overflow: hidden;
    }

    /* ── Accordion header (always visible) ── */
    .channel__pins-header {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      width: 100%;
      padding: 0.4rem 0.625rem;
      border: 0;
      background: var(--bg-surface-alt, var(--tpi-surface));
      color: var(--tpi-warning);
      font: inherit;
      font-size: var(--fs-small);
      font-weight: 500;
      cursor: pointer;
      text-align: start;
    }

    .channel__pins-header:hover {
      background: color-mix(
        in srgb,
        var(--tpi-warning) 8%,
        var(--bg-surface-alt, var(--tpi-surface))
      );
    }

    .channel__pin-clip {
      flex: none;
      transform: rotate(-40deg);
    }

    .channel__pins-label {
      flex: 1 1 0;
      min-width: 0;
    }

    .channel__pins-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.125rem;
      height: 1.125rem;
      padding: 0 0.3rem;
      border-radius: 100px;
      background: color-mix(in srgb, var(--tpi-warning) 20%, transparent);
      font-size: var(--fs-micro);
      font-weight: 600;
      line-height: 1;
    }

    .channel__pins-chevron {
      flex: none;
      transition: transform 0.18s ease;
    }

    .channel__pins-accordion--open .channel__pins-chevron {
      transform: rotate(180deg);
    }

    /* ── Accordion body: the list of pins ── */
    .channel__pins {
      display: grid;
      margin: 0;
      padding: 0.25rem 0;
      list-style: none;
      border-top: 1px solid var(--tpi-border);
      background: var(--tpi-bg, #f9fafb);
    }

    .channel__pin {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      min-width: 0;
      padding-inline: 0.25rem 0.375rem;
      border-inline-start: 3px solid var(--tpi-warning);
      margin: 0.2rem 0.5rem;
      border-radius: 0 var(--radius-control, 0.375rem) var(--radius-control, 0.375rem) 0;
      background: var(--bg-surface-alt, var(--tpi-surface));
    }

    .channel__pin-note {
      display: flex;
      flex: 1 1 0;
      align-items: baseline;
      gap: 0.375rem;
      min-width: 0;
      padding: 0.35rem 0.375rem;
      border: 0;
      background: transparent;
      color: var(--text-primary, var(--tpi-text));
      font: inherit;
      font-size: var(--fs-small);
      line-height: 1.35;
      text-align: start;
      cursor: pointer;
    }

    .channel__pin-note:hover {
      background: color-mix(in srgb, var(--tpi-warning) 10%, transparent);
      border-radius: 0 var(--radius-control, 0.375rem) var(--radius-control, 0.375rem) 0;
    }

    .channel__pin-author {
      flex: none;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
      font-weight: 500;
      white-space: nowrap;
    }

    .channel__pin-author::after {
      content: ':';
    }

    .channel__pin-text {
      flex: 1 1 0;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .channel__pin-arrow {
      flex: none;
      color: var(--tpi-text-secondary);
      opacity: 0.5;
    }

    .channel__pin-remove {
      display: inline-grid;
      flex: none;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--tpi-text-secondary);
      cursor: pointer;
    }

    .channel__pin-remove:disabled {
      cursor: default;
      opacity: 0.5;
    }

    .channel__day {
      display: grid;
      gap: 0.75rem;
      min-width: 0;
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
      padding: 0.75rem;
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

    /* In the floating panel: poll composer takes the full height; feed and text input hide. */
    :host-context(.panel-conversation) .channel--polling .channel__feed,
    :host-context(.panel-conversation) .channel--polling .channel__agent-status,
    :host-context(.panel-conversation) .channel--polling .channel__composer {
      display: none;
    }

    :host-context(.panel-conversation) .channel--polling app-chat-poll-composer {
      flex: 1 1 auto;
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

    /* In the floating chat the text field takes the whole width and the buttons go below it. */
    :host-context(.panel-conversation) .channel__composer {
      grid-template-columns: minmax(0, 1fr);
    }

    :host-context(.panel-conversation) .channel__actions {
      grid-column: 1 / -1;
      justify-content: flex-end;
    }

    /* Every control is as tall as the text field (38px, the kit's default button), none is smaller. */
    .channel__actions button.channel__control {
      width: 2.375rem;
      height: 2.375rem;
      padding: 0;
      color: var(--tpi-text-secondary);
      transition:
        background-color 120ms ease,
        border-color 120ms ease,
        color 120ms ease,
        transform 120ms ease;
    }

    .channel__actions button.channel__control:not(.channel__send):hover:not(:disabled) {
      border-color: var(--tpi-text-secondary);
      background: var(--bg-surface-alt);
      color: var(--tpi-text);
    }

    .channel__actions button.channel__control:not(.channel__send):active:not(:disabled) {
      transform: scale(0.92);
    }

    @media (prefers-reduced-motion: reduce) {
      .channel__actions button.channel__control {
        transition: none;
      }

      .channel__actions button.channel__control:active:not(:disabled) {
        transform: none;
      }
    }

    /* Send: the platform's light blue, rounded like its neighbours, dimmed while there is nothing to send. */
    .channel__actions button.channel__send {
      border: var(--border-width, 1px) solid transparent;
      border-radius: var(--radius-control, 0.5rem);
      background: var(--accent-primary);
      color: var(--on-accent-primary, #03131f);
      transition:
        background-color 0.15s ease,
        box-shadow 0.15s ease,
        filter 0.15s ease,
        transform 0.15s ease;
    }

    .channel__actions button.channel__send:hover:not(:disabled) {
      box-shadow: 0 4px 12px color-mix(in srgb, var(--accent-primary) 45%, transparent);
      filter: brightness(1.12);
      transform: translateY(-1px);
    }

    .channel__actions button.channel__send:active:not(:disabled) {
      box-shadow: none;
      filter: brightness(0.94);
      transform: none;
    }

    .channel__actions button.channel__send:focus-visible {
      outline: 2px solid var(--accent-primary);
      outline-offset: 2px;
    }

    .channel__actions button.channel__send:disabled {
      border-color: var(--border-subtle);
      background: var(--bg-surface-alt, var(--tpi-surface));
      box-shadow: none;
      color: var(--text-muted);
      cursor: not-allowed;
      filter: none;
      opacity: 1;
    }

    @media (prefers-reduced-motion: reduce) {
      .channel__actions button.channel__send {
        transition: none;
      }

      .channel__actions button.channel__send:hover:not(:disabled) {
        transform: none;
      }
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
      font-size: var(--fs-body);
      line-height: 1.3;
    }

    /* The dropdown header already names the room, next to the close control. */
    :host-context(.panel-conversation) .channel__title {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    :host(.conversation-compact) .channel__feed {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      padding: var(--space-2);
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
  private readonly regional = inject(RegionalFormatService);
  /** The feed split by the day each message was sent. */
  protected readonly messageDays = computed(() => chatMessageDays(this.messages(), this.regional));

  private readonly dayOnTopIndex = signal(0);

  /** The day being read, named in the header; `null` when its messages carry no date. */
  protected readonly dayOnTop = computed(() => {
    const day = this.messageDays()[this.dayOnTopIndex()];
    return day?.day ? day : null;
  });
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

  /** Pinned messages of the channel, for the "Anclados" list. */
  readonly pinned = input<readonly ChannelPinnedView[]>([]);
  /** True while a pin change is in flight. */
  readonly pinBusy = input(false);
  /** Why the last pin change failed (the fourth pin, a message that is gone). */
  readonly pinError = input<string | null>(null);
  /** True while a poll is being created; the form closes once it ends without an error. */
  readonly pollBusy = input(false);
  readonly pollError = input<string | null>(null);
  /** True while a voice note is being sent; the recorder closes once it ends without an error. */
  readonly audioBusy = input(false);
  readonly audioError = input<string | null>(null);

  /** The person pinned or unpinned a message. */
  readonly pinToggle = output<{ readonly messageId: string; readonly pin: boolean }>();
  /** A pinned message that is not in the feed: the container loads the lines around it. */
  readonly openMessage = output<string>();
  readonly createPoll = output<ChatPollDraft>();
  readonly vote = output<ChannelPollVote>();
  readonly closePoll = output<string>();
  readonly sendAudio = output<ChatRecordedAudio>();
  /** The person wants to hear a voice note: the container downloads it by attachment id. */
  readonly loadAudio = output<string>();

  /** Tool open above the composer. */
  readonly tool = signal<'none' | 'poll' | 'audio'>('none');
  /** Whether the "Anclados" accordion is collapsed (starts closed by default). */
  readonly pinsCollapsed = signal(true);

  toggleTool(tool: 'poll' | 'audio'): void {
    this.tool.update(current => (current === tool ? 'none' : tool));
  }

  closeTool(): void {
    this.tool.set('none');
    this.focusComposer();
  }

  /** Brings a pinned message into view, or asks for the lines around it when it is not loaded. */
  goToPinned(messageId: string): void {
    const target = this.feed()?.nativeElement.querySelector<HTMLElement>(
      `[data-message-id="${CSS.escape(messageId)}"]`,
    );
    if (!target) {
      this.openMessage.emit(messageId);
      return;
    }
    target.scrollIntoView?.({ block: 'center' });
    target.querySelector<HTMLElement>('.message')?.focus({ preventScroll: true });
  }

  emitVote(message: CourseChannelMessage, optionIds: readonly string[]): void {
    if (message.poll)
      this.vote.emit({ messageId: message.id, pollId: message.poll.pollId, optionIds });
  }

  emitClosePoll(message: CourseChannelMessage): void {
    if (message.poll) this.closePoll.emit(message.poll.pollId);
  }

  emitLoadAudio(message: CourseChannelMessage): void {
    if (message.audio) this.loadAudio.emit(message.audio.attachmentId);
  }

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

  /**
   * When each member last read the channel, from the server. Null until it answers: the local notes decide "visto" meanwhile.
   */
  readonly readState = input<SeenReadState | null>(null);
  /** Other members writing right now, as the server announced them. */
  readonly typingUserIds = input<readonly string[]>([]);
  /** Whether the viewer is writing: true on each keystroke with text, false when it stops. */
  readonly typingChange = output<boolean>();

  readonly draft = signal('');
  private readonly receiptTick = signal(0);

  /** Keeps the draft and tells the others whether there is something being written. */
  onDraftChange(value: string): void {
    this.draft.set(value);
    this.typingChange.emit(value.trim().length > 0);
  }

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

  protected syncDayOnTop(): void {
    const feed = this.feed()?.nativeElement;
    if (feed === undefined) {
      return;
    }
    const tops = Array.from(
      feed.querySelectorAll('.channel__day'),
      day => day.getBoundingClientRect().top,
    );
    this.dayOnTopIndex.set(indexOfDayOnTop(tops, feed.getBoundingClientRect().top));
  }

  private readonly composer = viewChild<ElementRef<HTMLElement>>('composer');
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');
  private readonly injector = inject(Injector);
  private hasAutoFocused = false;

  readonly peerTyping = computed(() => {
    this.receiptTick();
    const channelId = this.channelId();
    if (this.typingUserIds().length > 0 || this.agentThinking()) return true;
    return channelId ? othersTyping(channelId, this.selfId()) : false;
  });

  /** Newest message of mine that everyone already saw. A later one stays unmarked. */
  readonly seenId = computed(() => {
    this.receiptTick();
    const channelId = this.channelId();
    if (!channelId) return null;
    const reads = this.readState();
    return reads
      ? lastSeenOwnIdFromReads(reads, this.selfId(), this.memberIds(), this.messages())
      : lastSeenOwnId(channelId, this.selfId(), this.memberIds(), this.messages());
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

    // New messages move the days without any scroll, so the header follows them too.
    effect(() => {
      this.messageDays();
      if (this.feed() !== undefined) {
        afterNextRender(() => this.syncDayOnTop(), { injector: this.injector });
      }
    });

    // A poll or a voice note that went out closes its tool; a failure keeps it open with the error.
    let pollWasBusy = false;
    effect(() => {
      const busy = this.pollBusy();
      const failed = this.pollError() !== null;
      if (pollWasBusy && !busy && !failed && untracked(this.tool) === 'poll') this.tool.set('none');
      pollWasBusy = busy;
    });
    let audioWasBusy = false;
    effect(() => {
      const busy = this.audioBusy();
      const failed = this.audioError() !== null;
      if (audioWasBusy && !busy && !failed && untracked(this.tool) === 'audio')
        this.tool.set('none');
      audioWasBusy = busy;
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
    this.typingChange.emit(false);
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
