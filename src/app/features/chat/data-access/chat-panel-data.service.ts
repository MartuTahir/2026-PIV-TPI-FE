import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { TokenStoreService } from '../../../core/services/token-store.service';
import type {
  CohortParticipant,
  CohortParticipantPageResponse,
} from '../../courses/data-access/cohort-groups.models';
import type { MyCohortSummary } from '../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../courses/data-access/courses.service';
import { ChatPeopleDirectory } from './chat-people-directory';
import type { GroupRowsArgs, IndividualRowsArgs, PanelCourse, PanelRow } from './chat-panel.logic';
import { courseUnread, groupRows, individualRows, unreadByChannel } from './chat-panel.logic';
import type { ChatPanelTab } from './chat-panel.models';
import type { ChatUnreadBreakdown, Conversation, CourseChannel } from './chat.models';
import { ChatService } from './chat.service';
import type { RosterPerson } from './course-people.logic';
import { rosterPerson } from './course-people.logic';

/** Loading lifecycle of the floating chat panel data. */
export type ChatPanelDataStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Identity of a course, before its unread count is merged in. */
interface CourseIdentity {
  readonly id: string;
  readonly name: string;
}

/** Course roster roles the panel hydrates from the cohorts endpoint. */
type RosterRole = 'STUDENT' | 'PROFESSOR';

/**
 * Data access of the floating chat panel (Tema 11, PR 2A).
 * Loads the caller's active cohorts, their rosters, the group channels, the
 * conversations and the unread breakdown, and exposes every read as a signal.
 */
@Injectable({ providedIn: 'root' })
export class ChatPanelDataService {
  private readonly chat = inject(ChatService);
  private readonly http = inject(HttpGenericService);
  private readonly coursesService = inject(CoursesService);
  private readonly directory = inject(ChatPeopleDirectory);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly statusState = signal<ChatPanelDataStatus>('idle');
  private readonly coursesBase = signal<readonly CourseIdentity[]>([]);
  private readonly groupChannelsState = signal<ReadonlyMap<string, CourseChannel>>(new Map());
  private readonly unreadState = signal<ReadonlyMap<string, number>>(new Map());

  /** Lifecycle of the last load. */
  readonly status = this.statusState.asReadonly();
  /** Every conversation the caller belongs to. */
  readonly conversations = computed<readonly Conversation[]>(
    () => this.chat.conversations.value() ?? [],
  );
  /**
   * Whether the conversations resource failed.
   * A silent `GET /conversations` failure does not change `status`, so the
   * container combines this with `status === 'error'` to show the error state.
   */
  readonly conversationsFailed = computed(() => this.chat.conversations.error() !== undefined);
  /** Courses of the caller, with their unread count. */
  readonly courses = computed<readonly PanelCourse[]>(() => {
    const conversations = this.conversations();
    const channels = this.groupChannelsState();
    const unread = this.unreadState();
    return this.coursesBase().map(course => ({
      id: course.id,
      name: course.name,
      unread: courseUnread(course.id, conversations, channels, unread),
    }));
  });
  /** Group channel of every loaded course, keyed by course id. */
  readonly groupChannels = this.groupChannelsState.asReadonly();
  /** Unread count per channel id. */
  readonly unread = this.unreadState.asReadonly();

