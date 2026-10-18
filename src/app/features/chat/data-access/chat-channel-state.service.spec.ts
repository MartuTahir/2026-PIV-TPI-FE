import '@angular/compiler';
import { DestroyRef, Injector } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageBlockedFeedback, SendStompChatMessagePayload } from './chat.models';
import { ChatChannelStateService, CHAT_FEEDBACK_DESTINATION } from './chat-channel-state.service';
import { ChatStompService } from './chat-stomp.service';

class MockChatStompService {
  readonly status = {
    set: vi.fn(),
  };

  readonly sentMessages: { destination: string; payload: unknown }[] = [];
  private readonly streams = new Map<string, Subject<unknown>>();

  connect = vi.fn();
  disconnect = vi.fn();

  subscribe<T>(destination: string): Observable<T> {
    if (!this.streams.has(destination)) {
      this.streams.set(destination, new Subject<unknown>());
    }
    return this.streams.get(destination)!.asObservable() as Observable<T>;
  }

  send(destination: string, payload: unknown): void {
    this.sentMessages.push({ destination, payload });
  }

  emitToDestination<T>(destination: string, data: T): void {
    if (!this.streams.has(destination)) {
      this.streams.set(destination, new Subject<unknown>());
    }
    this.streams.get(destination)!.next(data);
  }
}

