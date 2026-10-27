import { untracked } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HttpGenericService,
  type RequestOptions,
} from '../../../../core/http/http-generic.service';
import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n, provideSwitchableI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import { ExternalInvitationsService } from '../../data-access/services/external-invitations.service';
import type {
  ExecuteActionResponse,
  NotificationCategoriesResponse,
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
  failList = false;
  categories: NotificationCategoriesResponse = { categories: [] };
  readonly gets: string[] = [];
  readonly params: RequestOptions['params'][] = [];
  readonly posts: string[] = [];

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.gets.push(endpoint);
    if (endpoint.endsWith('/unread-count')) {
      return of({ count: this.count } as T & UnreadCountResponse);
    }
    if (endpoint.endsWith('/categories')) {
      return of(this.categories as T);
    }
    this.params.push(options?.params);
    if (this.failList) {
      return throwError(() => new Error('network'));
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

  post<T>(endpoint: string): Observable<T> {
    this.posts.push(endpoint);
    if (endpoint.endsWith('/execute-action')) {
      return of({
        success: true,
        message: 'Acción ejecutada correctamente',
        executedAt: '2026-10-19T00:00:00Z',
      } as T & ExecuteActionResponse);
    }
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

function actionableNotification(id: string): UserNotification {
  return {
    ...notification(id),
    isActionable: true,
    actionLabel: 'Confirmar asistencia',
  };
}

describe('NotificationBellComponent', () => {
  let fixture: ComponentFixture<NotificationBellComponent>;
  let http: HttpStub;
  const navigated: string[] = [];
  const navigatedCommands: { commands: unknown[]; extras?: unknown }[] = [];
  let toastSpy: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
  };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    http = new HttpStub();
    navigated.length = 0;
    navigatedCommands.length = 0;
    toastSpy = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    };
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
            navigate: (commands: unknown[], extras?: unknown): Promise<boolean> => {
              navigated.push(commands[0] as string);
              navigatedCommands.push({ commands, extras });
              return Promise.resolve(true);
            },
          },
        },
        { provide: ToastService, useValue: toastSpy },
        { provide: TokenStoreService, useValue: { roles: (): string[] => [] } },
        {
          provide: ExternalInvitationsService,
          useValue: {
            pending: (): Record<string, unknown> => ({
              value: (): unknown[] => [],
              hasValue: (): boolean => true,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: (): void => undefined,
            }),
          },
        },
        provideSpanishI18n(),
      ],
    }).compileComponents();
  });

  it('shows the unread badge', async () => {
    await create();

    const badge = host().querySelector('generic-badge');
    expect(badge?.textContent).toContain('3');
  });

  it('renames the bell when the language changes', async () => {
    // Like Transloco, `t()` answers for the current language without subscribing to it.
    const switchable = (provideSwitchableI18n() as { useValue: I18nPort }).useValue;
    const port = Object.create(switchable) as I18nPort;
    port.t = (key, params): string => untracked(() => switchable.t(key, params));
    TestBed.overrideProvider(I18nPort, { useValue: port });
    await create();
    expect(host().querySelector('[aria-label^="Centro de notificaciones"]')).not.toBeNull();

    await port.setLang('en');
    fixture.detectChanges();

    expect(host().querySelector('[aria-label^="Notification center"]')).not.toBeNull();
    expect(host().querySelector('[aria-label^="Centro de notificaciones"]')).toBeNull();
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
    await clickTrigger();

    expect(panel().textContent).toContain('Sin notificaciones');
  });

  it('announces panel updates politely', async () => {
    await create();
    await clickTrigger();

    expect(panel().getAttribute('aria-live')).toBe('polite');
    expect(panel().closest('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'Notificaciones recientes',
    );
  });

  it('lists the latest notices only, with no "load more"', async () => {
    http.items = [notification('n1')];
    http.hasNext = true;
    await create();
    await clickTrigger();

    expect(panel().textContent).toContain('Nuevo desafio');
    expect(http.params.at(-1)).toEqual({ page: 0, size: 10 });
    const loadMore = [...panel().querySelectorAll('button, generic-button')].find(element =>
      element.textContent?.includes('Cargar más'),
    );
    expect(loadMore).toBeUndefined();
  });

  it('shows the header of the design with the count of new notices', async () => {
    await create();
    await clickTrigger();

    expect(panel().querySelector('.bell-eyebrow')).toBeNull();
    expect(panel().querySelector('.bell-title')?.textContent).toContain('Notificaciones');
    expect(panel().querySelector('.bell-new')?.textContent).toContain('3 nuevas');
  });

  it('closes the panel from its close button', async () => {
    await create();
    await clickTrigger();

    panel().querySelector<HTMLButtonElement>('button[aria-label="Cerrar notificaciones"]')?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(false);
  });

  it('closes the chat panel when the bell opens, and the bell when the chat opens', async () => {
    const chatPanel = TestBed.inject(ChatPanelStateService);
    chatPanel.open();
    await create();
    await clickTrigger();

    expect(chatPanel.isOpen()).toBe(false);
    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(true);

    chatPanel.open();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(false);
  });

  it('opens the chat panel on its list for a message request', async () => {
    http.items = [
      {
        ...notification('request-1'),
        title: 'Ana Gómez quiere enviarte un mensaje',
        body: 'Nuevo mensaje',
        category: 'CHAT',
        notificationType: 'CHAT_MESSAGE_REQUEST',
        targetUrl: '/chat/requests',
      },
    ];
    await create();
    const chatPanel = TestBed.inject(ChatPanelStateService);
    chatPanel.setAvailable(true);
    await clickTrigger();

    panel().querySelector<HTMLButtonElement>('.bell-item')?.click();
    fixture.detectChanges();

    expect(chatPanel.isOpen()).toBe(true);
    expect(chatPanel.pendingTarget()).toBeNull();
    expect(navigated).toEqual([]);
  });

  it('renders a market notification from title, body and target url', async () => {
    http.items = [marketNotification('market-1')];
    await create();
    await clickTrigger();

    expect(panel().textContent).toContain('Canje de prueba');
    expect(panel().textContent).toContain('Costo: 120 puntos');
  });

  it('closes the panel on Escape and returns focus to the bell', async () => {
    await create();
    await clickTrigger();
    const trigger = bellTrigger();

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.service.isPanelOpen()).toBe(false);
    expect(document.querySelector('.bell-panel')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('marks the item read and follows its target url', async () => {
    http.items = [notification('n1')];
    await create();
    await clickTrigger();

    const item = panel().querySelector('.bell-item');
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
    await clickTrigger();

    const item = panel().querySelector('.bell-item');
    if (!(item instanceof HTMLButtonElement)) {
      throw new Error('Notification item was not rendered');
    }
    item.click();
    fixture.detectChanges();

    const chatPanel = TestBed.inject(ChatPanelStateService);
    expect(chatPanel.isOpen()).toBe(true);
    expect(chatPanel.pendingTarget()).toEqual({ kind: 'direct', conversationId });
    expect(navigated).toEqual([]);
    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(false);
  });

  it('hides a chat notification when the role has no chat panel', async () => {
    http.items = [
      {
        ...notification('chat-1'),
        title: 'Mencion en el chat',
        targetUrl: '/chat/direct/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30',
      },
      notification('other'),
    ];
    await create();
    await clickTrigger();

    expect(panel().textContent).not.toContain('Mencion en el chat');
    expect(panel().textContent).toContain('Nuevo desafio');
    expect(TestBed.inject(ChatPanelStateService).isOpen()).toBe(false);
    expect(navigated).toEqual([]);
  });

  it('follows the target url the backend stored for a market notification', async () => {
    http.items = [marketNotification('market-1')];
    await create();
    await clickTrigger();

    const item = panel().querySelector('.bell-item');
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

  it('marks unread items with a dot and a screen-reader label, and read ones without', async () => {
    http.items = [notification('n1'), { ...notification('n2'), isRead: true }];
    await create();
    await clickTrigger();

    const items = [...panel().querySelectorAll('.bell-item')];
    expect(items[0]?.classList.contains('bell-item-unread')).toBe(true);
    expect(items[0]?.querySelector('.bell-dot')).not.toBeNull();
    expect(items[0]?.textContent).toContain('No leída');
    expect(items[1]?.querySelector('.bell-dot')).toBeNull();
    expect(panel().textContent).not.toContain('Leída');
  });

  it('loads the categories when the panel opens and names each item by its category', async () => {
    http.categories = {
      categories: [{ code: 'CHAT', defaultLabel: 'Chat', sortOrder: 30, total: 1, unread: 1 }],
    };
    http.items = [{ ...notification('n1'), category: 'CHAT' }];
    await create();
    await clickTrigger();

    expect(http.gets).toContain('/api/notifications/categories');
    const item = panel().querySelector('.bell-item');
    expect(item?.textContent).toContain('Mensajes');
    expect(item?.querySelector('app-notification-icon .tile')?.getAttribute('data-tone')).toBe(
      'info',
    );
  });

  it('reloads the panel with the filters picked in it', async () => {
    await create();
    await clickTrigger();

    fixture.componentInstance.applyFilters({
      categories: ['CHAT'],
      unreadOnly: true,
      from: null,
      to: null,
      q: '',
    });
    fixture.detectChanges();

    expect(http.params.at(-1)).toEqual({
      page: 0,
      size: 10,
      categories: ['CHAT'],
      unreadOnly: true,
    });
  });

  it('says nothing matches the filters and offers to clear them', async () => {
    await create();
    await clickTrigger();
    fixture.componentInstance.applyFilters({
      categories: [],
      unreadOnly: true,
      from: null,
      to: null,
      q: '',
    });
    fixture.detectChanges();

    expect(panel().textContent).toContain('No tienen notificaciones sin leer');
    expect(panel().textContent).not.toContain('Limpiar filtros');
    fixture.componentInstance.clearFilters();
    fixture.detectChanges();

    expect(http.params.at(-1)).toEqual({ page: 0, size: 10 });
  });

  it('shows a failed load as a danger callout with a retry', async () => {
    http.failList = true;
    await create();
    await clickTrigger();

    const callout = panel().querySelector('generic-callout');
    expect(callout?.textContent).toContain('No se pudieron cargar las notificaciones.');
    const listCalls = (): number =>
      http.gets.filter(endpoint => endpoint === '/api/notifications').length;
    const before = listCalls();

    http.failList = false;
    callout?.querySelector<HTMLButtonElement>('generic-button[action] button')?.click();
    fixture.detectChanges();

    expect(listCalls()).toBe(before + 1);
    expect(panel().querySelector('generic-callout')).toBeNull();
  });

  it('clamps the title and body of each item to two lines', async () => {
    http.items = [notification('n1')];
    await create();
    await clickTrigger();

    const item = panel().querySelector('.bell-item');
    expect(item?.querySelector('.bell-item-title')?.classList).toContain('bell-clamp');
    expect(item?.querySelector('.bell-item-body')?.classList).toContain('bell-clamp');
  });

  it('shows the full text over the list while the pointer is on a clamped item', async () => {
    const long = 'Completaste un desafío. Revisá tu resultado en la plataforma. '.repeat(4);
    http.items = [{ ...notification('n1'), body: long }];
    await create();
    await clickTrigger();
    const item = panel().querySelector<HTMLElement>('.bell-item');
    if (!item) throw new Error('Notification item was not rendered');
    clampText(item);

    item.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();

    const peek = panel().querySelector('.bell-peek');
    expect(peek?.getAttribute('aria-hidden')).toBe('true');
    expect(peek?.querySelector('.bell-item-body')?.classList).not.toContain('bell-clamp');
    expect(peek?.textContent).toContain(long.trim());

    item.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.detectChanges();

    expect(panel().querySelector('.bell-peek')).toBeNull();
  });

  it('shows no full card for an item whose text fits', async () => {
    http.items = [notification('n1')];
    await create();
    await clickTrigger();
    const item = panel().querySelector<HTMLElement>('.bell-item');

    item?.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();

    expect(panel().querySelector('.bell-peek')).toBeNull();
  });

  it('opens the full history from the panel', async () => {
    await create();
    await clickTrigger();

    const seeAll = [...panel().querySelectorAll('generic-button')].find(element =>
      element.textContent?.includes('Ver todo en pantalla completa'),
    );
    (seeAll as HTMLElement).click();
    fixture.detectChanges();

    expect(navigated).toEqual(['/notifications']);
    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(false);
  });

  it('opens the channel settings of the history page from the settings button', async () => {
    await create();
    await clickTrigger();

    panel()
      .querySelector<HTMLButtonElement>('button[aria-label="Configuración de canales"]')
      ?.click();
    fixture.detectChanges();

    expect(navigatedCommands[0]).toEqual({
      commands: ['/notifications'],
      extras: { queryParams: { tab: 'channels' } },
    });
    expect(TestBed.inject(NotificationsService).isPanelOpen()).toBe(false);
  });

  describe('Actionable notifications in bell', () => {
    it('renders the action button when isActionable is true', async () => {
      http.items = [actionableNotification('act-1')];
      await create();
      await clickTrigger();

      const actionBtn = panel().querySelector<HTMLElement>('.bell-item-actions generic-button');
      expect(actionBtn).toBeTruthy();
      expect(actionBtn?.textContent).toContain('Confirmar asistencia');
    });

    it('executes action on click, calls executeAction, and stops event propagation', async () => {
      http.items = [actionableNotification('act-1')];
      await create();
      await clickTrigger();

      const service = TestBed.inject(NotificationsService);
      const executeSpy = vi.spyOn(service, 'executeAction');
      const markSpy = vi.spyOn(service, 'markAsRead');

      const actionBtn = panel().querySelector<HTMLElement>('.bell-item-actions generic-button');
      actionBtn?.click();
      fixture.detectChanges();

      expect(executeSpy).toHaveBeenCalledWith('act-1');
      expect(toastSpy.success).toHaveBeenCalledWith('Acción ejecutada correctamente');
      expect(markSpy).toHaveBeenCalledWith('act-1');
      // Navigation to the notification's targetUrl should NOT have been triggered
      expect(navigated).not.toContain('/challenges/1');
    });

    it('shows spinner when notification is in executing state', async () => {
      http.items = [actionableNotification('act-1')];
      await create();
      await clickTrigger();

      const component = fixture.componentInstance;
      (
        component as unknown as { executingActionId: { set: (id: string) => void } }
      ).executingActionId.set('act-1');
      fixture.detectChanges();

      const spinner = panel().querySelector('.bell-item-actions generic-spinner');
      expect(spinner).toBeTruthy();
    });

    it('disables action button and displays executed label when action was already executed', async () => {
      http.items = [
        {
          ...actionableNotification('act-1'),
          actionExecutedAt: '2026-10-18T10:00:00Z',
        },
      ];
      await create();
      await clickTrigger();

      const actionBtn = panel().querySelector<HTMLButtonElement>(
        '.bell-item-actions generic-button button',
      );
      expect(actionBtn?.disabled).toBe(true);
      expect(panel().querySelector('.bell-item-actions generic-button')?.textContent).toContain(
        'Acción ejecutada',
      );
    });
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** The kit popover trigger, which carries the bell icon and the unread badge. */
  function bellTrigger(): HTMLButtonElement {
    const trigger = host().querySelector('generic-popover button.tpi-popover-trigger');
    if (!(trigger instanceof HTMLButtonElement)) {
      throw new Error('Bell trigger was not rendered');
    }
    return trigger;
  }

  /** The panel content, rendered by the popover in the CDK overlay outside the host. */
  function panel(): HTMLElement {
    const element = document.querySelector<HTMLElement>('.bell-panel');
    if (!element) {
      throw new Error('Bell panel is not open');
    }
    return element;
  }

  /** jsdom lays nothing out, so a clamped text is faked by a content taller than its box. */
  function clampText(item: HTMLElement): void {
    for (const text of item.querySelectorAll('.bell-clamp')) {
      Object.defineProperty(text, 'scrollHeight', { configurable: true, value: 80 });
      Object.defineProperty(text, 'clientHeight', { configurable: true, value: 40 });
    }
  }

  async function clickTrigger(): Promise<void> {
    bellTrigger().click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
});
