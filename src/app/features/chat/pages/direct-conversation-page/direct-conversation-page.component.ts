import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatChannelStateService } from '../../data-access/chat-channel-state.service';
import { ReplyQuoteContext, quoteOf, referenceTo } from '../../data-access/chat-reply.logic';
import { ChatReplyBarTarget } from '../../ui/chat-reply-bar/chat-reply-bar.component';
import { ChatMuteService } from '../../data-access/chat-mute.service';
import { ChatStompService } from '../../data-access/chat-stomp.service';
import { ChatService } from '../../data-access/chat.service';
import { ChatPanelDataService } from '../../data-access/chat-panel-data.service';
import { ChatPeopleDirectory, courseAccent } from '../../data-access/chat-people-directory';
import { PresenceService } from '../../data-access/presence.service';
import { CourseChannelMessage } from '../../ui/channel-message-item/channel-message-item.component';
import { ChatReportDockComponent } from '../../ui/chat-report-dock/chat-report-dock.component';
import { DirectConversationViewComponent } from '../../ui/direct-conversation-view/direct-conversation-view.component';
import { ChatClearConfirmComponent } from '../../ui/chat-clear-confirm/chat-clear-confirm.component';
import { ChatBlockConfirmComponent } from '../../ui/chat-block-confirm/chat-block-confirm.component';
import { ChatBlockService } from '../../data-access/chat-block.service';
import { BLOCKABLE_KINDS, ChatBlockState } from '../../data-access/chat.models';

/** Private broker queue where the backend reports send failures (`<status> <CODE>`). */
const CHANNEL_ERROR_DESTINATION = '/user/queue/errors';

/** Key this container registers its presence watch under. */
const PRESENCE_OWNER = 'direct-conversation';

/**
 * Direct student-teacher conversation (HU3/4 T07/T08).
 *
 * Reuses the shared chat transport and state; the institutional badge is shown
 * when the conversation kind is `STUDENT_TEACHER`. The author role of each
 * message is derived from the viewer (their own messages carry their role, the
 * peer's carry the opposite one), because the live payload does not include it.
 */
