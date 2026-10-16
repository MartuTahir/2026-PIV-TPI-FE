import '@angular/compiler';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { TokenStoreService } from '../../../core/services/token-store.service';
import type { CohortParticipant } from '../../courses/data-access/cohort-groups.models';
import type { MyCohortSummary } from '../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../courses/data-access/courses.service';
import { ChatPeopleDirectory } from './chat-people-directory';
import type {
  ChatUnreadBreakdown,
  ChatUnreadChannel,
  Conversation,
  CourseChannel,
} from './chat.models';
import { ChatService } from './chat.service';
import { ChatPanelDataService } from './chat-panel-data.service';

const ARCHIVE = {
  archiveEffect: 'NONE',
  aiInteractionsPreserved: false,
  pendingModerationKept: false,
} as const;

class CoursesServiceStub {
  calls = 0;
  readonly cohorts$ = new Subject<MyCohortSummary[]>();

  getMyCohorts(_status?: string): Observable<MyCohortSummary[]> {
    this.calls += 1;
    return this.cohorts$.asObservable();
  }
}

class HttpGenericServiceStub {
  readonly calls: string[] = [];
  handler: (endpoint: string) => Observable<unknown> = (): Observable<unknown> =>
    of({ content: [] });

  get<T>(endpoint: string): Observable<T> {
    this.calls.push(endpoint);
    return this.handler(endpoint) as Observable<T>;
  }
}

class ChatServiceStub {
  reloadCalls = 0;
  channelHandler: (courseId: string) => Observable<CourseChannel> = (): Observable<CourseChannel> =>
    throwError(() => new Error('no channel'));
  unreadHandler: () => Observable<ChatUnreadBreakdown> = (): Observable<ChatUnreadBreakdown> =>
    of<ChatUnreadBreakdown>({ total: 0, channels: [] });

  private readonly conversationRows = signal<readonly Conversation[]>([]);
  private readonly conversationError = signal<Error | undefined>(undefined);
  readonly conversations = {
    value: this.conversationRows.asReadonly(),
    error: this.conversationError.asReadonly(),
    reload: (): void => {
      this.reloadCalls += 1;
    },
  };

  setConversations(rows: readonly Conversation[]): void {
    this.conversationRows.set(rows);
  }

  setConversationsError(error: Error | undefined): void {
    this.conversationError.set(error);
  }

  fetchCourseChannel(courseId: string): Observable<CourseChannel> {
    return this.channelHandler(courseId);
  }

  unreadBreakdown(): Observable<ChatUnreadBreakdown> {
    return this.unreadHandler();
  }
}

class AuthServiceStub {
  readonly currentUser = signal<{ id: string } | null>({ id: 'me' });
}

class TokenStoreServiceStub {
  readonly userId = signal<string | null>('me');
}

