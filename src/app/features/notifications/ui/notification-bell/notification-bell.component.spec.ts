import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of } from 'rxjs';

import {
  HttpGenericService,
  type RequestOptions,
} from '../../../../core/http/http-generic.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import type {
  UnreadCountResponse,
  UserNotification,
  UserNotificationsPage,
} from '../../data-access/models/notification.model';
import {
  NOTIFICATION_EVENT_SOURCE_FACTORY,
  NotificationsService,
} from '../../data-access/services/notifications.service';
import { NotificationBellComponent } from './notification-bell.component';

class FakeEventSource {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  addEventListener(): void {
    return undefined;
  }
  close(): void {
    return undefined;
  }
}

class HttpStub {
  count = 3;
  items: UserNotification[] = [];
  hasNext = false;
  readonly gets: string[] = [];

  get<T>(endpoint: string, _options?: RequestOptions): Observable<T> {
    this.gets.push(endpoint);
    if (endpoint.endsWith('/unread-count')) {
      return of({ count: this.count } as T & UnreadCountResponse);
    }
    const body: UserNotificationsPage = {
      items: this.items,
      page: 0,
      size: 20,
      total: this.items.length,
      totalPages: 1,
      hasNext: this.hasNext,
    };
    return of(body as T);
  }

  patch<T>(): Observable<T> {
    return of(undefined as T);
  }

  post<T>(): Observable<T> {
    return of(undefined as T);
  }
}

function notification(id: string): UserNotification {
  return {
    id,
    userId: 'user-1',
    title: 'Nuevo desafio',
    body: 'Ya podes resolverlo',
    isRead: false,
    createdAt: '2026-09-29T12:00:00.000Z',
    targetUrl: '/challenges/1',
  };
}

function marketNotification(id: string): UserNotification {
  return {
    ...notification(id),
    title: 'Canje de prueba',
    body: 'Nuevo item en la tienda de canjes. Costo: 120 puntos.',
    targetUrl: '/courses/course-101/trades/offer-123',
  };
}

describe('NotificationBellComponent', () => {
  let fixture: ComponentFixture<NotificationBellComponent>;
  let http: HttpStub;
  const navigated: string[] = [];

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    http = new HttpStub();
    navigated.length = 0;
    await TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [
        NotificationsService,
        { provide: HttpGenericService, useValue: http },
        {
          provide: NOTIFICATION_EVENT_SOURCE_FACTORY,
          useValue: (): EventSource => new FakeEventSource() as unknown as EventSource,
        },
        {
          provide: Router,
          useValue: {
            navigateByUrl: (url: string): Promise<boolean> => {
              navigated.push(url);
              return Promise.resolve(true);
            },
          },
        },
        { provide: ToastService, useValue: { info: () => '' } },
      ],
    }).compileComponents();
  });

  it('shows the unread badge', async () => {
    await create();

    const badge = host().querySelector('generic-badge');
    expect(badge?.textContent).toContain('3');
  });

  it('hides the badge when nothing is unread', async () => {
    http.count = 0;
    await create();

    expect(host().querySelector('generic-badge')).toBeNull();
  });

  it('caps the badge label at 99+', async () => {
    http.count = 120;
    await create();

    expect(host().querySelector('generic-badge')?.textContent).toContain('99+');
  });

  it('opens an empty panel', async () => {
    await create();
    clickTrigger();

    expect(host().textContent).toContain('Sin notificaciones');
  });

  it('announces panel updates politely', async () => {
    await create();
    clickTrigger();

    expect(host().querySelector('.bell__panel')?.getAttribute('aria-live')).toBe('polite');
  });

  it('lists a notification and asks for the next page', async () => {
    http.items = [notification('n1')];
    http.hasNext = true;
    await create();
    clickTrigger();

    expect(host().textContent).toContain('Nuevo desafio');
    const loadMore = [...host().querySelectorAll('button, generic-button')].find(element =>
      element.textContent?.includes('Cargar más'),
    );
    expect(loadMore).toBeTruthy();
    (loadMore as HTMLElement).click();
    fixture.detectChanges();

    expect(http.gets.filter(endpoint => endpoint === '/api/notifications').length).toBeGreaterThan(
      1,
    );
  });

  it('renders a market notification from title, body and target url', async () => {
    http.items = [marketNotification('market-1')];
    await create();
    clickTrigger();

    expect(host().textContent).toContain('Canje de prueba');
    expect(host().textContent).toContain('Costo: 120 puntos');
  });

  it('closes the panel on Escape and returns focus to the bell', async () => {
    await create();
    clickTrigger();
    const trigger = host().querySelector('.bell__trigger');
    if (!(trigger instanceof HTMLButtonElement)) {
      throw new Error('Bell trigger was not rendered');
    }
    trigger.focus();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.service.isPanelOpen()).toBe(false);
    expect(host().querySelector('.bell__panel')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('marks the item read and follows its target url', async () => {
    http.items = [notification('n1')];
    await create();
    clickTrigger();

    const item = host().querySelector('.bell__item');
    if (!(item instanceof HTMLButtonElement)) {
      throw new Error('Notification item was not rendered');
    }
    item.click();
    fixture.detectChanges();

    expect(navigated).toEqual(['/challenges/1']);
    const service = TestBed.inject(NotificationsService);
    expect(service.notifications()[0]?.isRead).toBe(true);
    expect(service.isPanelOpen()).toBe(false);
  });

  it('opens the chat panel on the conversation instead of navigating to the full chat', async () => {
    const conversationId = '3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30';
    http.items = [{ ...notification('chat-1'), targetUrl: `/chat/direct/${conversationId}` }];
    await create();
    TestBed.inject(ChatPanelStateService).setAvailable(true);
    clickTrigger();

    const item = host().querySelector('.bell__item');
    if (!(item instanceof HTMLButtonElement)) {
      throw new Error('Notification item was not rendered');
    }
    item.click();
    fixture.detectChanges();

    const panel = TestBed.inject(ChatPanelStateService);
    expect(panel.isOpen()).toBe(true);
    expect(panel.pendingTarget()).toEqual({ kind: 'direct', conversationId });
    expect(navigated).toEqual([]);
    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(false);
  });

  it('follows a chat notification to the full chat when the role has no chat panel', async () => {
    const chatUrl = '/chat/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30';
    http.items = [{ ...notification('chat-1'), targetUrl: chatUrl }];
    await create();
    clickTrigger();

    const item = host().querySelector('.bell__item');
    if (!(item instanceof HTMLButtonElement)) {
      throw new Error('Notification item was not rendered');
    }
    item.click();
    fixture.detectChanges();

    expect(TestBed.inject(ChatPanelStateService).isOpen()).toBe(false);
    expect(navigated).toEqual([chatUrl]);
  });

  it('follows the target url the backend stored for a market notification', async () => {
    http.items = [marketNotification('market-1')];
    await create();
    clickTrigger();

    const item = host().querySelector('.bell__item');
    if (!(item instanceof HTMLButtonElement)) {
      throw new Error('Notification item was not rendered');
    }
    item.click();
    fixture.detectChanges();

    expect(navigated).toEqual(['/courses/course-101/trades/offer-123']);
    const service = TestBed.inject(NotificationsService);
    expect(service.notifications()[0]?.isRead).toBe(true);
    expect(service.isPanelOpen()).toBe(false);
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function clickTrigger(): void {
    const trigger = host().querySelector('.bell__trigger');
    if (!(trigger instanceof HTMLButtonElement)) {
      throw new Error('Bell trigger was not rendered');
    }
    trigger.click();
    fixture.detectChanges();
  }
});
