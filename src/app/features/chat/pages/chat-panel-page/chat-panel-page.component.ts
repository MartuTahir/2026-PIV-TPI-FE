import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';

import {
  GenericEmptyState,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CHAT_COMPACT_LAYOUT } from '../../data-access/chat-layout.token';
import { resolvePendingTarget } from '../../data-access/chat-notification-target';
import { ChatPanelDataService } from '../../data-access/chat-panel-data.service';
import { PanelRow, tabUnread } from '../../data-access/chat-panel.logic';
import {
  ChatPanelTab,
  ChatRoleFilter,
  PanelDirectoryPerson,
  PanelPersonRow,
  PanelSearchResult,
} from '../../data-access/chat-panel.models';
import { ChatPanelStateService } from '../../data-access/chat-panel-state.service';
import { ChatGroupInvitationsService } from '../../data-access/chat-group-invitations.service';
import { ChatMessageRequestsService } from '../../data-access/chat-message-requests.service';
import {
  GroupInvitation,
  MessageRequest,
  MessageRequestFolder,
} from '../../data-access/chat.models';
import { NotePerson } from '../../data-access/notes.models';
import { PresenceService } from '../../data-access/presence.service';
import { ChatPanelListComponent } from '../../ui/chat-panel-list/chat-panel-list.component';
import { ChatPanelSearchResultsComponent } from '../../ui/chat-panel-search-results/chat-panel-search-results.component';
import { ChatPanelComponent } from '../../ui/chat-panel/chat-panel.component';
import { ChatPanelRequestsComponent } from '../../ui/chat-panel-requests/chat-panel-requests.component';
import { CourseChannelPageComponent } from '../course-channel-page/course-channel-page.component';
import { DirectConversationPageComponent } from '../direct-conversation-page/direct-conversation-page.component';
import { ChatNotesComponent } from '../chat-notes/chat-notes.component';

/** Key this container registers its presence watch under. */
const PRESENCE_OWNER = 'chat-panel';

/** Status the list consumes: the data layer `'idle'` folds into `'loading'`. */
type ChatPanelListStatus = 'loading' | 'ready' | 'error';

/**
 * Container of the floating chat panel: pulls the rows and the unread totals from
 * `ChatPanelDataService`, holds the view state in `ChatPanelStateService` and wires both children.
 * There is no course picker: the individual and group tabs list every course at once, each row
 * tagged with its course, and the requests tab holds what waits for an answer. The people search
 * covers the caller's course rosters: the container never reads a global directory, so a student
 * session stays inside its courses.
 */