@Component({
  selector: 'app-direct-conversation-page',
  standalone: true,
  imports: [
    DirectConversationViewComponent,
    ChatReportDockComponent,
    ChatClearConfirmComponent,
    ChatBlockConfirmComponent,
  ],
  template: `
    <app-direct-conversation-view
      [title]="peerTitle()"
      [peerPresence]="peerPresence()"
      [messages]="messages()"
      [institutional]="institutional()"
      [readOnly]="readOnly()"
      [sending]="sending()"
      [isLoading]="isLoading()"
      [loadError]="loadError()"
      [sendError]="sendError()"
      [muted]="muted()"
      [muteBusy]="muteBusy()"
      [clearBusy]="clearing()"
      [blockable]="blockable()"
      [blockState]="blockState()"
      [blockBusy]="blockBusy()"
      [replyingTo]="replyingTo()"
      (send)="send($event)"
      (reply)="startReply($event)"
      (replyCancel)="cancelReply()"
      (retry)="reload()"
      (report)="reports.open($event.id)"
      (mutedChange)="setMuted($event)"
      (clearRequested)="confirmingClear.set(true)"
      (blockRequested)="confirmingBlock.set(true)"
      (unblockRequested)="unblockPeer()"
    >
      <app-chat-report-dock #reports chatComposerTop />
    </app-direct-conversation-view>

    <app-chat-clear-confirm [(open)]="confirmingClear" (confirmed)="clearConversation()" />
    <app-chat-block-confirm
      [(open)]="confirmingBlock"
      [name]="peerTitle()"
      (confirmed)="blockPeer()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirectConversationPageComponent {
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);
  private readonly channelState = inject(ChatChannelStateService);
  private readonly stomp = inject(ChatStompService);
  private readonly i18n = inject(I18nPort);
  private readonly people = inject(ChatPeopleDirectory);
  private readonly presence = inject(PresenceService);
  private readonly mute = inject(ChatMuteService);
  private readonly toast = inject(ToastService);
  private readonly panelData = inject(ChatPanelDataService);
  private readonly blocks = inject(ChatBlockService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly conversationId = input<string | undefined>(undefined);
  /**
   * Name of the friend group this room is (HU-06), which titles the conversation instead of a
   * counterpart. Null for a 1:1 chat.
   */
  readonly groupTitle = input<string | null>(null);

  private readonly routeId = signal<string | undefined>(this.readRouteId());

  readonly roomId = computed((): string | undefined => this.conversationId() ?? this.routeId());

  readonly accessResource = this.chat.access(() => this.roomId());
  readonly historyResource = this.chat.history(() => this.roomId());

  readonly actorId = computed<string | null>(() => this.auth.currentUser()?.id ?? null);
  readonly viewerRole = computed(() => this.auth.currentUser()?.role ?? null);

  readonly forcedReadOnly = signal(false);
  readonly sendError = signal<string | null>(null);
  /** True while the "clear chat" confirmation is open. */
  readonly confirmingClear = signal(false);
  /** True while the clear request is in flight. */
  readonly clearing = signal(false);

  readonly institutional = computed(() => this.accessResource.value()?.kind === 'STUDENT_TEACHER');

  /**
   * The other member of the room. Null while the room is unknown or the two
   * members cannot be told apart, and then no presence is asked for.
   *
   * The access resource may be in an error state, where reading `value()`
   * throws, so the error is checked first.
   */
  readonly peerId = computed<string | null>(() => {
    if (this.accessResource.error()) {
      return null;
    }
    // A friend group has many members and no single counterpart.
    if (this.groupTitle() !== null || this.accessResource.value()?.kind === 'FRIEND_GROUP') {
      return null;
    }
    const self = this.actorId();
    if (!self) {
      // Without a signed-in id the two members cannot be told apart, and
      // `find(id => id !== null)` would answer the first one — the viewer
      // themself half the time — so their presence would be shown as the
      // peer's. The panel's `counterpartOf` guards the same way.
      return null;
    }
    return this.accessResource.value()?.memberIds.find(id => id !== self) ?? null;
  });

  readonly peerTitle = computed(() => {
    const groupTitle = this.groupTitle();
    if (groupTitle) {
      return groupTitle;
    }
    const peerId = this.peerId();
    const peerName = peerId ? this.people.nameOf(peerId) : undefined;
    return peerName ?? 'Chat';
  });

  /** Presence of the counterpart; `UNKNOWN` renders no indicator. */
  readonly peerPresence = computed(() => this.presence.statusOf(this.peerId()));

  /** True while the "block" confirmation is open. */
  readonly confirmingBlock = signal(false);
  /** Set when a send was refused because the other person blocked the viewer (`PEER_BLOCKED`). */
  private readonly blockedByPeer = signal(false);

  /** A block applies only to 1:1 chats between peers, never to a chat with a teacher (HU-13). */
  readonly blockable = computed(() => {
    const kind = this.accessResource.error() ? undefined : this.accessResource.value()?.kind;
    return this.peerId() !== null && kind !== undefined && BLOCKABLE_KINDS.includes(kind);
  });

  /** Who stopped this chat. The viewer's own block wins: it is the one they can lift. */
  readonly blockState = computed<ChatBlockState>(() => {
    if (this.blocks.isBlocked(this.peerId())) {
      return 'BY_ME';
    }
    return this.blockedByPeer() ? 'BY_PEER' : 'NONE';
  });

  /** True while a block or unblock of the other member is in flight. */
  readonly blockBusy = computed(() => this.blocks.isPending(this.peerId()));

  readonly readOnly = computed(
    () => this.accessResource.value()?.canWrite === false || this.forcedReadOnly(),
  );

  readonly isLoading = computed(
    () => this.accessResource.isLoading() || this.historyResource.isLoading(),
  );

  readonly loadError = computed<string | null>(() =>
    this.accessResource.error() || this.historyResource.error()
      ? this.i18n.t('chat.teacherDirect.loadError')
      : null,
  );

  readonly sending = computed(() => this.channelState.pendingCount() > 0);

  /**
   * Whether the person silenced this conversation (HU3/17). The access answer carries the
   * stored flag, so the control is right even before the conversation list has loaded.
   */
  readonly muted = computed(() =>
    this.mute.isMuted(this.roomId(), this.accessResource.value()?.muted ?? false),
  );
  /** True while a mute change of this conversation is in flight. */
  readonly muteBusy = computed(() => this.mute.isPending(this.roomId()));

  /** How to name the author of an answered message: the viewer reads "Vos" for their own. */
  private readonly quoteContext = computed<ReplyQuoteContext>(() => ({
    viewerId: this.actorId(),
    youLabel: this.i18n.t('chat.reply.you'),
    nameOf: (userId: string): string | null => this.people.nameOf(userId),
  }));

  /** Whom the next message answers (HU3/22), for the bar above the text field. */
  readonly replyingTo = computed<ChatReplyBarTarget | null>(() => {
    const target = this.channelState.replyTarget();
    if (!target) {
      return null;
    }
    const quote = quoteOf(referenceTo(target), this.quoteContext());
    return { authorName: quote.authorName, text: quote.text ?? '' };
  });

  readonly messages = computed<CourseChannelMessage[]>(() => {
    const reportedIds = this.channelState.reportedMessageIds();
    return this.channelState.messages().map(message => ({
      id: message.id || message.clientMessageId,
      text: message.text,
      from: message.from,
      authorRole: this.roleFor(message.authorId),
      authorName: this.people.nameOf(message.authorId),
      authorId: message.authorId,
      courseAccent:
        this.roleFor(message.authorId) === 'PROFESSOR'
          ? courseAccent(this.accessResource.value()?.courseId ?? this.roomId() ?? '')
          : null,
      status: message.status,
      displayMessage: message.displayMessage,
      replyTo: message.replyTo ? quoteOf(message.replyTo, this.quoteContext()) : undefined,
      reported: reportedIds.has(message.id || message.clientMessageId),
    }));
  });

  constructor() {
    this.route?.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.routeId.set(params.get('conversationId') ?? params.get('channelId') ?? undefined);
    });

    effect(() => {
      const id = this.roomId();
      if (id) {
        this.channelState.initializeChannel(id);
      }
      // A refusal belongs to the room it came from: another room starts unblocked.
      this.blockedByPeer.set(false);
    });

    this.blocks.load();

    // The channel state lives as long as the app: without this, the server keeps counting the
    // person as reading the conversation after the view is gone, and sends them no notice.
    this.destroyRef.onDestroy(() => {
      const id = untracked(() => this.roomId());
      if (id) {
        this.channelState.leaveChannel(id);
      }
    });

    effect(() => {
      const peerId = this.peerId();
      untracked(() => this.presence.watchUsers(PRESENCE_OWNER, peerId ? [peerId] : []));
    });

    effect(() => {
      const id = this.roomId();
      const viewerId = this.actorId();
      const page = this.historyResource.value();
      if (id && viewerId && page) {
        this.channelState.seedDelivered(page.messages, viewerId);
      }
    });

    this.stomp
      .subscribe<string>(CHANNEL_ERROR_DESTINATION)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(raw => this.handleRealtimeError(raw));
  }

  private readRouteId(): string | undefined {
    const params = this.route?.snapshot.paramMap;
    return params?.get('conversationId') ?? params?.get('channelId') ?? undefined;
  }

  /** The person picked "Responder" in a message: the next send answers it. */
  startReply(message: CourseChannelMessage): void {
    this.channelState.startReply(message.id);
  }

  cancelReply(): void {
    this.channelState.cancelReply();
  }

  send(text: string): void {
    const actorId = this.actorId();
    if (!actorId || !this.roomId()) {
      return;
    }
    this.sendError.set(null);
    this.channelState.sendMessage(actorId, text);
  }

  /**
   * Silences or unsilences the conversation. The control already shows the new state, so a
   * failure only has to report itself: the service puts the previous state back.
   */
  setMuted(muted: boolean): void {
    const roomId = this.roomId();
    if (!roomId) {
      return;
    }
    this.mute
      .setMuted(roomId, muted)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => this.toast.error(this.i18n.t('chat.mute.error')) });
  }

  /**
   * Clears the conversation for the signed-in person only. The local thread is emptied before the
   * history is fetched again, since seeding merges what is still on screen.
   */
  clearConversation(): void {
    const roomId = this.roomId();
    if (!roomId || this.clearing()) {
      return;
    }
    this.clearing.set(true);
    this.chat
      .clearRoom(roomId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.channelState.clearLocalMessages();
          this.historyResource.reload();
          this.panelData.refreshUnread();
          this.toast.success(this.i18n.t('chat.clear.success'));
          this.clearing.set(false);
        },
        error: () => {
          this.toast.error(this.i18n.t('chat.clear.error'));
          this.clearing.set(false);
        },
      });
  }

  /** Blocks the other member after the person confirmed it. The chat closes both ways. */
  blockPeer(): void {
    const peerId = this.peerId();
    if (!peerId || this.blockBusy()) {
      return;
    }
    this.blocks
      .block(peerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.channelState.cancelReply();
          this.toast.success(this.i18n.t('chat.block.blocked'));
        },
        error: () => this.toast.error(this.i18n.t('chat.block.error')),
      });
  }

  /** Lifts the viewer's own block. A block the other person placed stays in force. */
  unblockPeer(): void {
    const peerId = this.peerId();
    if (!peerId || this.blockBusy()) {
      return;
    }
    this.blocks
      .unblock(peerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.toast.success(this.i18n.t('chat.block.unblocked')),
        error: () => this.toast.error(this.i18n.t('chat.block.unblockError')),
      });
  }

  reload(): void {
    this.accessResource.reload();
    this.historyResource.reload();
  }

  private roleFor(authorId: string): string | null {
    const actorId = this.actorId();
    if (!actorId) {
      return null;
    }
    if (authorId === actorId) {
      return this.viewerRole();
    }
    const remembered = this.people.roleOf(authorId);
    if (remembered) {
      return remembered;
    }
    const kind = this.accessResource.value()?.kind;
    if (kind === 'STUDENT_PAIR') {
      return 'STUDENT';
    }
    if (kind === 'STAFF') {
      return 'PROFESSOR';
    }
    const viewer = this.viewerRole();
    if (viewer === 'STUDENT') {
      return 'PROFESSOR';
    }
    if (viewer === 'PROFESSOR') {
      return 'STUDENT';
    }
    return null;
  }

  private handleRealtimeError(raw: string): void {
    const code = /([A-Z][A-Z_]+)\s*$/.exec(raw.trim())?.[1] ?? '';
    if (code === 'ROOM_CLOSED' || code === 'NOT_ALLOWED') {
      this.forcedReadOnly.set(true);
      return;
    }
    if (code === 'PEER_BLOCKED') {
      // The backend refuses in both ways; the viewer's own block is already on screen, so a
      // refusal without it means the other person blocked them.
      if (!this.blocks.isBlocked(this.peerId())) {
        this.blockedByPeer.set(true);
      }
      return;
    }
    if (code.endsWith('PARENT_NOT_FOUND')) {
      this.sendError.set(this.i18n.t('chat.reply.parentGone'));
      return;
    }
    this.sendError.set(this.i18n.t('chat.teacherDirect.sendError'));
  }
}
