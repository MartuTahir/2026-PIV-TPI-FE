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
import { ToastService } from '../../../../core/services/toast.service';
import { ChatChannelStateService } from '../../data-access/chat-channel-state.service';
import { ChatStompService } from '../../data-access/chat-stomp.service';
import { ChannelMessagePage, ChannelMuteState, Conversation } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { DirectConversationPageComponent } from './direct-conversation-page.component';

const ROOM_ID = 'conv-1';

function room(muted: boolean): Conversation {
  return {
    id: ROOM_ID,
    kind: 'STUDENT_TEACHER',
    courseId: 'course-1',
    access: 'OPEN',
    canWrite: true,
    archive: {
      archiveEffect: 'NONE',
      aiInteractionsPreserved: false,
      pendingModerationKept: false,
    },
    memberIds: ['student-1', 'teacher-1'],
    muted,
  };
}

class MockChatService {
  readonly accessValue = signal<Conversation | undefined>(room(false));
  readonly historyValue = signal<ChannelMessagePage | undefined>({
    messages: [],
    nextCursor: null,
  });
  readonly conversationRows = signal<readonly Conversation[]>([]);
  readonly conversations = { value: this.conversationRows.asReadonly() };
  readonly mutedCalls: { channelId: string; muted: boolean }[] = [];
  readonly reload = vi.fn();
  muteHandler: (channelId: string, muted: boolean) => Observable<ChannelMuteState> = (
    channelId,
    muted,
  ): Observable<ChannelMuteState> => of({ channelId, muted });

  access(): HttpResourceRef<Conversation | undefined> {
    return {
      value: this.accessValue,
      isLoading: signal(false),
      error: signal(null),
      reload: this.reload,
    } as unknown as HttpResourceRef<Conversation | undefined>;
  }

  history(): HttpResourceRef<ChannelMessagePage | undefined> {
    return {
      value: this.historyValue,
      isLoading: signal(false),
      error: signal(null),
      reload: this.reload,
    } as unknown as HttpResourceRef<ChannelMessagePage | undefined>;
  }

  setMuted(channelId: string, muted: boolean): Observable<ChannelMuteState> {
    this.mutedCalls.push({ channelId, muted });
    return this.muteHandler(channelId, muted);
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

class MockChatStompService {
  subscribe<T>(): Observable<T> {
    return of();
  }
}

class MockToastService {
  readonly error = vi.fn();
}

describe('DirectConversationPageComponent', () => {
  let fixture: ComponentFixture<DirectConversationPageComponent>;
  let chatService: MockChatService;
  let toast: MockToastService;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    chatService = new MockChatService();
    toast = new MockToastService();

    await TestBed.configureTestingModule({
      imports: [DirectConversationPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string): string | null => (key === 'conversationId' ? ROOM_ID : null),
              },
            },
            paramMap: of({
              get: (key: string): string | null => (key === 'conversationId' ? ROOM_ID : null),
            }),
          },
        },
        { provide: ChatService, useValue: chatService },
        { provide: AuthService, useValue: new MockAuthService() },
        { provide: ChatChannelStateService, useValue: new MockChatChannelStateService() },
        { provide: ChatStompService, useValue: new MockChatStompService() },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DirectConversationPageComponent);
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

  it('shows the mute control with the state the access answer carries', () => {
    chatService.accessValue.set(room(true));
    fixture.detectChanges();

    expect(muteButton()?.getAttribute('aria-pressed')).toBe('true');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-chat-mute-toggle [role="status"]')
        ?.textContent,
    ).toContain('Chat silenciado');
  });

  it('silences the conversation and shows it without reloading anything', () => {
    muteButton()?.click();
    fixture.detectChanges();

    expect(chatService.mutedCalls).toEqual([{ channelId: ROOM_ID, muted: true }]);
    expect(muteButton()?.getAttribute('aria-pressed')).toBe('true');
    expect(chatService.reload).not.toHaveBeenCalled();
  });

  it('asks for the alerts back when the room is already silenced', () => {
    chatService.accessValue.set(room(true));
    fixture.detectChanges();

    muteButton()?.click();
    fixture.detectChanges();

    expect(chatService.mutedCalls).toEqual([{ channelId: ROOM_ID, muted: false }]);
    expect(muteButton()?.getAttribute('aria-pressed')).toBe('false');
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
});