@Component({
  selector: 'app-chat-panel-page',
  standalone: true,
  imports: [
    ChatPanelComponent,
    ChatPanelRequestsComponent,
    ChatNotesComponent,
    ChatPanelListComponent,
    ChatPanelSearchResultsComponent,
    CourseChannelPageComponent,
    DirectConversationPageComponent,
    GenericEmptyState,
    GenericSearchField,
    GenericSegmented,
    TPipe,
  ],
  // The hosted conversation views were drawn for a full page: tell them they live in the panel.
  providers: [{ provide: CHAT_COMPACT_LAYOUT, useValue: true }],
  templateUrl: './chat-panel-page.component.html',
  styleUrl: './chat-panel-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelPageComponent {
  readonly state = inject(ChatPanelStateService);
  readonly data = inject(ChatPanelDataService);
  readonly invitations = inject(ChatGroupInvitationsService);
  readonly requests = inject(ChatMessageRequestsService);

  private readonly presence = inject(PresenceService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly isAdmin = computed(() => this.data.actorRole() === 'ADMIN');
  /** Role filter the Notes strip follows. The panel itself no longer filters by role. */
  readonly roleFilter = signal<ChatRoleFilter>('ALL');

  /** People of every course the caller may write to, each tagged with its course. */
  readonly directoryPeople = computed<readonly PanelPersonRow[]>(() => this.data.allPeople());

  /** Group rooms of every course, followed by the friend groups. */
  readonly groupRows = computed<readonly PanelRow[]>(() => this.data.allGroupRows());

  /**
   * Counterparts of the listed rows, whose presence the panel shows. Read as one
   * batch per refresh (HU3/18 T07), never one call per row.
   */
  readonly listedPeerIds = computed<readonly string[]>(() =>
    this.directoryPeople().map(person => person.userId),
  );

  /** Presence of the listed people, keyed by user id. */
  readonly presenceByUser = this.presence.presence;

  readonly individualUnread = computed(() =>
    this.directoryPeople().reduce((total, person) => total + person.unread, 0),
  );
  readonly groupUnread = computed(() => tabUnread(this.groupRows()));

  /** What waits for the caller's answer: received message requests and group invitations. */
  readonly pendingRequests = computed(
    () => this.requests.inbox().total + this.invitations.invitations().length,
  );

  /** Folder of the requests tab on screen. */
  readonly requestsFolder = signal<MessageRequestFolder>('INBOX');

  /** Requests and invitations whose answer is in flight. */
  readonly answering = computed<ReadonlySet<string>>(
    () => new Set([...this.requests.pending(), ...this.invitations.pending()]),
  );

  /** Individuales, Grupales and Solicitudes, with what is new in each. Admins only chat 1:1. */
  readonly tabOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const tab = (value: ChatPanelTab, count: number): GenericSegmentedOption => ({
      value,
      label: this.i18n.t(`chat.panel.tabs.${value}`),
      count: count > 0 ? count : undefined,
    });
    if (this.isAdmin()) {
      return [tab('individual', this.individualUnread())];
    }
    return [
      tab('individual', this.individualUnread()),
      tab('group', this.groupUnread()),
      tab('requests', this.pendingRequests()),
    ];
  });

  /** Conversations with something unread, for the footer of the panel. */
  readonly unreadConversations = computed(
    () =>
      this.directoryPeople().filter(person => person.unread > 0).length +
      this.groupRows().filter(row => row.unread > 0).length,
  );

  readonly listStatus = computed<ChatPanelListStatus>(() => {
    const status = this.data.status();
    if (status === 'error' || this.data.conversationsFailed()) {
      return 'error';
    }
    if (status !== 'ready' || this.data.conversationsLoading()) {
      return 'loading';
    }
    return 'ready';
  });

  readonly showsNoCourses = computed(
    () => this.listStatus() === 'ready' && this.data.courses().length === 0,
  );

  /** Raw search text with the surrounding spaces trimmed. */
  readonly trimmedQuery = computed(() => this.state.query().trim());

  /** Whether the user is searching someone in their courses. */
  readonly isSearching = computed(() => this.trimmedQuery().length > 0);

  /** People of every course roster that match the query, each tagged with its course. */
  readonly searchResults = computed<readonly PanelSearchResult[]>(() =>
    this.data.searchAll(this.trimmedQuery()),
  );

  /** Whether the directory offers of any course are still being resolved. */
  readonly searchLoading = computed(() => this.data.searchingAny());

  /** A new room is being opened: the results stay on screen but cannot be selected again. */
  readonly opening = signal(false);
  private noteOpen: Subscription | null = null;
  private pendingNoteScope: string | null = null;
  private readonly notes = viewChild<ChatNotesComponent>('notes');
  private readonly noteScope = computed(() =>
    [
      this.auth.currentUser()?.id,
      this.data.actorRole(),
      this.state.courseId(),
      this.roleFilter(),
      this.state.isOpen(),
      this.state.view(),
      this.isSearching(),
      this.notes()?.chatSelection(),
    ].join(':'),
  );

  /** Id of the direct conversation the panel is showing, or null for the list or a group room. */
  readonly directConversationId = computed(() => {
    const target = this.state.target();
    return target?.kind === 'direct' ? target.conversationId : null;
  });

  /** Course whose group room the panel is showing, or null for the list or a direct chat. */
  readonly courseRoomId = computed(() => {
    const target = this.state.target();
    return target?.kind === 'course' ? target.courseId : null;
  });

  /** Friend group the panel is showing (HU-06), or null for the list or another room. */
  readonly friendGroup = computed(() => {
    const target = this.state.target();
    return target?.kind === 'friend' ? target : null;
  });

  /** Message of the group room a mention notification asked to show, if any (HU3/16). */
  readonly courseRoomMessageId = computed(() => {
    const target = this.state.target();
    return target?.kind === 'course' ? (target.messageId ?? null) : null;
  });

  /** A direct conversation from a notification may be newer than the loaded list: reload once. */
  private reloadedForPending = false;

  constructor() {
    // A notification asked for a conversation: once the data is loaded, select its course and
    // tab and open it. A direct chat the list does not know yet triggers one reload before giving up.
    effect(() => {
      const pending = this.state.pendingTarget();
      const status = this.data.status();
      if (pending === null || status === 'idle' || status === 'loading') {
        return;
      }
      const resolved =
        status === 'ready' ? resolvePendingTarget(pending, this.data.conversations()) : null;
      untracked(() => {
        if (resolved !== null) {
          this.state.selectCourse(resolved.courseId);
          this.state.selectTab(resolved.tab);
          this.state.openTarget(resolved.target);
        } else if (status === 'ready' && !this.reloadedForPending) {
          this.reloadedForPending = true;
          this.data.reload();
          return;
        }
        this.reloadedForPending = false;
        this.state.clearPending();
      });
    });

    effect(() => {
      if (!this.state.isOpen() || this.data.status() !== 'idle') {
        return;
      }
      untracked(() => this.data.load());
    });

    // What waits for an answer is read each time the panel opens, so a new request shows up.
    effect(() => {
      if (this.state.isOpen() && !this.isAdmin()) {
        untracked(() => {
          this.invitations.load();
          this.requests.load();
        });
      }
    });

    // The courses are known as soon as the cohorts arrive, so the selector must not wait for
    // the rosters, channels or unread counts (which may be slow or fail) to show a course.
    effect(() => {
      const courses = this.data.courses();
      const current = this.state.courseId();
      const isAvailable = current !== null && courses.some(course => course.id === current);
      if (courses.length === 0 || isAvailable) {
        return;
      }
      untracked(() => this.state.selectCourse(courses[0].id));
    });

    // Every course is listed at once, so each one resolves who the caller may write to once its
    // roster arrives.
    effect(() => {
      if (this.isAdmin()) {
        return;
      }
      const courses = this.data.courses();
      const rosters = this.data.rosters();
      untracked(() => {
        for (const course of courses) {
          if (rosters.has(course.id)) {
            this.data.ensureOffers(course.id);
          }
        }
      });
    });

    // Opening a conversation reads it: tell the backend and refresh the badges.
    effect(() => {
      const target = this.state.target();
      if (target === null) {
        return;
      }
      untracked(() => this.data.markTargetRead(target));
    });

    // Presence is only polled while the panel is open and showing the list.
    effect(() => {
      const peerIds = this.state.isOpen() ? this.listedPeerIds() : [];
      untracked(() => this.presence.watchUsers(PRESENCE_OWNER, peerIds));
    });
    effect(() => {
      const scope = this.noteScope();
      untracked(() => {
        if (this.pendingNoteScope !== null && this.pendingNoteScope !== scope) {
          this.noteOpen?.unsubscribe();
          this.noteOpen = null;
          this.pendingNoteScope = null;
        }
      });
    });
  }

  /** People search also respects the role filter. */
  readonly filteredSearch = computed(() => {
    const filter = this.roleFilter();
    const results = this.searchResults();
    return filter === 'ALL' ? results : results.filter(person => person.role === filter);
  });

  /** Value picked in the tabs; only the tabs the role has are accepted. */
  selectTab(value: string): void {
    const tab = this.tabOptions().find(option => option.value === value);
    if (tab) this.state.selectTab(tab.value as ChatPanelTab);
  }

  goBack(): void {
    this.state.back();
    this.data.refreshUnread();
  }

  reload(): void {
    this.data.reload();
  }

  /**
   * Opens the direct conversation of a searched person and switches the panel to it.
   * A person who already has a room of their course opens it directly, without a
   * round-trip; otherwise the backend is asked to open (or reuse) the room, and a
   * failure is reported to the user without leaving the list.
   */
  openResult(
    result: PanelDirectoryPerson & { readonly existingConversationId?: string | null },
    isCurrent: () => boolean = () => true,
  ): Subscription | undefined {
    if (this.opening() || !isCurrent()) return;
    if (result.existingConversationId != null) {
      this.state.openTarget({ kind: 'direct', conversationId: result.existingConversationId });
      return;
    }
    this.opening.set(true);
    return this.data
      .openWith(result, result.courseId ?? this.state.courseId())
      .pipe(
        finalize(() => this.opening.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: conversation => {
          if (isCurrent())
            this.state.openTarget({ kind: 'direct', conversationId: conversation.id });
        },
        error: (error: unknown) => {
          if (isCurrent()) this.toast.error(this.openErrorText(error));
        },
      });
  }

  openNoteChat(person: NotePerson): void {
    const role = person.role;
    if (
      !this.auth.currentUser()?.id ||
      person.userId === this.auth.currentUser()?.id ||
      !this.state.isOpen() ||
      this.state.view() !== 'list' ||
      this.isSearching() ||
      this.opening() ||
      (role !== 'STUDENT' && role !== 'PROFESSOR' && role !== 'ADMIN' && role !== 'GESTOR')
    )
      return;
    const directory = this.data.peopleFor(this.isAdmin() ? null : this.state.courseId());
    const recipient = directory.find(entry => entry.userId === person.userId) ?? {
      ...person,
      role,
      legajo: null,
    };
    const scope = this.noteScope();
    this.pendingNoteScope = scope;
    this.noteOpen = this.openResult(recipient, () => this.noteScope() === scope) ?? null;
  }

  /** Accepts a message request and opens its conversation, where both may now write. */
  acceptRequest(request: MessageRequest): void {
    this.requests
      .accept(request.requestId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: channelId => {
          this.toast.success(this.i18n.t('chat.requests.accepted'));
          this.state.openTarget({ kind: 'direct', conversationId: channelId });
        },
        error: () => this.toast.error(this.i18n.t('chat.requests.error')),
      });
  }

  /** Declines a message request. The requester is never told. */
  declineRequest(request: MessageRequest): void {
    this.requests
      .decline(request.requestId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.toast.success(this.i18n.t('chat.requests.declined')),
        error: () => this.toast.error(this.i18n.t('chat.requests.error')),
      });
  }

  /** Joins the group of an invitation and shows the group tab, where it is now listed. */
  acceptInvitation(invitation: GroupInvitation): void {
    this.invitations
      .accept(invitation.invitationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.state.selectTab('group');
          this.toast.success(
            this.i18n.t('chat.invitations.accepted', { group: invitation.groupTitle }),
          );
        },
        error: () => this.toast.error(this.i18n.t('chat.invitations.error')),
      });
  }

  /** Declines an invitation. Nobody is told. */
  declineInvitation(invitation: GroupInvitation): void {
    this.invitations
      .decline(invitation.invitationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.toast.success(this.i18n.t('chat.invitations.declined')),
        error: () => this.toast.error(this.i18n.t('chat.invitations.error')),
      });
  }

  /** User-facing text of a failed open: a 403 means the room is not enabled yet. */
  private openErrorText(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return this.i18n.t('chat.panel.errors.notEnabled');
    }
    return this.i18n.t('chat.panel.errors.openFailed');
  }
}
