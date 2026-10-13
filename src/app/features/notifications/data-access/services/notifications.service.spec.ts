import { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import {
  HttpGenericService,
  type RequestOptions,
} from '../../../../core/http/http-generic.service';
import { ToastService } from '../../../../core/services/toast.service';
import type {
  UnreadCountResponse,
  UserNotification,
  UserNotificationsPage,
} from '../models/notification.model';
import {
  NOTIFICATION_EVENT_SOURCE_FACTORY,
  NotificationsService,
  type NotificationEventSourceFactory,
} from './notifications.service';

interface RecordedCall {
  method: 'GET' | 'PATCH' | 'POST';
  endpoint: string;
  body?: unknown;
  options?: RequestOptions;
}

class FakeEventSource {
  static last: FakeEventSource | null = null;
  closed = false;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  private readonly listeners = new Map<string, EventListener[]>();

  constructor(
    readonly url: string,
    readonly withCredentials: boolean,
  ) {
    FakeEventSource.last = this;
  }

  addEventListener(type: string, listener: EventListener): void {
    const current = this.listeners.get(type) ?? [];
    current.push(listener);
    this.listeners.set(type, current);
  }

  close(): void {
    this.closed = true;
  }

  emit(type: string, data: string): void {
    const event = new MessageEvent(type, { data });
    if (type === 'message') {
      this.onmessage?.(event);
      return;
    }
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

class HttpStub {
  readonly calls: RecordedCall[] = [];
  failPatch = false;
  failPost = false;
  pages = new Map<number, UserNotificationsPage>();
  unread: UnreadCountResponse = { count: 2 };

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'GET', endpoint, options });
    if (endpoint.endsWith('/unread-count')) {
      return of(this.unread as T);
    }
    const page = pageOf(options);
    const body = this.pages.get(page);
    if (!body) {
      return throwError(() => new Error('missing page'));
    }
    return of(body as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'PATCH', endpoint, body, options });
    if (this.failPatch) {
      return throwError(() => new Error('patch failed'));
    }
    return of(undefined as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.calls.push({ method: 'POST', endpoint, body, options });
    if (this.failPost) {
      return throwError(() => new Error('post failed'));
    }
    return of(undefined as T);
  }
}

function pageOf(options?: RequestOptions): number {
  const params = options?.params;
  if (!params || params instanceof HttpParams) {
    return 0;
  }
  return Number(params['page']);
}

function notification(id: string, isRead = false): UserNotification {
  return {
    id,
    userId: 'user-1',
    title: `Titulo ${id}`,
    body: `Cuerpo ${id}`,
    isRead,
    createdAt: '2026-09-29T12:00:00.000Z',
    targetUrl: '/courses',
  };
}

function page(
  pageNumber: number,
  items: UserNotification[],
  hasNext: boolean,
): UserNotificationsPage {
  return {
    items,
    page: pageNumber,
    size: 10,
    total: items.length,
    totalPages: hasNext ? pageNumber + 2 : pageNumber + 1,
    hasNext,
  };
}