  /** Loads courses, rosters, group channels, conversations and unread counts. */
  load(): void {
    if (this.statusState() === 'loading') {
      return;
    }
    this.statusState.set('loading');
    this.coursesService
      .getMyCohorts('ACTIVE')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: cohorts => this.hydrate(cohorts),
        error: () => {
          this.statusState.set('error');
        },
      });
  }

  /** Refreshes only the unread counts, leaving the loaded lists untouched. */
  refreshUnread(): void {
    this.loadUnread();
  }

  /** Resets the panel state and loads again. */
  reload(): void {
    this.statusState.set('idle');
    this.coursesBase.set([]);
    this.groupChannelsState.set(new Map());
    this.unreadState.set(new Map());
    this.load();
  }

  /** Rows of one course and tab, ready for the list. */
  rowsFor(courseId: string, tab: ChatPanelTab): readonly PanelRow[] {
    if (tab === 'group') {
      const args: GroupRowsArgs = {
        courseId,
        channel: this.groupChannelsState().get(courseId) ?? null,
        unread: this.unreadState(),
      };
      return groupRows(args);
    }
    const args: IndividualRowsArgs = {
      courseId,
      selfId: this.selfId(),
      conversations: this.conversations(),
      unread: this.unreadState(),
      nameOf: userId => this.directory.nameOf(userId),
      roleOf: userId => this.directory.roleOf(userId),
    };
    return individualRows(args);
  }

  /** Signed-in person, used to find the counterpart of a one-to-one room. */
  private selfId(): string {
    return this.auth.currentUser()?.id ?? this.tokenStore.userId() ?? '';
  }

  /**
   * Fills every signal of the panel from the loaded cohorts.
   * Reloads the conversations resource as a fire-and-forget trigger (its own
   * failure is surfaced by `conversationsFailed`), then joins every roster,
   * every course channel and the unread breakdown so `status` turns `'ready'`
   * only once all of them have settled.
   */
  private hydrate(cohorts: readonly MyCohortSummary[]): void {
    this.coursesBase.set(cohorts.map(cohort => ({ id: cohort.id, name: cohort.courseBaseName })));
    const rosters = cohorts.flatMap(cohort => [
      this.roster$(cohort.id, 'STUDENT'),
      this.roster$(cohort.id, 'PROFESSOR'),
    ]);
    const channels = cohorts.map(cohort => this.channel$(cohort.id));
    this.chat.conversations.reload();
    // `unread$` is always part of the join so the stream emits even with no
    // cohorts: `forkJoin([])` would complete without emitting.
    forkJoin([...rosters, ...channels, this.unread$()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.statusState.set('ready'));
  }

  /** One role of a course roster, tolerating a failing request. */
  private roster$(cohortId: string, role: RosterRole): Observable<CohortParticipantPageResponse> {
    return this.http
      .get<CohortParticipantPageResponse>(
        `/course/course-cohorts/${encodeURIComponent(cohortId)}/participants?role=${role}&page=0&size=100`,
      )
      .pipe(
        catchError(() => of<CohortParticipantPageResponse>({ content: [] })),
        tap(page => this.rememberRoster(page.content ?? [])),
      );
  }

  /** Stores the valid participants of a roster in the people directory. */
  private rememberRoster(participants: readonly CohortParticipant[]): void {
    const rows = participants
      .map(participant => rosterPerson(participant))
      .filter((person): person is RosterPerson => person !== null)
      .map(person => ({ userId: person.userId, name: person.name, role: person.role }));
    if (rows.length > 0) {
      this.directory.remember(rows);
    }
  }

  /** The group channel of one course, tolerating a failing request. */
  private channel$(cohortId: string): Observable<CourseChannel | null> {
    return this.chat.fetchCourseChannel(cohortId).pipe(
      catchError(() => of<CourseChannel | null>(null)),
      tap(channel => {
        if (channel) {
          this.groupChannelsState.update(current => new Map(current).set(cohortId, channel));
        }
      }),
    );
  }

  /** The unread breakdown, keeping the previous map when it fails. */
  private unread$(): Observable<ChatUnreadBreakdown | null> {
    return this.chat.unreadBreakdown().pipe(
      catchError(() => of<ChatUnreadBreakdown | null>(null)),
      tap(breakdown => {
        if (breakdown) {
          this.unreadState.set(unreadByChannel(breakdown));
        }
      }),
    );
  }

  /** Refreshes the unread counts, leaving the loaded lists untouched. */
  private loadUnread(): void {
    this.unread$().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }
}
