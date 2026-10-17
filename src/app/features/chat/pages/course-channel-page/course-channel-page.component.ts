import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  viewChild,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { GenericEmptyState } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatChannelStateService } from '../../data-access/chat-channel-state.service';
import { ChatMuteService } from '../../data-access/chat-mute.service';
import { ChatService } from '../../data-access/chat.service';
import { ChatStompService } from '../../data-access/chat-stomp.service';
import { CourseChannelStatus } from '../../data-access/chat.models';
import { ChatPeopleDirectory, courseAccent } from '../../data-access/chat-people-directory';
import { PresenceService } from '../../data-access/presence.service';
import { CourseChannelMessage } from '../../ui/channel-message-item/channel-message-item.component';
import { ChatAppealDockComponent } from '../../ui/chat-appeal-dock/chat-appeal-dock.component';
import { CourseChannelViewComponent } from '../../ui/course-channel-view/course-channel-view.component';

/** Private broker queue where the backend reports send failures (`<status> <CODE>`). */
const CHANNEL_ERROR_DESTINATION = '/user/queue/errors';

/** Key this container registers its presence watch under. */
const PRESENCE_OWNER = 'course-channel';

/**
 * Container of a course group channel (HU3/1).
 *
 * Resolves the course channel, seeds the shared `ChatChannelStateService` with
 * the REST history and the live STOMP feed, and mirrors the channel state
 * (status, membership) down to the presentational view. Sending goes over STOMP,
 * the same path the channel page uses.
 *
 * A `422 ROOM_CLOSED` on `/user/queue/errors` flips the channel to read-only, so
 * an archived course blocks sending even without a reload. The author role of
 * each message is resolved from the channel membership; the live payload does
 * not carry it.
 */