describe('ChatChannelStateService (HU 4/4 & RF-CHT-12 Correlation)', () => {
  let service: ChatChannelStateService;
  let stompMock: MockChatStompService;

  beforeEach(() => {
    stompMock = new MockChatStompService();
    const injector = Injector.create({
      providers: [
        ChatChannelStateService,
        { provide: ChatStompService, useValue: stompMock },
        { provide: DestroyRef, useValue: { onDestroy: vi.fn() } },
      ],
    });
    service = injector.get(ChatChannelStateService);
  });

  describe('Channel Initialization & Private Queue Subscription', () => {
    it('initializes channel and subscribes to /user/queue/chat-feedback', () => {
      service.initializeChannel('channel-101');

      expect(service.currentChannelId()).toBe('channel-101');
      expect(stompMock.connect).toHaveBeenCalled();
    });
  });

  describe('Optimistic Message Sending & STOMP Dispatch', () => {
    it('appends optimistic message with SENDING status and unique clientMessageId', () => {
      service.initializeChannel('channel-101');

      const correlationId = service.sendMessage('user-99', 'Hola a todos');

      expect(correlationId).toBeDefined();
      expect(typeof correlationId).toBe('string');

      const messages = service.messages();
      expect(messages.length).toBe(1);

      const msg = messages[0];
      expect(msg.clientMessageId).toBe(correlationId);
      expect(msg.text).toBe('Hola a todos');
      expect(msg.status).toBe('SENDING');
      expect(msg.from).toBe('me');
      expect(msg.channelId).toBe('channel-101');
      expect(msg.authorId).toBe('user-99');
      expect(service.pendingCount()).toBe(1);

      // Verify STOMP frame dispatched
      expect(stompMock.sentMessages.length).toBe(1);
      const dispatched = stompMock.sentMessages[0];
      expect(dispatched.destination).toBe('/app/channels/channel-101/send');

      const payload = dispatched.payload as SendStompChatMessagePayload;
      expect(payload.clientMessageId).toBe(correlationId);
      expect(payload.content).toBe('Hola a todos');
      expect(payload).not.toHaveProperty('authorId');
      expect(payload).not.toHaveProperty('client_message_id');
      expect(payload).not.toHaveProperty('mentions');
    });

    it('sends the people a message mentions and sends them again on a retry (HU3/16)', () => {
      service.initializeChannel('channel-101');

      const correlationId = service.sendMessage('user-99', '@Bruno Pérez mirá', ['u-bruno']);
      service.retryMessage(correlationId);

      const [first, retried] = stompMock.sentMessages.map(
        sent => sent.payload as SendStompChatMessagePayload,
      );
      expect(first.mentions).toEqual(['u-bruno']);
      expect(retried.mentions).toEqual(['u-bruno']);
    });

    it('throws error when attempting to send without active channel', () => {
      expect(() => service.sendMessage('user-1', 'Test')).toThrow(
        'Cannot send message: No active channel initialized.',
      );
    });

    it('throws error when message body is empty', () => {
      service.initializeChannel('channel-101');
      expect(() => service.sendMessage('user-1', '   ')).toThrow('Cannot send empty message.');
    });
  });

  describe('Correlation of Blocked Feedback (HU 4/4)', () => {
    it('correlates incoming MessageBlockedFeedbackDto and transitions optimistic message to BLOCKED', () => {
      service.initializeChannel('channel-101');
      const correlationId = service.sendMessage('user-99', 'Texto inapropiado');

      expect(service.messages()[0].status).toBe('SENDING');

      // Incoming feedback event matching client_message_id
      const feedbackDto: MessageBlockedFeedback = {
        messageId: 'backend-msg-555',
        channelId: 'channel-101',
        clientMessageId: correlationId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Tu mensaje no pudo ser entregado por las políticas de convivencia.',
        timestamp: '2026-10-08T12:00:00Z',
      };

      stompMock.emitToDestination(CHAT_FEEDBACK_DESTINATION, feedbackDto);

      const messages = service.messages();
      expect(messages.length).toBe(1);

      const blockedMsg = messages[0];
      expect(blockedMsg.id).toBe('backend-msg-555');
      expect(blockedMsg.status).toBe('BLOCKED');
      expect(blockedMsg.displayMessage).toBe(
        'Tu mensaje no pudo ser entregado por las políticas de convivencia.',
      );
      expect(blockedMsg.blockedAt).toBe('2026-10-08T12:00:00Z');
      expect(blockedMsg.clientMessageId).toBe(correlationId);

      // Verify computed properties
      expect(service.hasBlockedMessages()).toBe(true);
      expect(service.blockedMessages().length).toBe(1);
      expect(service.pendingCount()).toBe(0);

      // Verify banner signal
      expect(service.latestBlockedFeedback()).toEqual({
        messageId: 'backend-msg-555',
        channelId: 'channel-101',
        clientMessageId: correlationId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Tu mensaje no pudo ser entregado por las políticas de convivencia.',
        timestamp: '2026-10-08T12:00:00Z',
      });
    });

    it('gracefully handles unmatched feedback without mutating other messages', () => {
      service.initializeChannel('channel-101');
      service.sendMessage('user-99', 'Mensaje válido');

      const unmatchedDto: MessageBlockedFeedback = {
        messageId: 'backend-msg-999',
        clientMessageId: 'unmatched-uuid-888',
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Mensaje no entregado.',
        timestamp: '2026-10-08T12:05:00Z',
      };

      stompMock.emitToDestination(CHAT_FEEDBACK_DESTINATION, unmatchedDto);

      // Original message should remain SENDING
      expect(service.messages()[0].status).toBe('SENDING');
      expect(service.hasBlockedMessages()).toBe(false);
      expect(service.latestBlockedFeedback()).toBeNull();
    });

    it('falls back to matching message_id if client_message_id is not provided', () => {
      service.initializeChannel('channel-101');
      const correlationId = service.sendMessage('user-99', 'Mensaje sospechoso');

      const fallbackDto: MessageBlockedFeedback = {
        messageId: correlationId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Tu mensaje fue retenido.',
        timestamp: '2026-10-08T12:10:00Z',
      };

      stompMock.emitToDestination(CHAT_FEEDBACK_DESTINATION, fallbackDto);

      expect(service.messages()[0].status).toBe('BLOCKED');
      expect(service.messages()[0].displayMessage).toBe('Tu mensaje fue retenido.');
    });
  });

  describe('Author Remediation Actions (Retry, Edit, Discard)', () => {
    it('retries a blocked message by generating a new clientMessageId and resending over STOMP', () => {
      service.initializeChannel('channel-101');
      const initialId = service.sendMessage('user-99', 'Texto bloqueado');

      stompMock.emitToDestination(CHAT_FEEDBACK_DESTINATION, {
        messageId: 'msg-1',
        clientMessageId: initialId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Bloqueado por convivencia.',
        timestamp: '2026-10-08T12:00:00Z',
      });

      expect(service.messages()[0].status).toBe('BLOCKED');

      // User retries
      const newCorrelationId = service.retryMessage(initialId);

      expect(newCorrelationId).toBeDefined();
      expect(newCorrelationId).not.toBe(initialId);

      const retriedMsg = service.messages()[0];
      expect(retriedMsg.status).toBe('SENDING');
      expect(retriedMsg.clientMessageId).toBe(newCorrelationId);
      expect(retriedMsg.displayMessage).toBeUndefined();

      // Verify second STOMP dispatch
      expect(stompMock.sentMessages.length).toBe(2);
      const retryDispatch = stompMock.sentMessages[1].payload as SendStompChatMessagePayload;
      expect(stompMock.sentMessages[1].destination).toBe('/app/channels/channel-101/send');
      expect(retryDispatch.clientMessageId).toBe(newCorrelationId);
      expect(retryDispatch.content).toBe('Texto bloqueado');
    });

    it('edits a blocked message body, resets status to SENDING, and re-dispatches', () => {
      service.initializeChannel('channel-101');
      const initialId = service.sendMessage('user-99', 'Texto con error');

      stompMock.emitToDestination(CHAT_FEEDBACK_DESTINATION, {
        messageId: 'msg-1',
        clientMessageId: initialId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Bloqueado.',
        timestamp: '2026-10-08T12:00:00Z',
      });

      const newId = service.editMessage(initialId, 'Texto corregido y educado');

      expect(newId).toBeDefined();
      const editedMsg = service.messages()[0];
      expect(editedMsg.text).toBe('Texto corregido y educado');
      expect(editedMsg.status).toBe('SENDING');
      expect(editedMsg.clientMessageId).toBe(newId);

      expect(stompMock.sentMessages.length).toBe(2);
      const editDispatch = stompMock.sentMessages[1].payload as SendStompChatMessagePayload;
      expect(editDispatch.content).toBe('Texto corregido y educado');
    });

    it('discards a blocked message removing it from the local messages list', () => {
      service.initializeChannel('channel-101');
      const initialId = service.sendMessage('user-99', 'Texto a descartar');

      stompMock.emitToDestination(CHAT_FEEDBACK_DESTINATION, {
        messageId: 'msg-1',
        clientMessageId: initialId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'Bloqueado.',
        timestamp: '2026-10-08T12:00:00Z',
      });

      expect(service.messages().length).toBe(1);
      expect(service.latestBlockedFeedback()).not.toBeNull();

      service.discardMessage(initialId);

      expect(service.messages().length).toBe(0);
      expect(service.latestBlockedFeedback()).toBeNull();
      expect(service.hasBlockedMessages()).toBe(false);
    });
  });

  describe('Delivery Confirmation & Public Broadcasts', () => {
    it('marks a pending message DELIVERED when matching public broadcast arrives', () => {
      service.initializeChannel('channel-101');
      const myId = service.sendMessage('user-99', 'Mensaje exitoso');

      expect(service.messages()[0].status).toBe('SENDING');

      // Public broadcast arrives reflecting the sent message
      stompMock.emitToDestination('/topic/channels/channel-101', {
        messageId: 'server-id-1',
        channelId: 'channel-101',
        authorId: 'user-99',
        body: 'Mensaje exitoso',
        createdAt: '2026-10-08T12:00:00Z',
      });

      expect(service.messages()[0].status).toBe('DELIVERED');
      expect(service.messages()[0].id).toBe('server-id-1');
      expect(service.messages()[0].clientMessageId).toBe(myId);
    });

    it('appends incoming message from other authors as DELIVERED with from: them', () => {
      service.initializeChannel('channel-101');

      stompMock.emitToDestination('/topic/channels/channel-101', {
        messageId: 'server-id-2',
        channelId: 'channel-101',
        authorId: 'other-user',
        body: 'Hola compañero',
        createdAt: '2026-10-08T12:00:00Z',
      });

      const messages = service.messages();
      expect(messages.length).toBe(1);
      expect(messages[0].from).toBe('them');
      expect(messages[0].authorId).toBe('other-user');
      expect(messages[0].text).toBe('Hola compañero');
      expect(messages[0].status).toBe('DELIVERED');
    });
  });

  describe('Asynchronous Moderation Review (F1 & F2)', () => {
    it('marks a SENDING message as PENDING_REVIEW and tracks pendingReviewCount', () => {
      service.initializeChannel('channel-101');
      const correlationId = service.sendMessage('user-99', 'Texto para revisión');

      expect(service.pendingCount()).toBe(1);
      expect(service.pendingReviewCount()).toBe(0);

      const updated = service.markPendingReview(correlationId);
      expect(updated).toBe(true);

      const msg = service.messages()[0];
      expect(msg.status).toBe('PENDING_REVIEW');
      expect(msg.moderationStatus).toBe('PENDING_REVIEW');
      expect(msg.isPendingLocal).toBe(true);
      expect(service.pendingCount()).toBe(0);
      expect(service.pendingReviewCount()).toBe(1);
    });

    it('resolves PENDING_REVIEW to DELIVERED when approved broadcast arrives', () => {
      service.initializeChannel('channel-101');
      const correlationId = service.sendMessage('user-99', 'Texto aprobado');
      service.markPendingReview(correlationId);

      expect(service.messages()[0].status).toBe('PENDING_REVIEW');

      // Deferred live broadcast arrives on public topic
      stompMock.emitToDestination('/topic/channels/channel-101', {
        messageId: 'resolved-msg-1',
        channelId: 'channel-101',
        authorId: 'user-99',
        body: 'Texto aprobado',
        createdAt: '2026-10-08T12:05:00Z',
      });

      const resolved = service.messages()[0];
      expect(resolved.status).toBe('DELIVERED');
      expect(resolved.moderationStatus).toBe('ALLOWED');
      expect(resolved.isPendingLocal).toBe(false);
      expect(resolved.id).toBe('resolved-msg-1');
      expect(service.pendingReviewCount()).toBe(0);
    });

    it('resolves PENDING_REVIEW to BLOCKED when private feedback arrives', () => {
      service.initializeChannel('channel-101');
      const correlationId = service.sendMessage('user-99', 'Texto infractor diferido');
      service.markPendingReview(correlationId);

      // Private feedback arrives on /user/queue/chat-feedback
      stompMock.emitToDestination('/user/queue/chat-feedback', {
        messageId: 'blocked-msg-1',
        channelId: 'channel-101',
        clientMessageId: correlationId,
        deliveryStatus: 'BLOCKED',
        displayMessage: 'El mensaje no fue enviado porque incumple las normas.',
        timestamp: '2026-10-08T12:10:00Z',
      });

      const blocked = service.messages()[0];
      expect(blocked.status).toBe('BLOCKED');
      expect(blocked.moderationStatus).toBe('BLOCKED');
      expect(blocked.isPendingLocal).toBe(false);
      expect(blocked.id).toBe('blocked-msg-1');
      expect(blocked.displayMessage).toBe('El mensaje no fue enviado porque incumple las normas.');
      expect(service.pendingReviewCount()).toBe(0);
    });
  });
});
