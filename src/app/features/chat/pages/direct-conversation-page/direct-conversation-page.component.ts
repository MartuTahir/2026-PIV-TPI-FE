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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort } from '../../../../core/i18n';
import { ChatChannelStateService } from '../../data-access/chat-channel-state.service';
import { ChatStompService } from '../../data-access/chat-stomp.service';
import { ChatService } from '../../data-access/chat.service';
import { ChatPeopleDirectory, courseAccent } from '../../data-access/chat-people-directory';
import { CourseChannelMessage } from '../../ui/channel-message-item/channel-message-item.component';
import { ChatAppealDockComponent } from '../../ui/chat-appeal-dock/chat-appeal-dock.component';
import { DirectConversationViewComponent } from '../../ui/direct-conversation-view/direct-conversation-view.component';

/** Private broker queue where the backend reports send failures (`<status> <CODE>`). */
const CHANNEL_ERROR_DESTINATION = '/user/queue/errors';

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
  imports: [DirectConversationViewComponent, ChatAppealDockComponent],
  template: `
    <app-direct-conversation-view
      [messages]="messages()"
      [institutional]="institutional()"
      [readOnly]="readOnly()"
      [sending]="sending()"
      [isLoading]="isLoading()"
      [loadError]="loadError()"
      [sendError]="sendError()"
      (send)="send($event)"
      (retry)="reload()"
      (appeal)="appeals.open($event.id)"
    />
    <app-chat-appeal-dock #appeals />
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
  private readonly appealDock = viewChild(ChatAppealDockComponent);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly conversationId = input<string | undefined>(
    this.route?.snapshot.paramMap.get('conversationId') ?? undefined,
  );

  readonly accessResource = this.chat.access(() => this.conversationId());
  readonly historyResource = this.chat.history(() => this.conversationId());

  readonly actorId = computed<string | null>(() => this.auth.currentUser()?.id ?? null);
  readonly viewerRole = computed(() => this.auth.currentUser()?.role ?? null);

  readonly forcedReadOnly = signal(false);
  readonly sendError = signal<string | null>(null);

  readonly institutional = computed(() => this.accessResource.value()?.kind === 'STUDENT_TEACHER');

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

  readonly messages = computed<CourseChannelMessage[]>(() =>
    this.channelState.messages().map(message => ({
      id: message.id || message.clientMessageId,
      text: message.text,
      from: message.from,
      authorRole: this.roleFor(message.authorId),
      authorName: this.people.nameOf(message.authorId),
      courseAccent:
        this.roleFor(message.authorId) === 'PROFESSOR'
          ? courseAccent(this.accessResource.value()?.courseId ?? this.conversationId() ?? '')
          : null,
      status: message.status,
      displayMessage: message.displayMessage,
      appealPending: this.appealDock()?.isPending(message.id || message.clientMessageId) ?? false,
    })),
  );

  constructor() {
    effect(() => {
      const id = this.conversationId();
      if (id) {
        this.channelState.initializeChannel(id);
      }
    });

    effect(() => {
      const id = this.conversationId();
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

  send(text: string): void {
    const actorId = this.actorId();
    if (!actorId || !this.conversationId()) {
      return;
    }
    this.sendError.set(null);
    this.channelState.sendMessage(actorId, text);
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
    this.sendError.set(this.i18n.t('chat.teacherDirect.sendError'));
  }
}