@Component({
  selector: 'app-course-channel-page',
  standalone: true,
  imports: [GenericEmptyState, CourseChannelViewComponent, ChatAppealDockComponent, TPipe],
  template: `
    @if (isDraftForStudent()) {
      <generic-empty-state
        [title]="'chat.courseChannel.draftUnavailableTitle' | t"
        [description]="'chat.courseChannel.draftUnavailableDescription' | t"
      />
    } @else {
      <app-course-channel-view
        [channelName]="channelName()"
        [status]="status()"
        [onlineCount]="onlineCount()"
        [messages]="messages()"
        [readOnly]="readOnly()"
        [sending]="sending()"
        [isLoading]="isLoading()"
        [loadError]="loadError()"
        [sendError]="sendError()"
        [muted]="muted()"
        [muteBusy]="muteBusy()"
        (send)="send($event)"
        (retry)="reload()"
        (appeal)="appeals.open($event.id)"
        (mutedChange)="setMuted($event)"
      />
      <app-chat-appeal-dock #appeals />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseChannelPageComponent {
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);
  private readonly channelState = inject(ChatChannelStateService);
  private readonly stomp = inject(ChatStompService);
  private readonly i18n = inject(I18nPort);
  private readonly mute = inject(ChatMuteService);
  private readonly toast = inject(ToastService);
  private readonly people = inject(ChatPeopleDirectory);
  private readonly presence = inject(PresenceService);
  private readonly appealDock = viewChild(ChatAppealDockComponent);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input<string | undefined>(
    this.route?.snapshot.paramMap.get('courseId') ?? undefined,
  );

  readonly courseChannelResource = this.chat.courseChannel(() => this.courseId());
  readonly historyResource = this.chat.history(() => this.channelId());

  readonly channel = computed(() => this.courseChannelResource.value());
  readonly channelId = computed(() => this.channel()?.id);

  readonly authorId = computed<string | null>(() => this.auth.currentUser()?.id ?? null);
  readonly isStudent = computed(() => this.auth.currentUser()?.role === 'STUDENT');

  /** Set when the broker rejects a send because the course is archived. */
  readonly forcedReadOnly = signal(false);
  readonly sendError = signal<string | null>(null);

  readonly status = computed<CourseChannelStatus>(() => this.channel()?.status ?? 'ACTIVE');
  readonly readOnly = computed(
    () => this.channel()?.status === 'READ_ONLY' || this.forcedReadOnly(),
  );
  readonly isDraftForStudent = computed(
    () => this.isStudent() && this.channel()?.status === 'DRAFT',
  );

  /** Whether the person silenced this group channel (HU3/17). */
  readonly muted = computed(() => this.mute.isMuted(this.channelId()));
  /** True while a mute change of this channel is in flight. */
  readonly muteBusy = computed(() => this.mute.isPending(this.channelId()));

  readonly isLoading = computed(
    () => this.courseChannelResource.isLoading() || this.historyResource.isLoading(),
  );

  readonly loadError = computed<string | null>(() =>
    this.courseChannelResource.error() || this.historyResource.error()
      ? this.i18n.t('chat.courseChannel.loadError')
      : null,
  );

  /** The course name is not part of the channel contract yet, so it stays generic. */
  readonly channelName = computed(() => this.i18n.t('chat.courseChannel.title'));

  /**
   * Channel whose online count is read. Null while the channel resource is in
   * an error state, where reading its value would throw.
   */
  readonly presenceChannelId = computed<string | null>(() =>
    this.courseChannelResource.error() ? null : (this.channelId() ?? null),
  );

  /** People online in this channel; unavailable renders no line (HU3/18 T07). */
  readonly onlineCount = computed(() => this.presence.countOf(this.presenceChannelId()));

  readonly sending = computed(() => this.channelState.pendingCount() > 0);

  readonly messages = computed<CourseChannelMessage[]>(() =>
    this.channelState.messages().map(message => ({
      id: message.id || message.clientMessageId,
      text: message.text,
      from: message.from,
      authorRole: this.roleFor(message.authorId),
      authorName: this.people.nameOf(message.authorId),
      courseAccent:
        this.roleFor(message.authorId) === 'PROFESSOR' ? courseAccent(this.courseId() ?? '') : null,
      status: message.status,
      displayMessage: message.displayMessage,
      appealPending: this.appealDock()?.isPending(message.id || message.clientMessageId) ?? false,
    })),
  );

  constructor() {
    effect(() => {
      const id = this.channelId();
      if (id) {
        this.channelState.initializeChannel(id);
      }
    });

    effect(() => {
      const id = this.channelId();
      const viewerId = this.authorId();
      const page = this.historyResource.value();
      if (id && viewerId && page) {
        this.channelState.seedDelivered(page.messages, viewerId);
      }
    });

    effect(() => {
      const channelId = this.presenceChannelId();
      untracked(() => this.presence.watchChannel(PRESENCE_OWNER, channelId));
    });

    this.stomp
      .subscribe<string>(CHANNEL_ERROR_DESTINATION)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(raw => this.handleRealtimeError(raw));
  }

  send(text: string): void {
    const authorId = this.authorId();
    if (!authorId || !this.channelId()) {
      return;
    }
    this.sendError.set(null);
    this.channelState.sendMessage(authorId, text);
  }

  /**
   * Silences or unsilences the group channel. The control already shows the new state,
   * so a failure only has to report itself: the service puts the previous state back.
   */
  setMuted(muted: boolean): void {
    const channelId = this.channelId();
    if (!channelId) {
      return;
    }
    this.mute
      .setMuted(channelId, muted)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => this.toast.error(this.i18n.t('chat.mute.error')) });
  }

  reload(): void {
    this.courseChannelResource.reload();
    this.historyResource.reload();
  }

  private handleRealtimeError(raw: string): void {
    if (this.errorCode(raw) === 'ROOM_CLOSED') {
      this.forcedReadOnly.set(true);
      return;
    }
    this.sendError.set(this.i18n.t('chat.courseChannel.sendError'));
  }

  private errorCode(raw: string): string {
    return /([A-Z][A-Z_]+)\s*$/.exec(raw.trim())?.[1] ?? '';
  }

  private roleFor(authorId: string): string | null {
    return this.channel()?.members.find(member => member.userId === authorId)?.role ?? null;
  }
}
