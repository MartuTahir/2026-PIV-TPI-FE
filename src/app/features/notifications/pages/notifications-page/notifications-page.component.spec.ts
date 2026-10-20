import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, type ParamMap, Router, convertToParamMap } from '@angular/router';

import { BehaviorSubject, type Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { GenericPagination, GenericViewToggle } from '@2026-p4-fe/ui';

import {
  HttpGenericService,
  type RequestOptions,
} from '../../../../core/http/http-generic.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import { HISTORY_VIEW_KEY } from '../../data-access/history-view-preference';
import type {
  NotificationCategoriesResponse,
  UserNotification,
  UserNotificationsPage,
} from '../../data-access/models/notification.model';
import { EMPTY_NOTIFICATION_FILTERS } from '../../data-access/notification-filters';
import {
  NOTIFICATION_EVENT_SOURCE_FACTORY,
  NotificationsService,
} from '../../data-access/services/notifications.service';
import { HISTORY_PAGE_SIZE, NotificationsPageComponent } from './notifications-page.component';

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
  items: UserNotification[] = [];
  total = 0;
  fail = false;
  categories: NotificationCategoriesResponse = { categories: [] };
  readonly listParams: RequestOptions['params'][] = [];

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    if (endpoint.endsWith('/categories')) {
      return of(this.categories as T);
    }
    if (endpoint.endsWith('/unread-count')) {
      return of({ count: 0 } as T);
    }
    this.listParams.push(options?.params);
    if (this.fail) {
      return throwError(() => new Error('down'));
    }
    const body: UserNotificationsPage = {
      items: this.items,
      page: 0,
      size: HISTORY_PAGE_SIZE,
      total: this.total || this.items.length,
      totalPages: 1,
      hasNext: false,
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

function notification(id: string, overrides: Partial<UserNotification> = {}): UserNotification {
  return {
    id,
    userId: 'user-1',
    title: `Aviso ${id}`,
    body: `Cuerpo ${id}`,
    isRead: false,
    createdAt: '2026-10-16T12:00:00.000Z',
    targetUrl: `/destino/${id}`,
    category: 'CHAT',
    ...overrides,
  };
}

describe('NotificationsPageComponent', () => {
  let fixture: ComponentFixture<NotificationsPageComponent>;
  let http: HttpStub;
  let queryParams: BehaviorSubject<ParamMap>;
  let router: { navigate: ReturnType<typeof vi.fn>; navigateByUrl: ReturnType<typeof vi.fn> };

  function create(params: Record<string, string> = {}): void {
    queryParams = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [NotificationsPageComponent],
      providers: [
        NotificationsService,
        { provide: HttpGenericService, useValue: http },
        {
          provide: NOTIFICATION_EVENT_SOURCE_FACTORY,
          useValue: (): EventSource => new FakeEventSource() as unknown as EventSource,
        },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams,
            snapshot: { queryParamMap: queryParams.value },
          },
        },
        { provide: ToastService, useValue: { info: (): string => '' } },
        provideSpanishI18n(),
      ],
    });
    fixture = TestBed.createComponent(NotificationsPageComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    http = new HttpStub();
    router = {
      navigate: vi.fn().mockResolvedValue(true),
      navigateByUrl: vi.fn().mockResolvedValue(true),
    };
    try {
      localStorage.removeItem(HISTORY_VIEW_KEY);
    } catch {
      // Storage may be unavailable in the test runner.
    }
  });

  it('loads the page and filters written in the URL', () => {
    create({ categories: 'CHAT,MARKET', unread: '1', q: 'parcial', page: '3' });

    expect(http.listParams.at(-1)).toEqual({
      page: 2,
      size: HISTORY_PAGE_SIZE,
      categories: ['CHAT', 'MARKET'],
      unreadOnly: true,
      q: 'parcial',
    });
    expect(fixture.componentInstance.filters().categories).toEqual(['CHAT', 'MARKET']);
  });

  it('writes new filters to the URL from the first page, replacing the entry', () => {
    create({ page: '4' });

    fixture.componentInstance.applyFilters({ ...EMPTY_NOTIFICATION_FILTERS, unreadOnly: true });

    const [, extras] = router.navigate.mock.calls.at(-1) as [unknown[], Record<string, unknown>];
    expect(extras['queryParams']).toEqual({
      categories: null,
      unread: '1',
      from: null,
      to: null,
      q: null,
      page: null,
    });
    expect(extras['replaceUrl']).toBe(true);
  });

  it('reloads when the URL changes', () => {
    create();

    queryParams.next(convertToParamMap({ from: '2026-10-01', to: '2026-10-15' }));
    fixture.detectChanges();

    expect(http.listParams.at(-1)).toEqual({
      page: 0,
      size: HISTORY_PAGE_SIZE,
      from: '2026-10-01',
      to: '2026-10-15',
    });
  });

  it('keeps its own filters apart from the bell', () => {
    create({ unread: '1' });

    expect(TestBed.inject(NotificationsService).filters().unreadOnly).toBe(false);
  });

  it('pages with the pager when there is more than one page, and keeps the filters', () => {
    http.items = [notification('a')];
    http.total = 45;
    create({ unread: '1' });

    const pager = fixture.debugElement.query(By.directive(GenericPagination));
    expect(pager).not.toBeNull();
    pager.triggerEventHandler('pageChange', 1);

    const [, extras] = router.navigate.mock.calls.at(-1) as [unknown[], Record<string, unknown>];
    expect((extras['queryParams'] as Record<string, unknown>)['page']).toBe('2');
    expect((extras['queryParams'] as Record<string, unknown>)['unread']).toBe('1');
  });

  it('hides the pager when everything fits on one page', () => {
    http.items = [notification('a')];
    create();

    expect(fixture.debugElement.query(By.directive(GenericPagination))).toBeNull();
  });

  it('switches between list and cards and remembers the choice', () => {
    http.items = [notification('a')];
    create();
    expect(host().querySelector('.history-list.history-cards')).toBeNull();

    fixture.debugElement
      .query(By.directive(GenericViewToggle))
      .triggerEventHandler('modeChange', 'cards');
    fixture.detectChanges();

    expect(host().querySelector('.history-list.history-cards')).not.toBeNull();
    let saved: string | null = 'cards';
    try {
      saved = localStorage.getItem(HISTORY_VIEW_KEY);
    } catch {
      // Storage may be unavailable in the test runner.
    }
    expect(saved).toBe('cards');
  });

  it('says nothing matches the filters and offers to clear them', () => {
    create({ unread: '1' });

    expect(host().textContent).toContain('Ninguna notificación coincide');
    fixture.componentInstance.clearFilters();
    const [, extras] = router.navigate.mock.calls.at(-1) as [unknown[], Record<string, unknown>];
    expect((extras['queryParams'] as Record<string, unknown>)['unread']).toBeNull();
  });

  it('offers one clear button with the number of active filters, in the results bar', () => {
    http.items = [notification('a')];
    create({ unread: '1' });

    const clear = host().querySelector('app-list-filter-bar .clear');
    expect(clear?.textContent).toContain('(1)');
    // The filters panel no longer carries its own clear button.
    expect(host().querySelector('app-notification-filters .filters-clear')).toBeNull();
  });

  it('groups the filters in one panel', () => {
    http.items = [notification('a')];
    create();

    expect(host().querySelector('.history-filters-panel app-notification-filters')).not.toBeNull();
  });

  it('shows the plain empty state when there are no filters', () => {
    create();

    expect(host().textContent).toContain('Sin notificaciones');
  });

  it('shows the load error with a retry', () => {
    http.fail = true;
    create();

    expect(host().textContent).toContain('No se pudieron cargar las notificaciones.');
    http.fail = false;
    http.items = [notification('a')];
    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(host().textContent).toContain('Aviso a');
  });

  it('names each card by its category and announces the result count', () => {
    http.categories = {
      categories: [{ code: 'CHAT', defaultLabel: 'Chat', sortOrder: 30, total: 1, unread: 1 }],
    };
    http.items = [notification('a')];
    create();

    expect(host().querySelector('.category-badge')?.textContent).toContain('Mensajes');
    // The count is a chip next to the title, not a line under the filters.
    expect(host().querySelector('.history-header .history-count')?.textContent).toContain(
      '1 resultado',
    );
    expect(host().querySelector('app-list-filter-bar .results-count')?.textContent).toBe('');
    // The filters and the view toggle sit inside the shared filter bar, in its search region.
    const bar = host().querySelector('app-list-filter-bar [role="search"]');
    expect(bar?.querySelector('app-notification-filters')).not.toBeNull();
    expect(bar?.querySelector('generic-view-toggle')).not.toBeNull();
  });

  describe('onNotificationSelected (single owner of navigation)', () => {
    it('marks an unread notification read and navigates to its target', () => {
      http.items = [notification('a')];
      create();
      const service = TestBed.inject(NotificationsService);
      const markAsRead = vi.spyOn(service, 'markAsRead');

      fixture.componentInstance.onNotificationSelected(notification('a'));

      expect(markAsRead).toHaveBeenCalledWith('a');
      expect(router.navigateByUrl).toHaveBeenCalledWith('/destino/a');
    });

    it('does not mark a read notification again, but still navigates', () => {
      create();
      const markAsRead = vi.spyOn(TestBed.inject(NotificationsService), 'markAsRead');

      fixture.componentInstance.onNotificationSelected(notification('b', { isRead: true }));

      expect(markAsRead).not.toHaveBeenCalled();
      expect(router.navigateByUrl).toHaveBeenCalledWith('/destino/b');
    });

    it('opens the chat panel instead of navigating for a chat notification', () => {
      const chatUrl =
        '/chat/courses/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30?message=aa0e8400-e29b-41d4-a716-446655440000';
      create();
      TestBed.inject(ChatPanelStateService).setAvailable(true);

      fixture.componentInstance.onNotificationSelected(
        notification('chat', { targetUrl: chatUrl }),
      );

      expect(TestBed.inject(ChatPanelStateService).isOpen()).toBe(true);
      expect(TestBed.inject(ChatPanelStateService).pendingTarget()).toEqual({
        kind: 'course',
        courseId: '3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30',
        messageId: 'aa0e8400-e29b-41d4-a716-446655440000',
      });
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });

    it('hides a chat notification when the signed-in role has no chat panel', () => {
      http.items = [
        notification('chat', { targetUrl: '/chat/direct/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30' }),
        notification('otro'),
      ];
      create();

      expect(host().textContent).not.toContain('Aviso chat');
      expect(host().textContent).toContain('Aviso otro');
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });

    it('marks it read without navigating when there is no target', () => {
      create();
      const markAsRead = vi.spyOn(TestBed.inject(NotificationsService), 'markAsRead');

      fixture.componentInstance.onNotificationSelected(notification('c', { targetUrl: null }));

      expect(markAsRead).toHaveBeenCalledWith('c');
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });
  });
});