describe('NotificationsService', () => {
  let service: NotificationsService;
  let http: HttpStub;
  let router: { url: string };
  let toast: { info: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    http = new HttpStub();
    router = { url: '/dashboard' };
    toast = { info: vi.fn() };
    FakeEventSource.last = null;
    const factory: NotificationEventSourceFactory = (url, withCredentials) =>
      new FakeEventSource(url, withCredentials) as unknown as EventSource;

    TestBed.configureTestingModule({
      providers: [
        NotificationsService,
        { provide: HttpGenericService, useValue: http },
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: toast },
        { provide: NOTIFICATION_EVENT_SOURCE_FACTORY, useValue: factory },
      ],
    });
    service = TestBed.inject(NotificationsService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores the unread count without opting out of case conversion', () => {
    service.fetchUnreadCount();

    expect(service.unreadCount()).toBe(2);
    const call = http.calls[0];
    expect(call?.endpoint).toBe('/api/notifications/unread-count');
    expect(call?.options?.context).toBeUndefined();
  });

  it('renders 99+ once the unread count passes 99', () => {
    http.unread = { count: 120 };
    service.fetchUnreadCount();

    expect(service.badgeLabel()).toBe('99+');
  });

  it('replaces the list on page 0 and appends later pages', () => {
    http.pages.set(0, page(0, [notification('a')], true));
    http.pages.set(1, page(1, [notification('b')], false));

    service.fetchNotifications(0, 10);
    expect(service.notifications().map(item => item.id)).toEqual(['a']);
    expect(service.hasMore()).toBe(true);
    expect(service.currentPage()).toBe(0);
    expect(service.isLoading()).toBe(false);

    service.fetchNotifications(1, 10);
    expect(service.notifications().map(item => item.id)).toEqual(['a', 'b']);
    expect(service.hasMore()).toBe(false);

    const listCall = http.calls.find(call => call.endpoint === '/api/notifications');
    expect(listCall?.options?.context).toBeUndefined();
  });

  it('filters blocked chat notifications from history pages', () => {
    http.pages.set(
      0,
      page(
        0,
        [
          { ...notification('blocked'), targetUrl: '/chat/room-1', moderationStatus: 'BLOCKED' },
          { ...notification('allowed'), targetUrl: '/chat/room-1' },
        ],
        false,
      ),
    );

    service.fetchNotifications(0, 10);

    expect(service.notifications().map(item => item.id)).toEqual(['allowed']);
  });

  it('marks one notification read before the server answers and reverts on failure', () => {
    http.pages.set(0, page(0, [notification('a')], false));
    service.fetchNotifications(0, 10);
    http.unread = { count: 1 };
    service.fetchUnreadCount();
    http.failPatch = true;

    service.markAsRead('a');

    expect(service.notifications()[0]?.isRead).toBe(false);
    expect(service.unreadCount()).toBe(1);
    const patch = http.calls.find(call => call.method === 'PATCH');
    expect(patch?.endpoint).toBe('/api/notifications/a/read');
    expect(patch?.options?.context).toBeUndefined();
  });

  it('keeps the optimistic read when the server accepts it', () => {
    http.pages.set(0, page(0, [notification('a')], false));
    service.fetchNotifications(0, 10);
    http.unread = { count: 4 };
    service.fetchUnreadCount();

    service.markAsRead('a');

    expect(service.notifications()[0]?.isRead).toBe(true);
    expect(service.unreadCount()).toBe(3);
  });

  it('marks every notification read and reverts the whole list on failure', () => {
    http.pages.set(0, page(0, [notification('a'), notification('b')], false));
    service.fetchNotifications(0, 10);
    http.unread = { count: 2 };
    service.fetchUnreadCount();
    http.failPost = true;

    service.markAllAsRead();

    expect(service.notifications().every(item => item.isRead)).toBe(false);
    expect(service.unreadCount()).toBe(2);
    const post = http.calls.find(call => call.method === 'POST');
    expect(post?.endpoint).toBe('/api/notifications/read-all');
    expect(post?.options?.context).toBeUndefined();
  });

  it('opens one credentialed stream and ignores keep-alive comments', () => {
    const first = service.connectStream();
    const second = service.connectStream();

    expect(first).toBe(second);
    expect(FakeEventSource.last?.url).toBe('/api/notifications/stream');
    expect(FakeEventSource.last?.withCredentials).toBe(true);

    FakeEventSource.last?.emit('message', ': keep-alive');
    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);
  });

  it('reads a snake_case stream event as camelCase', () => {
    service.connectStream();
    FakeEventSource.last?.emit(
      'NOTIFICATION_RECEIVED',
      JSON.stringify({
        type: 'NOTIFICATION_RECEIVED',
        occurred_at: '2026-09-29T12:00:00.000Z',
        unread_count: 4,
        notification: {
          id: 'live-wire',
          user_id: 'user-1',
          title: 'Aviso',
          body: 'Llegó',
          is_read: false,
          created_at: '2026-09-29T12:00:00.000Z',
          target_url: '/chat/room-1',
        },
      }),
    );

    const received = service.notifications()[0];
    expect(service.unreadCount()).toBe(4);
    expect(received?.id).toBe('live-wire');
    expect(received?.userId).toBe('user-1');
    expect(received?.isRead).toBe(false);
    expect(received?.createdAt).toBe('2026-09-29T12:00:00.000Z');
    expect(received?.targetUrl).toBe('/chat/room-1');
  });

  it('prepends a received notification and updates the unread count', () => {
    service.connectStream();
    const incoming = notification('live');
    FakeEventSource.last?.emit(
      'NOTIFICATION_RECEIVED',
      JSON.stringify({
        type: 'NOTIFICATION_RECEIVED',
        occurredAt: '2026-09-29T12:00:00.000Z',
        unreadCount: 5,
        notification: incoming,
      }),
    );

    expect(service.unreadCount()).toBe(5);
    expect(service.notifications()[0]?.id).toBe('live');
  });

  it('ignores blocked chat notifications from the stream', () => {
    service.connectStream();
    FakeEventSource.last?.emit(
      'NOTIFICATION_RECEIVED',
      JSON.stringify({
        type: 'NOTIFICATION_RECEIVED',
        occurred_at: '2026-09-29T12:00:00.000Z',
        unread_count: 7,
        notification: {
          id: 'blocked-live',
          user_id: 'user-1',
          title: 'Alumno: Ana Paz te envió un mensaje',
          body: 'No debería mostrarse',
          is_read: false,
          created_at: '2026-09-29T12:00:00.000Z',
          target_url: '/chat/room-1',
          delivery_status: 'BLOCKED',
        },
      }),
    );

    expect(service.unreadCount()).toBe(7);
    expect(service.notifications()).toEqual([]);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('marks an active focused chat notification read without showing a toast', () => {
    router.url = '/chat/channel-101';
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    service.connectStream();
    const incoming: UserNotification = {
      ...notification('chat-live'),
      targetUrl: '/chat/channel-101',
    };

    FakeEventSource.last?.emit(
      'NOTIFICATION_RECEIVED',
      JSON.stringify({
        type: 'NOTIFICATION_RECEIVED',
        occurredAt: '2026-09-29T12:00:00.000Z',
        unreadCount: 1,
        notification: incoming,
      }),
    );

    expect(toast.info).not.toHaveBeenCalled();
    expect(service.unreadCount()).toBe(0);
    expect(service.notifications()[0]?.isRead).toBe(true);
    expect(http.calls.some(call => call.endpoint === '/api/notifications/chat-live/read')).toBe(
      true,
    );
  });

  it('shows a toast for chat notifications outside the active focused room', () => {
    router.url = '/chat/other-channel';
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    service.connectStream();
    const incoming: UserNotification = {
      ...notification('chat-live'),
      title: 'Nuevo mensaje',
      body: 'Te escribieron en la sala',
      targetUrl: '/chat/channel-101',
    };

    FakeEventSource.last?.emit(
      'NOTIFICATION_RECEIVED',
      JSON.stringify({
        type: 'NOTIFICATION_RECEIVED',
        occurredAt: '2026-09-29T12:00:00.000Z',
        unreadCount: 1,
        notification: incoming,
      }),
    );

    expect(toast.info).toHaveBeenCalledWith('Nuevo mensaje', 'Te escribieron en la sala');
    expect(service.unreadCount()).toBe(1);
    expect(http.calls.some(call => call.method === 'PATCH')).toBe(false);
  });

  it('normalizes legacy chat toast titles', () => {
    router.url = '/chat/other-channel';
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    service.connectStream();
    const incoming: UserNotification = {
      ...notification('chat-live'),
      title: 'Alumno: Ana Paz te envió un mensaje',
      body: 'Te escribieron en la sala',
      targetUrl: '/chat/channel-101',
    };

    FakeEventSource.last?.emit(
      'NOTIFICATION_RECEIVED',
      JSON.stringify({
        type: 'NOTIFICATION_RECEIVED',
        occurredAt: '2026-09-29T12:00:00.000Z',
        unreadCount: 1,
        notification: incoming,
      }),
    );

    expect(toast.info).toHaveBeenCalledWith(
      'Ana Paz te envió un mensaje',
      'Te escribieron en la sala',
    );
  });

  it('closes the stream', () => {
    service.connectStream();
    service.disconnectStream();

    expect(FakeEventSource.last?.closed).toBe(true);
    const reconnected = service.connectStream();
    expect(reconnected).not.toBeNull();
    expect(FakeEventSource.last?.closed).toBe(false);
  });

  it('keeps the stream open while another subscriber remains', () => {
    service.connectStream();
    service.connectStream();
    const opened = FakeEventSource.last;
    if (!opened) {
      throw new Error('Stream was not opened');
    }

    service.disconnectStream();

    expect(FakeEventSource.last).toBe(opened);
    expect(opened.closed).toBe(false);

    service.disconnectStream();
    expect(opened.closed).toBe(true);
  });

  it('applies a read that arrives from another tab', async () => {
    http.pages.set(0, page(0, [notification('a')], false));
    service.fetchNotifications(0, 10);
    http.unread = { count: 3 };
    service.fetchUnreadCount();

    const remote = new BroadcastChannel('notifications_channel');
    try {
      remote.postMessage({ type: 'NOTIFICATION_READ', notificationId: 'a' });

      await vi.waitFor(() => {
        expect(service.notifications()[0]?.isRead).toBe(true);
        expect(service.unreadCount()).toBe(2);
      });
    } finally {
      remote.close();
    }
  });
});