describe('ChatPanelDataService', () => {
  let service: ChatPanelDataService;
  let coursesStub: CoursesServiceStub;
  let httpStub: HttpGenericServiceStub;
  let chatStub: ChatServiceStub;
  let directory: ChatPeopleDirectory;

  beforeEach(() => {
    coursesStub = new CoursesServiceStub();
    httpStub = new HttpGenericServiceStub();
    chatStub = new ChatServiceStub();
    directory = new ChatPeopleDirectory();

    TestBed.configureTestingModule({
      providers: [
        { provide: CoursesService, useValue: coursesStub },
        { provide: HttpGenericService, useValue: httpStub },
        { provide: ChatService, useValue: chatStub },
        { provide: ChatPeopleDirectory, useValue: directory },
        { provide: AuthService, useValue: new AuthServiceStub() },
        { provide: TokenStoreService, useValue: new TokenStoreServiceStub() },
      ],
    });
    service = TestBed.inject(ChatPanelDataService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('walks idle -> loading -> ready and hydrates every signal', () => {
    httpStub.handler = (endpoint: string): Observable<unknown> =>
      endpoint.includes('role=STUDENT')
        ? of({ content: [participant('ana', 'Ana', 'STUDENT')] })
        : of({ content: [participant('profe', 'Luis', 'PROFESSOR')] });
    chatStub.channelHandler = (courseId: string): Observable<CourseChannel> =>
      of(channel(`g-${courseId}`, courseId, 12));
    chatStub.unreadHandler = (): Observable<ChatUnreadBreakdown> =>
      of(
        unreadBreakdown([
          { channelId: 'conv-1', count: 2 },
          { channelId: 'g-c-1', count: 5 },
        ]),
      );
    chatStub.setConversations([direct('conv-1', 'c-1', ['me', 'ana'])]);

    expect(service.status()).toBe('idle');

    service.load();
    expect(service.status()).toBe('loading');
    expect(coursesStub.calls).toBe(1);

    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('ready');
    expect(httpStub.calls).toEqual([
      '/course/course-cohorts/c-1/participants?role=STUDENT&page=0&size=100',
      '/course/course-cohorts/c-1/participants?role=PROFESSOR&page=0&size=100',
    ]);
    expect(chatStub.reloadCalls).toBe(1);
    expect(directory.nameOf('ana')).toBe('Ana');
    expect(directory.roleOf('profe')).toBe('PROFESSOR');
    expect(service.conversations()).toEqual([direct('conv-1', 'c-1', ['me', 'ana'])]);
    expect(service.groupChannels().get('c-1')?.id).toBe('g-c-1');
    expect(service.unread().get('conv-1')).toBe(2);
    expect(service.courses()).toEqual([{ id: 'c-1', name: 'Matemática', unread: 7 }]);
  });

  it('tolerates one roster failing and still ends ready', () => {
    httpStub.handler = (endpoint: string): Observable<unknown> =>
      endpoint.includes('role=STUDENT')
        ? throwError(() => new Error('roster down'))
        : of({ content: [participant('profe', 'Luis', 'PROFESSOR')] });
    chatStub.channelHandler = (courseId: string): Observable<CourseChannel> =>
      of(channel(`g-${courseId}`, courseId, 3));

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('ready');
    expect(httpStub.calls).toHaveLength(2);
    expect(directory.nameOf('profe')).toBe('Luis');
    expect(service.courses()).toEqual([{ id: 'c-1', name: 'Matemática', unread: 0 }]);
  });

  it('tolerates one course channel failing and keeps the rest', () => {
    chatStub.channelHandler = (courseId: string): Observable<CourseChannel> =>
      courseId === 'c-2'
        ? throwError(() => new Error('no channel'))
        : of(channel(`g-${courseId}`, courseId, 3));

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática'), cohort('c-2', 'Física')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('ready');
    expect(service.groupChannels().has('c-2')).toBe(false);
    expect(service.rowsFor('c-1', 'group')[0].memberCount).toBe(3);
    expect(service.rowsFor('c-2', 'group')[0].memberCount).toBeNull();
  });

  it('sets error when the cohorts call fails', () => {
    service.load();
    expect(service.status()).toBe('loading');

    coursesStub.cohorts$.error(new Error('cohorts down'));

    expect(service.status()).toBe('error');
  });

  it('does not request again while a load is already in flight', () => {
    service.load();
    service.load();

    expect(coursesStub.calls).toBe(1);
    expect(httpStub.calls).toEqual([]);
    expect(service.status()).toBe('loading');
  });

  it('builds the individual rows of a course from the loaded data', () => {
    chatStub.setConversations([direct('conv-1', 'c-1', ['me', 'ana'])]);

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    const rows = service.rowsFor('c-1', 'individual');

    expect(rows).toHaveLength(1);
    expect(rows[0].target).toEqual({ kind: 'direct', conversationId: 'conv-1' });
    expect(rows[0].title).toBeNull();
  });

  it('refreshUnread updates only the unread map', () => {
    chatStub.unreadHandler = (): Observable<ChatUnreadBreakdown> =>
      of(unreadBreakdown([{ channelId: 'conv-1', count: 2 }]));
    chatStub.setConversations([direct('conv-1', 'c-1', ['me', 'ana'])]);

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    const conversationsBefore = service.conversations();
    const channelsBefore = service.groupChannels();
    const reloadsBefore = chatStub.reloadCalls;

    chatStub.unreadHandler = (): Observable<ChatUnreadBreakdown> =>
      of(unreadBreakdown([{ channelId: 'conv-1', count: 9 }]));
    service.refreshUnread();

    expect(service.unread().get('conv-1')).toBe(9);
    expect(service.conversations()).toBe(conversationsBefore);
    expect(service.groupChannels()).toBe(channelsBefore);
    expect(chatStub.reloadCalls).toBe(reloadsBefore);
  });

  it('stays loading until the last parallel request finishes, then turns ready', () => {
    httpStub.handler = (): Observable<unknown> => of({ content: [] });
    chatStub.channelHandler = (courseId: string): Observable<CourseChannel> =>
      of(channel(`g-${courseId}`, courseId, 1));
    const unread$ = new Subject<ChatUnreadBreakdown>();
    chatStub.unreadHandler = (): Observable<ChatUnreadBreakdown> => unread$.asObservable();

    service.load();
    expect(service.status()).toBe('loading');

    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('loading');

    unread$.next(unreadBreakdown([{ channelId: 'conv-1', count: 1 }]));
    unread$.complete();

    expect(service.status()).toBe('ready');
  });

  it('ends ready even when the rosters, the channels and the unread call all fail', () => {
    httpStub.handler = (): Observable<unknown> => throwError(() => new Error('roster down'));
    chatStub.channelHandler = (): Observable<CourseChannel> =>
      throwError(() => new Error('no channel'));
    chatStub.unreadHandler = (): Observable<ChatUnreadBreakdown> =>
      throwError(() => new Error('unread down'));

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('ready');
    expect(service.groupChannels().size).toBe(0);
    expect(service.unread().size).toBe(0);
  });

  it('stays loading until the course channel of the last cohort finishes', () => {
    httpStub.handler = (): Observable<unknown> => of({ content: [] });
    chatStub.unreadHandler = (): Observable<ChatUnreadBreakdown> =>
      of(unreadBreakdown([{ channelId: 'conv-1', count: 1 }]));
    const channel$ = new Subject<CourseChannel>();
    chatStub.channelHandler = (): Observable<CourseChannel> => channel$.asObservable();

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('loading');

    channel$.next(channel('g-c-1', 'c-1', 1));
    channel$.complete();

    expect(service.status()).toBe('ready');
  });

  it('has the roster names ready at the moment it becomes ready', () => {
    const studentRoster$ = new Subject<{ content: CohortParticipant[] }>();
    httpStub.handler = (endpoint: string): Observable<unknown> =>
      endpoint.includes('role=STUDENT') ? studentRoster$.asObservable() : of({ content: [] });
    chatStub.channelHandler = (courseId: string): Observable<CourseChannel> =>
      of(channel(`g-${courseId}`, courseId, 1));

    service.load();
    coursesStub.cohorts$.next([cohort('c-1', 'Matemática')]);
    coursesStub.cohorts$.complete();

    expect(service.status()).toBe('loading');

    studentRoster$.next({ content: [participant('ana', 'Ana', 'STUDENT')] });
    studentRoster$.complete();

    expect(service.status()).toBe('ready');
    expect(directory.nameOf('ana')).toBe('Ana');
  });

  it('reports a failed conversations resource through conversationsFailed', () => {
    expect(service.conversationsFailed()).toBe(false);

    chatStub.setConversationsError(new Error('conversations down'));

    expect(service.conversationsFailed()).toBe(true);
  });

  it('keeps conversationsFailed false after a successful conversations resource', () => {
    chatStub.setConversations([direct('conv-1', 'c-1', ['me', 'ana'])]);
    chatStub.setConversationsError(undefined);

    expect(service.conversationsFailed()).toBe(false);
  });
});

function cohort(id: string, courseBaseName: string): MyCohortSummary {
  return {
    id,
    courseBaseName,
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2026-06-01',
  };
}

function participant(
  userId: string,
  firstName: string,
  role: 'STUDENT' | 'PROFESSOR',
): CohortParticipant {
  return { userId, firstName, role };
}

function channel(id: string, courseId: string, memberCount: number): CourseChannel {
  return {
    id,
    courseId,
    type: 'COURSE_GROUP',
    status: 'ACTIVE',
    members: Array.from({ length: memberCount }, (_, index) => ({
      userId: `member-${index}`,
      role: 'STUDENT',
    })),
  };
}

function direct(id: string, courseId: string | null, memberIds: readonly string[]): Conversation {
  return {
    id,
    kind: 'STUDENT_PAIR',
    courseId,
    access: 'OPEN',
    canWrite: true,
    archive: ARCHIVE,
    memberIds,
  };
}

function unreadBreakdown(channels: readonly ChatUnreadChannel[]): ChatUnreadBreakdown {
  return { total: channels.reduce((total, entry) => total + entry.count, 0), channels };
}
