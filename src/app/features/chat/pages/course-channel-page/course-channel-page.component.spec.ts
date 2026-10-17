import '@angular/compiler';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChatChannelStateService } from '../../data-access/chat-channel-state.service';
import { ChatStompService } from '../../data-access/chat-stomp.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ChannelMessagePage,
  ChannelMuteState,
  Conversation,
  CourseChannel,
} from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { CourseChannelPageComponent } from './course-channel-page.component';

class MockChatService {
  readonly channelValue = signal<CourseChannel | undefined>({
    id: 'channel-1',
    courseId: 'course-1',
    type: 'COURSE_GROUP',
    status: 'ACTIVE',
    members: [
      { userId: 'teacher-1', role: 'PROFESSOR' },
      { userId: 'student-1', role: 'STUDENT' },
    ],
  });

  readonly historyValue = signal<ChannelMessagePage | undefined>({
    messages: [
      {
        id: 'm-1',
        authorId: 'teacher-1',
        authorRole: 'PROFESSOR',
        content: 'Buenas tardes',
        createdAt: '2026-10-09T12:00:00Z',
      },
    ],
    nextCursor: null,
  });

  readonly reload = vi.fn();

  readonly conversationRows = signal<readonly Conversation[]>([]);
  readonly conversations = { value: this.conversationRows.asReadonly() };
  readonly mutedCalls: { channelId: string; muted: boolean }[] = [];
  muteHandler: (channelId: string, muted: boolean) => Observable<ChannelMuteState> = (
    channelId,
    muted,
  ): Observable<ChannelMuteState> => of({ channelId, muted });

  setMuted(channelId: string, muted: boolean): Observable<ChannelMuteState> {
    this.mutedCalls.push({ channelId, muted });
    return this.muteHandler(channelId, muted);
  }

  courseChannel(): HttpResourceRef<CourseChannel | undefined> {
    return {
      value: this.channelValue,
      isLoading: signal(false),
      error: signal(null),
      reload: this.reload,
    } as unknown as HttpResourceRef<CourseChannel | undefined>;
  }

  history(): HttpResourceRef<ChannelMessagePage | undefined> {
    return {
      value: this.historyValue,
      isLoading: signal(false),
      error: signal(null),
      reload: this.reload,
    } as unknown as HttpResourceRef<ChannelMessagePage | undefined>;
  }
}

class MockAuthService {
  readonly currentUser = signal<{ id: string; role: string } | null>({
    id: 'student-1',
    role: 'STUDENT',
  });
}

class MockChatChannelStateService {
  readonly messages = signal<readonly never[]>([]);
  readonly pendingCount = signal(0);

  initializeChannel = vi.fn();
  seedDelivered = vi.fn();
  sendMessage = vi.fn();
}

class MockToastService {
  readonly error = vi.fn();
}

class MockChatStompService {
  readonly errors = new Subject<string>();

  subscribe<T>(destination: string): Observable<T> {
    if (destination === '/user/queue/errors') {
      return this.errors.asObservable() as unknown as Observable<T>;
    }
    return of();
  }
}

describe('CourseChannelPageComponent', () => {
  let fixture: ComponentFixture<CourseChannelPageComponent>;
  let chatService: MockChatService;
  let channelState: MockChatChannelStateService;
  let stomp: MockChatStompService;
  let toast: MockToastService;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    chatService = new MockChatService();
    channelState = new MockChatChannelStateService();
    stomp = new MockChatStompService();
    toast = new MockToastService();

    await TestBed.configureTestingModule({
      imports: [CourseChannelPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string): string | null => (key === 'courseId' ? 'course-1' : null),
              },
            },
          },
        },
        { provide: ChatService, useValue: chatService },
        { provide: AuthService, useValue: new MockAuthService() },
        { provide: ChatChannelStateService, useValue: channelState },
        { provide: ChatStompService, useValue: stomp },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseChannelPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  function muteButton(): HTMLButtonElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'app-chat-mute-toggle button.chat-mute',
    );
  }

  it('initializes the shared channel state with the resolved channel id', () => {
    expect(channelState.initializeChannel).toHaveBeenCalledWith('channel-1');
  });

  it('seeds the shared state with the REST history', () => {
    expect(channelState.seedDelivered).toHaveBeenCalledWith(expect.any(Array), 'student-1');
  });

  it('renders the course channel view for an active course', () => {
    const view = (fixture.nativeElement as HTMLElement).querySelector('app-course-channel-view');
    expect(view).not.toBeNull();
  });

  it('hides the channel from a student while the course is a draft', () => {
    chatService.channelValue.set({
      id: 'channel-1',
      courseId: 'course-1',
      type: 'COURSE_GROUP',
      status: 'DRAFT',
      members: [{ userId: 'student-1', role: 'STUDENT' }],
    });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-course-channel-view')).toBeNull();
    expect(element.querySelector('generic-empty-state')).not.toBeNull();
  });

  it('flips the channel to read-only when the broker reports ROOM_CLOSED', () => {
    stomp.errors.next('422 ROOM_CLOSED');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector<HTMLInputElement>('.channel__composer input')?.disabled).toBe(
      true,
    );
    expect(element.textContent).toContain('Solo lectura');
  });

  it('shows the mute control with the stored state of the group channel', () => {
    chatService.conversationRows.set([
      {
        id: 'channel-1',
        kind: 'GROUP',
        courseId: 'course-1',
        access: 'OPEN',
        canWrite: true,
        archive: {
          archiveEffect: 'NONE',
          aiInteractionsPreserved: false,
          pendingModerationKept: false,
        },
        memberIds: ['student-1'],
        muted: true,
      },
    ]);
    fixture.detectChanges();

    expect(muteButton()?.getAttribute('aria-pressed')).toBe('true');
  });

  it('silences the group channel and shows it without reloading the channel', () => {
    muteButton()?.click();
    fixture.detectChanges();

    expect(chatService.mutedCalls).toEqual([{ channelId: 'channel-1', muted: true }]);
    expect(muteButton()?.getAttribute('aria-pressed')).toBe('true');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-chat-mute-toggle [role="status"]')
        ?.textContent,
    ).toContain('Chat silenciado');
  });

  it('tells the person when the change fails and puts the control back', () => {
    const inFlight = new Subject<ChannelMuteState>();
    chatService.muteHandler = (): Observable<ChannelMuteState> => inFlight.asObservable();

    muteButton()?.click();
    fixture.detectChanges();
    expect(muteButton()?.getAttribute('aria-pressed')).toBe('true');

    inFlight.error(new Error('nope'));
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo cambiar el silencio del chat. Intentá de nuevo.',
    );
    expect(muteButton()?.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows a send error for any other broker rejection', () => {
    stomp.errors.next('429 RATE_LIMITED');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No se pudo enviar el mensaje.',
    );
  });
});
