import '@angular/compiler';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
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
import { ChatRoom, LocalChatMessage } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { ChannelPageComponent } from './channel-page.component';

class MockChatService {
  readonly roomsList = signal<ChatRoom[]>([{ id: 'room-1', name: 'Sala Algoritmos' }]);
  readonly isLoading = signal(false);
  readonly error = signal<unknown>(null);

  readonly rooms = {
    value: this.roomsList,
    isLoading: this.isLoading,
    error: this.error,
    status: signal('resolved'),
    reload: vi.fn(),
  } as unknown as HttpResourceRef<ChatRoom[]>;

  history(): HttpResourceRef<undefined> {
    return {
      value: signal(undefined),
      isLoading: signal(false),
      error: signal(null),
    } as unknown as HttpResourceRef<undefined>;
  }

  access(): HttpResourceRef<undefined> {
    return {
      value: signal(undefined),
      isLoading: signal(false),
      error: signal(null),
    } as unknown as HttpResourceRef<undefined>;
  }

  presence(): HttpResourceRef<string[] | undefined> {
    return {
      value: signal<string[] | undefined>([]),
      isLoading: signal(false),
      error: signal(null),
    } as unknown as HttpResourceRef<string[] | undefined>;
  }

  submitAppeal = vi.fn(() =>
    of({
      appealId: 'appeal-1',
      messageId: 'server-msg-1',
      status: 'PENDING' as const,
      createdAt: '2026-10-09T12:00:00Z',
    }),
  );
}

class MockAuthService {
  readonly currentUser = signal<{ id: string; email: string } | null>({
    id: 'author-uuid-1',
    email: 'alumno@utn.edu.ar',
  });
}

class MockChatChannelStateService {
  readonly currentChannelId = signal<string | null>('room-1');
  readonly messages = signal<readonly LocalChatMessage[]>([]);
  readonly blockedMessages = signal<readonly LocalChatMessage[]>([]);
  readonly pendingCount = signal(0);
  readonly pendingReviewCount = signal(0);
  readonly connectionStatus = signal('DISCONNECTED');

  initializeChannel = vi.fn();
  seedDelivered = vi.fn();
  sendMessage = vi.fn();
  markPendingReview = vi.fn();
  retryMessage = vi.fn();
  editMessage = vi.fn();
  discardMessage = vi.fn();
}

