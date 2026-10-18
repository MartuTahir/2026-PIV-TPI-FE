import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { CHAT_MESSAGE_MAX_LENGTH, CourseChannelStatus } from '../../data-access/chat.models';
import type { ChannelPresenceCount } from '../../data-access/presence.models';
import { PRESENCE_COUNT_UNAVAILABLE } from '../../data-access/presence.models';
import {
  ChannelMessageItemComponent,
  CourseChannelMessage,
} from '../channel-message-item/channel-message-item.component';
import { ChatMuteToggleComponent } from '../chat-mute-toggle/chat-mute-toggle.component';
import { PresenceOnlineCountComponent } from '../presence-online-count/presence-online-count.component';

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
 */
@Component({
  selector: 'app-course-channel-view',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    ChannelMessageItemComponent,
    ChatMuteToggleComponent,
    PresenceOnlineCountComponent,
    TPipe,
  ],
  template: `
    <section class="channel">
      <header class="channel__header">
        <div class="channel__heading">
          <h2 class="channel__title">{{ channelName() }}</h2>
          <app-presence-online-count [count]="onlineCount()" />
        </div>
        <generic-badge [tone]="statusTone()" appearance="soft" size="sm">
          {{ statusKey() | t }}
        </generic-badge>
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
        <generic-callout tone="red" [title]="'chat.courseChannel.errorTitle' | t">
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
              <app-channel-message-item [message]="message" (appeal)="appeal.emit(message)" />
            }
          }
        </div>

        @if (readOnly()) {
          <generic-callout tone="gold" [title]="'chat.courseChannel.readOnlyTitle' | t">
            <p>{{ 'chat.courseChannel.readOnlyNotice' | t }}</p>
          </generic-callout>
        }

        @if (sendError(); as message) {
          <generic-callout tone="red" [title]="'chat.courseChannel.errorTitle' | t">
            <p>{{ message }}</p>
          </generic-callout>
        }

        <form #composer class="channel__composer" (submit)="$event.preventDefault(); submit()">
          <generic-input
            [label]="'chat.courseChannel.inputLabel' | t"
            [placeholder]="'chat.courseChannel.placeholder' | t"
            [disabled]="readOnly() || sending()"
            [maxlength]="messageMaxLength"
            [value]="draft()"
            (valueChange)="draft.set($event)"
          />
          <generic-button type="submit" [disabled]="!canSend()">
            {{ 'chat.courseChannel.send' | t }}
          </generic-button>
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
      min-height: 100%;
      padding: 0.75rem 1rem 1rem;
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

    /* The mute control sits at the end of the header, after the title and the state. */
    .channel__mute {
      margin-inline-start: auto;
    }

    .channel__title {
      margin: 0;
    }

    .channel__feed {
      display: grid;
      flex: 1 1 auto;
      align-content: start;
      gap: 0.75rem;
      min-height: 16rem;
      overflow-y: auto;
      padding: 0.5rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-bg, #f9fafb);
    }

    .channel__composer {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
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
      font-family: var(--font-ui);
      font-size: var(--fs-title-3);
    }

    :host(.conversation-compact) .channel__feed {
      flex: 1 1 0;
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

  readonly send = output<string>();
  readonly retry = output<void>();
  readonly appeal = output<CourseChannelMessage>();
  /** Mute state the person asked for. */
  readonly mutedChange = output<boolean>();

  readonly draft = signal('');

  private readonly composer = viewChild<ElementRef<HTMLElement>>('composer');
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');
  private readonly injector = inject(Injector);
  private hasAutoFocused = false;

  constructor() {
    // A chat opens on its newest message and follows new ones: the feed scrolls on its own
    // inside the panel, so after every change of the messages it is moved to its end.
    effect(() => {
      this.messages();
      const feed = this.feed();
      if (feed === undefined) {
        return;
      }
      afterNextRender(
        () => {
          feed.nativeElement.scrollTop = feed.nativeElement.scrollHeight;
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
        this.focusComposer();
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
    const text = this.draft().trim();
    if (!text || text.length > CHAT_MESSAGE_MAX_LENGTH || this.readOnly() || this.sending()) {
      return;
    }
    this.send.emit(text);
    this.draft.set('');
  }
}
