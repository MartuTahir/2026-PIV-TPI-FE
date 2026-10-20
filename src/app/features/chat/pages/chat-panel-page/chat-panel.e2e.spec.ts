import '@angular/compiler';
import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { Observable, Subject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by the test runner
}

import { AuthService } from '../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { Role } from '../../../../core/models/auth.model';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import type { CohortParticipant } from '../../../courses/data-access/cohort-groups.models';
import type { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import type {
  ChannelMuteState,
  ChatUnreadBreakdown,
  Conversation,
  ConversationOffer,
  CourseChannel,
  OpenConversationRequest,
} from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { ChatMuteService } from '../../data-access/chat-mute.service';
import { ChatPanelStateService } from '../../data-access/chat-panel-state.service';
import { ChatUnreadPollingService } from '../../data-access/chat-unread-polling.service';
import { CourseChannelPageComponent } from '../course-channel-page/course-channel-page.component';
import { DirectConversationPageComponent } from '../direct-conversation-page/direct-conversation-page.component';
import { ChatPanelPageComponent } from './chat-panel-page.component';

/**
 * End-to-end flow of the floating chat panel for a student, in jsdom: the real state, data and
 * polling services and the real panel components talk to each other; only the network edge
 * (courses, chat and the http client) and the two hosted conversation pages are replaced.
 */

const ARCHIVE = {
  archiveEffect: 'NONE',
  aiInteractionsPreserved: false,
  pendingModerationKept: false,
} as const;

@Component({
  selector: 'app-direct-conversation-page',
  standalone: true,
  template: '<p class="stub-direct">{{ conversationId() }}</p>',
})
class DirectConversationPageStub {
  readonly conversationId = input<string | undefined>();
}

@Component({
  selector: 'app-course-channel-page',
  standalone: true,
  template: '<p class="stub-course" [attr.data-message]="focusMessageId()">{{ courseId() }}</p>',
})
class CourseChannelPageStub {
  readonly courseId = input<string | undefined>();
  readonly focusMessageId = input<string | null>(null);
}

class CoursesServiceStub {
  readonly cohorts$ = new Subject<MyCohortSummary[]>();

  getMyCohorts(): Observable<MyCohortSummary[]> {
    return this.cohorts$.asObservable();
  }
}

class HttpGenericServiceStub {
  get<T>(endpoint: string): Observable<T> {
    const content: CohortParticipant[] = endpoint.includes('role=STUDENT')
      ? [
          { userId: 'ana', firstName: 'Ana', role: 'STUDENT' },
          { userId: 'bruno', firstName: 'Bruno', role: 'STUDENT' },
        ]
      : [{ userId: 'profe', firstName: 'Luis', role: 'PROFESSOR' }];
    return of({ content }) as Observable<T>;
  }
}

class ChatServiceStub {
  unread: ChatUnreadBreakdown = { total: 3, channels: [{ channelId: 'conv-1', count: 3 }] };
  readonly markReadCalls: string[] = [];
  readonly muteCalls: { channelId: string; muted: boolean }[] = [];
  readonly openRequests: OpenConversationRequest[] = [];

  private readonly rows = signal<readonly Conversation[]>([
    conversation('conv-1', 'c-1', ['me', 'ana']),
  ]);
  readonly conversations = {
    value: this.rows.asReadonly(),
    error: signal<Error | undefined>(undefined).asReadonly(),
    isLoading: signal(false).asReadonly(),
    reload: (): void => undefined,
  };

  fetchCourseChannel(courseId: string): Observable<CourseChannel> {
    return of({
      id: `g-${courseId}`,
      courseId,
      type: 'COURSE_GROUP',
      status: 'ACTIVE',
      members: [{ userId: 'ana', role: 'STUDENT' }],
    });
  }

  unreadBreakdown(): Observable<ChatUnreadBreakdown> {
    return of(this.unread);
  }

  setRows(rows: readonly Conversation[]): void {
    this.rows.set(rows);
  }

  setMuted(channelId: string, muted: boolean): Observable<ChannelMuteState> {
    this.muteCalls.push({ channelId, muted });
    return of({ channelId, muted });
  }

  markRead(channelId: string): Observable<unknown> {
    this.markReadCalls.push(channelId);
    this.unread = { total: 0, channels: [] };
    return of({});
  }

  directory(): Observable<ConversationOffer[]> {
    return of([
      { kind: 'STUDENT_PAIR', courseId: 'c-1', peerId: 'ana', access: 'OPEN' },
      { kind: 'STUDENT_PAIR', courseId: 'c-1', peerId: 'bruno', access: 'OPEN' },
    ]);
  }

  openConversation(request: OpenConversationRequest): Observable<Conversation> {
    this.openRequests.push(request);
    return of(conversation('conv-9', 'c-1', ['me', 'bruno']));
  }
}

function conversation(
  id: string,
  courseId: string | null,
  memberIds: readonly string[],
  muted = false,
): Conversation {
  return {
    id,
    kind: 'STUDENT_PAIR',
    courseId,
    access: 'OPEN',
    canWrite: true,
    archive: ARCHIVE,
    memberIds,
    muted,
  };
}

describe('Chat panel (student, end to end)', () => {
  let fixture: ComponentFixture<ChatPanelPageComponent>;
  let element: HTMLElement;
  let state: ChatPanelStateService;
  let polling: ChatUnreadPollingService;
  let courses: CoursesServiceStub;
  let chat: ChatServiceStub;

  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  /** Opens the panel and lets the cohorts arrive, as the backend would. */
  const openAndLoad = async (): Promise<void> => {
    state.open();
    await settle();
    courses.cohorts$.next([
      {
        id: 'c-1',
        courseBaseName: 'Matemática',
        status: 'ACTIVE',
        startDate: '2026-01-01',
        endDate: '2026-06-01',
      },
    ]);
    courses.cohorts$.complete();
    await settle();
  };

  const rows = (): HTMLButtonElement[] =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('.conv-item'));

  beforeEach(async () => {
    TestBed.resetTestingModule();
    courses = new CoursesServiceStub();
    chat = new ChatServiceStub();
    await TestBed.configureTestingModule({
      imports: [ChatPanelPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CoursesService, useValue: courses },
        { provide: HttpGenericService, useClass: HttpGenericServiceStub },
        { provide: ChatService, useValue: chat },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'me' }) } },
        {
          provide: TokenStoreService,
          useValue: { userId: signal('me'), roles: signal<readonly Role[]>(['STUDENT']) },
        },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    })
      .overrideComponent(ChatPanelPageComponent, {
        remove: { imports: [DirectConversationPageComponent, CourseChannelPageComponent] },
        add: { imports: [DirectConversationPageStub, CourseChannelPageStub] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ChatPanelPageComponent);
    element = fixture.nativeElement as HTMLElement;
    state = TestBed.inject(ChatPanelStateService);
    // Mounted without the topbar, which is what marks the panel available for the role.
    state.setAvailable(true);
    polling = TestBed.inject(ChatUnreadPollingService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('loads the course, lists the conversation with its unread count and badges the total', async () => {
    await openAndLoad();

    expect(element.textContent).toContain('Matemática');
    expect(rows()).toHaveLength(2);
    const ana = rows().find(row => row.textContent?.includes('Ana'));
    expect(ana?.textContent).toContain('3');
    expect(element.textContent).toContain('Bruno');
    expect(element.textContent).not.toContain('Luis');
    expect(TestBed.inject(ChatPanelStateService).tab()).toBe('individual');
    expect(polling.total()).toBe(3);
  });

  it('opens a conversation, marks it read and clears the badge', async () => {
    await openAndLoad();

    rows()[0].click();
    await settle();

    expect(element.querySelector('.stub-direct')?.textContent).toContain('conv-1');
    expect(chat.markReadCalls).toEqual(['conv-1']);
    expect(polling.total()).toBe(0);
  });

  it('names a silenced conversation in the list and follows a change without reloading', async () => {
    chat.setRows([conversation('conv-1', 'c-1', ['me', 'ana'], true)]);
    await openAndLoad();

    expect(rows()[0].textContent).toContain('Silenciado');

    TestBed.inject(ChatMuteService).setMuted('conv-1', false).subscribe();
    await settle();

    expect(chat.muteCalls).toEqual([{ channelId: 'conv-1', muted: false }]);
    expect(rows()[0].textContent).not.toContain('Silenciado');
  });

  it('goes back to the list from the conversation', async () => {
    await openAndLoad();
    rows()[0].click();
    await settle();

    element.querySelector<HTMLButtonElement>('.panel-back')?.click();
    await settle();

    expect(state.view()).toBe('list');
    expect(rows()).toHaveLength(2);
  });

  it('finds a classmate with no chat yet and opens a new conversation with them', async () => {
    await openAndLoad();

    state.setQuery('bruno');
    await settle();
    const result = element.querySelector<HTMLButtonElement>('.search-item');
    expect(result?.textContent).toContain('Bruno');

    result?.click();
    await settle();

    expect(chat.openRequests).toHaveLength(1);
    expect(state.target()).toEqual({ kind: 'direct', conversationId: 'conv-9' });
    expect(element.querySelector('.stub-direct')?.textContent).toContain('conv-9');
  });

  it('opens the existing conversation instead of creating another one', async () => {
    await openAndLoad();

    state.setQuery('ana');
    await settle();
    element.querySelector<HTMLButtonElement>('.search-item')?.click();
    await settle();

    expect(chat.openRequests).toHaveLength(0);
    expect(state.target()).toEqual({ kind: 'direct', conversationId: 'conv-1' });
  });

  it('opens the group room of the course from the group tab', async () => {
    await openAndLoad();

    state.selectTab('group');
    await settle();
    rows()[0].click();
    await settle();

    expect(element.querySelector('.stub-course')?.textContent).toContain('c-1');
    expect(chat.markReadCalls).toEqual(['g-c-1']);
  });

  it('lands on the conversation a notification points at', async () => {
    state.openFromUrl('/chat/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30');
    await settle();
    expect(state.pendingTarget()).not.toBeNull();

    courses.cohorts$.next([
      {
        id: 'c-1',
        courseBaseName: 'Matemática',
        status: 'ACTIVE',
        startDate: '2026-01-01',
        endDate: '2026-06-01',
      },
    ]);
    courses.cohorts$.complete();
    await settle();

    // The id of the notification is not a known conversation, so the panel reloads once and
    // then falls back to the list instead of staying stuck.
    expect(state.view()).toBe('list');
  });

  describe('accessibility', () => {
    const CONTROLS =
      'button, a[href], input, select, textarea, [role="tab"], [role="option"], [role="button"]';

    const nameOf = (control: Element): string => {
      const doc = control.ownerDocument;
      const labelledBy = (control.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .map(id => doc.getElementById(id)?.textContent ?? '')
        .join(' ');
      const label = control.id
        ? (doc.querySelector(`label[for="${control.id}"]`)?.textContent ?? '')
        : '';
      return [
        labelledBy,
        control.getAttribute('aria-label'),
        label,
        control.textContent,
        control.getAttribute('title'),
        control.getAttribute('placeholder'),
      ]
        .join(' ')
        .trim();
    };

    /** Visible controls of the panel (not inside an aria-hidden subtree) that have no name. */
    const unnamedControls = (): string[] =>
      Array.from(element.querySelectorAll(CONTROLS))
        .filter(control => control.closest('[aria-hidden="true"]') === null)
        .filter(control => nameOf(control) === '')
        .map(control => control.outerHTML.slice(0, 120));

    it('gives every control of the list view an accessible name', async () => {
      await openAndLoad();

      expect(element.querySelectorAll(CONTROLS).length).toBeGreaterThan(3);
      expect(unnamedControls()).toEqual([]);
    });

    it('gives every control of the search view an accessible name', async () => {
      await openAndLoad();
      state.setQuery('a');
      await settle();

      expect(element.querySelectorAll('.search-item').length).toBeGreaterThan(0);
      expect(unnamedControls()).toEqual([]);
    });

    it('gives every control of the conversation view an accessible name', async () => {
      await openAndLoad();
      rows()[0].click();
      await settle();

      expect(element.querySelector('.panel-back')).not.toBeNull();
      expect(unnamedControls()).toEqual([]);
    });

    it('exposes the tabs as a tablist with one selected tab and its panel', async () => {
      await openAndLoad();

      const tablist = element.querySelector('[role="tablist"]');
      const tabs = Array.from(element.querySelectorAll('[role="tab"]'));
      expect(tablist).not.toBeNull();
      expect(tabs).toHaveLength(2);
      expect(tabs.filter(tab => tab.getAttribute('aria-selected') === 'true')).toHaveLength(1);

      const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true')!;
      const panel = element.querySelector(`#${selected.getAttribute('aria-controls')}`);
      expect(panel?.getAttribute('role')).toBe('tabpanel');
      expect(panel?.getAttribute('aria-labelledby')).toBe(selected.id);
    });

    it('never forces a custom tab order', async () => {
      await openAndLoad();
      rows()[0].click();
      await settle();

      const positive = Array.from(element.querySelectorAll('[tabindex]')).filter(
        node => Number(node.getAttribute('tabindex')) > 0,
      );
      expect(positive).toEqual([]);
    });

    it('hides the decorative avatars and icons from assistive technology', async () => {
      await openAndLoad();

      const avatars = Array.from(element.querySelectorAll('.conv-item generic-avatar'));
      expect(avatars.length).toBeGreaterThan(0);
      expect(avatars.every(avatar => avatar.getAttribute('aria-hidden') === 'true')).toBe(true);
    });

    it('says the unread count in words, not only with a badge', async () => {
      await openAndLoad();

      expect(rows()[0].querySelector('.conv-unread-text')?.textContent?.trim()).toBe('3 sin leer');
    });

    it('announces how many people the search found', async () => {
      await openAndLoad();
      state.setQuery('bruno');
      await settle();

      const live = element.querySelector('.search-count[aria-live="polite"]');
      expect(live?.textContent).toContain('Resultados: 1');
    });

    it('keeps one page heading and a back button that names where it goes', async () => {
      await openAndLoad();
      rows()[0].click();
      await settle();

      expect(element.querySelectorAll('h2')).toHaveLength(1);
      expect(element.querySelector('.panel-back')?.getAttribute('aria-label')).toBe(
        'Volver a la lista',
      );
    });
  });
});