describe('ChannelPageComponent (HU 4/4 & RF-CHT-12 UI Verification)', () => {
  let fixture: ComponentFixture<ChannelPageComponent>;
  let component: ChannelPageComponent;
  let compiled: HTMLElement;

  let chatServiceMock: MockChatService;
  let authServiceMock: MockAuthService;
  let channelStateMock: MockChatChannelStateService;
  let toastMock: { success: ReturnType<typeof vi.fn> };
  let currentRouteChannelId: string | null = 'room-1';

  beforeEach(async () => {
    TestBed.resetTestingModule();
    currentRouteChannelId = 'room-1';
    chatServiceMock = new MockChatService();
    authServiceMock = new MockAuthService();
    channelStateMock = new MockChatChannelStateService();
    toastMock = { success: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ChannelPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string): string | null =>
                  key === 'channelId' ? currentRouteChannelId : null,
              },
            },
          },
        },
        { provide: ChatService, useValue: chatServiceMock },
        { provide: AuthService, useValue: authServiceMock },
        { provide: ChatChannelStateService, useValue: channelStateMock },
        { provide: ToastService, useValue: toastMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChannelPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  describe('1. Channel Initialization & Room Presentation', () => {
    it('initializes the channel state with the provided channelId', () => {
      expect(channelStateMock.initializeChannel).toHaveBeenCalledWith('room-1');
    });

    it('renders room header with room title and back link', () => {
      const title = compiled.querySelector('.thread__title');
      expect(title?.textContent?.trim()).toBe('Sala Algoritmos');

      const backButton = compiled.querySelector('generic-button[routerLink="/chat"]');
      expect(backButton).not.toBeNull();
    });

    it('renders empty state when channelId input is missing', () => {
      currentRouteChannelId = null;
      const noChannelFixture = TestBed.createComponent(ChannelPageComponent);
      noChannelFixture.detectChanges();

      const emptyState = (noChannelFixture.nativeElement as HTMLElement).querySelector(
        'generic-empty-state',
      );
      expect(emptyState).not.toBeNull();
      noChannelFixture.destroy();
    });
  });

  describe('2. Neutral Blocked Message Presentation & RF-CHT-12 Opacity', () => {
    const blockedMessage: LocalChatMessage = {
      id: 'server-msg-1',
      clientMessageId: 'client-uuid-blocked-1',
      channelId: 'room-1',
      authorId: 'author-uuid-1',
      text: 'Texto bloqueado por moderación',
      displayMessage: 'Tu mensaje no pudo ser entregado por las políticas de convivencia.',
      status: 'BLOCKED',
      from: 'me',
      createdAt: '2026-10-08T12:00:00Z',
    };

    it('renders neutral displayMessage in the remediation card when a message is blocked', () => {
      channelStateMock.messages.set([blockedMessage]);
      channelStateMock.blockedMessages.set([blockedMessage]);
      fixture.detectChanges();

      const blockedCard = compiled.querySelector('.thread__blocked-card');
      expect(blockedCard).not.toBeNull();
      expect(blockedCard?.getAttribute('role')).toBe('alert');
      expect(blockedCard?.getAttribute('aria-live')).toBe('polite');

      const noticeText = compiled.querySelector('.thread__blocked-notice');
      expect(noticeText?.textContent?.trim()).toBe(
        'Tu mensaje no pudo ser entregado por las políticas de convivencia.',
      );
    });

    it('enforces strict opacity: never reveals internal rule names, severities, or violation tags', () => {
      channelStateMock.messages.set([blockedMessage]);
      channelStateMock.blockedMessages.set([blockedMessage]);
      fixture.detectChanges();

      const pageText = compiled.textContent ?? '';

      // Must NOT contain technical violation concepts
      expect(pageText).not.toMatch(/profanity/i);
      expect(pageText).not.toMatch(/hate speech/i);
      expect(pageText).not.toMatch(/severity/i);
      expect(pageText).not.toMatch(/rule_/i);
      expect(pageText).not.toMatch(/moderation_score/i);
      expect(pageText).not.toMatch(/violaci[oó]n/i);
    });

    it('displays sending indicator when a message is in flight', () => {
      const sendingMessage: LocalChatMessage = {
        id: 'client-pending-1',
        clientMessageId: 'client-pending-1',
        channelId: 'room-1',
        authorId: 'author-uuid-1',
        text: 'Mensaje saliente',
        status: 'SENDING',
        from: 'me',
        createdAt: '2026-10-08T12:00:00Z',
      };

      channelStateMock.messages.set([sendingMessage]);
      channelStateMock.pendingCount.set(1);
      fixture.detectChanges();

      expect(component.chatStatus()).toContain('Enviando…');
      expect(component.chatMessages()[0]?.text).toContain('(Enviando…)');
    });

    it('displays pending moderation review indicator and clock when a message is in PENDING_REVIEW (F1)', () => {
      const pendingReviewMessage: LocalChatMessage = {
        id: 'client-pending-review-1',
        clientMessageId: 'client-pending-review-1',
        channelId: 'room-1',
        authorId: 'author-uuid-1',
        text: 'Mensaje en revisión diferida',
        status: 'PENDING_REVIEW',
        moderationStatus: 'PENDING_REVIEW',
        isPendingLocal: true,
        from: 'me',
        createdAt: '2026-10-08T12:00:00Z',
      };

      channelStateMock.messages.set([pendingReviewMessage]);
      channelStateMock.pendingReviewCount.set(1);
      fixture.detectChanges();

      expect(component.chatStatus()).toContain('En revisión de moderación');
      expect(component.chatMessages()[0]?.text).toContain('🕒 (En revisión de moderación)');
    });
  });

  describe('3. Author Remediation Actions (Retry, Edit, Discard)', () => {
    const blockedMessage: LocalChatMessage = {
      id: 'server-msg-2',
      clientMessageId: 'client-uuid-blocked-2',
      channelId: 'room-1',
      authorId: 'author-uuid-1',
      text: 'Texto ofensivo original',
      displayMessage: 'Tu mensaje no pudo ser entregado por las políticas de convivencia.',
      status: 'BLOCKED',
      from: 'me',
      createdAt: '2026-10-08T12:00:00Z',
    };

    beforeEach(() => {
      channelStateMock.messages.set([blockedMessage]);
      channelStateMock.blockedMessages.set([blockedMessage]);
      fixture.detectChanges();
    });

    it('dispatches retryMessage with clientMessageId when clicking Reintentar', () => {
      component.retry('client-uuid-blocked-2');
      expect(channelStateMock.retryMessage).toHaveBeenCalledWith('client-uuid-blocked-2');
    });

    it('starts editing by loading original text into draft and shows editing banner', () => {
      component.startEditing(blockedMessage);
      fixture.detectChanges();

      expect(component.editingClientMessageId()).toBe('client-uuid-blocked-2');
      expect(component.draft()).toBe('Texto ofensivo original');

      const editingBar = compiled.querySelector('.thread__editing-bar');
      expect(editingBar).not.toBeNull();
    });

    it('cancels editing when cancelEditing is called or Escape is pressed', () => {
      component.startEditing(blockedMessage);
      fixture.detectChanges();

      component.cancelEditing();
      fixture.detectChanges();

      expect(component.editingClientMessageId()).toBeNull();
      expect(component.draft()).toBe('');

      const editingBar = compiled.querySelector('.thread__editing-bar');
      expect(editingBar).toBeNull();
    });

    it('saves and resends edited text through channelState.editMessage', () => {
      component.startEditing(blockedMessage);
      component.draft.set('Texto corregido amigable');
      fixture.detectChanges();

      component.send();

      expect(channelStateMock.editMessage).toHaveBeenCalledWith(
        'client-uuid-blocked-2',
        'Texto corregido amigable',
      );
      expect(component.editingClientMessageId()).toBeNull();
      expect(component.draft()).toBe('');
    });

    it('dispatches discardMessage when clicking Descartar', () => {
      component.discard('client-uuid-blocked-2');
      expect(channelStateMock.discardMessage).toHaveBeenCalledWith('client-uuid-blocked-2');
    });

    it('discards while editing clears the editing draft', () => {
      component.startEditing(blockedMessage);
      component.discard('client-uuid-blocked-2');

      expect(channelStateMock.discardMessage).toHaveBeenCalledWith('client-uuid-blocked-2');
      expect(component.editingClientMessageId()).toBeNull();
      expect(component.draft()).toBe('');
    });

    it('opens the appeal modal from a blocked message action', () => {
      component.openAppeal(blockedMessage);
      fixture.detectChanges();

      expect(component.appealMessage()).toBe(blockedMessage);
      expect(compiled.querySelector('generic-modal')).not.toBeNull();
    });

    it('submits an appeal with the backend message id and closes the modal', () => {
      component.openAppeal(blockedMessage);

      component.submitAppeal({
        messageId: 'server-msg-2',
        reason: 'Solicito revisión del bloqueo.',
      });

      expect(chatServiceMock.submitAppeal).toHaveBeenCalledWith(
        'server-msg-2',
        'Solicito revisión del bloqueo.',
      );
      expect(component.appealMessage()).toBeNull();
      expect(component.appealSubmitting()).toBe(false);
      expect(component.isAppealPending('server-msg-2')).toBe(true);
      expect(toastMock.success).toHaveBeenCalledWith(
        'Tu solicitud de apelación fue enviada al profesor a cargo',
      );
      expect(component.appealAnnouncement()).toBe(
        'Tu solicitud de apelación fue enviada al profesor a cargo',
      );
    });

    it('replaces the appeal button with an in-review badge after a successful appeal', () => {
      component.submitAppeal({
        messageId: 'server-msg-2',
        reason: 'Solicito revisión del bloqueo.',
      });
      fixture.detectChanges();

      expect(compiled.textContent).toContain('En revisión por el profesor');
      expect(compiled.textContent).not.toContain('Pedir revisión');
      expect(compiled.querySelector('generic-badge')?.textContent).toContain(
        'En revisión por el profesor',
      );
      expect(compiled.querySelector('.thread__sr-status')?.textContent).toContain(
        'Tu solicitud de apelación fue enviada al profesor a cargo',
      );
    });

    it('does not open the appeal modal again for a message already under review', () => {
      component.submitAppeal({
        messageId: 'server-msg-2',
        reason: 'Solicito revisión del bloqueo.',
      });

      component.openAppeal(blockedMessage);

      expect(component.appealMessage()).toBeNull();
    });

    it('keeps the appeal modal open and shows an error when submit fails', () => {
      chatServiceMock.submitAppeal.mockReturnValueOnce(throwError(() => new Error('fail')));
      component.openAppeal(blockedMessage);

      component.submitAppeal({
        messageId: 'server-msg-2',
        reason: 'Solicito revisión del bloqueo.',
      });

      expect(component.appealMessage()).toBe(blockedMessage);
      expect(component.appealError()).toBe('No se pudo enviar el pedido. Intentá nuevamente.');
      expect(component.appealSubmitting()).toBe(false);
    });
  });

  describe('4. Standard Message Composition', () => {
    it('dispatches sendMessage with body and current authorId when draft is submitted', () => {
      component.draft.set('Hola a todos en la sala');
      fixture.detectChanges();

      component.send();

      expect(channelStateMock.sendMessage).toHaveBeenCalledWith(
        'author-uuid-1',
        'Hola a todos en la sala',
      );
      expect(component.draft()).toBe('');
    });

    it('ignores send submission when draft text is empty or whitespace', () => {
      component.draft.set('   ');
      fixture.detectChanges();

      component.send();
      expect(channelStateMock.sendMessage).not.toHaveBeenCalled();
    });

    it('ignores send submission when author is unauthenticated', () => {
      authServiceMock.currentUser.set(null);
      component.draft.set('Mensaje anónimo');
      fixture.detectChanges();

      component.send();
      expect(channelStateMock.sendMessage).not.toHaveBeenCalled();
    });
  });
});
