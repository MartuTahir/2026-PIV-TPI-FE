import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import { UserNotificationItem } from '../../data-access/notifications.models';
import { NotificationsService } from '../../data-access/services/notifications.service';
import { NotificationsPageComponent } from './notifications-page.component';

describe('NotificationsPageComponent Navigation Ownership', () => {
  let page: NotificationsPageComponent;
  let mockService: Partial<NotificationsService>;
  let mockRouter: Partial<Router>;

  const notificationsSignal = signal<UserNotificationItem[]>([]);
  const loadErrorSignal = signal<string | null>(null);
  const isLoadingSignal = signal<boolean>(false);
  const currentPageSignal = signal<number>(0);
  const hasMoreSignal = signal<boolean>(false);

  const testUnreadItem: UserNotificationItem = {
    id: 'notif-101',
    userId: 'user-1',
    title: 'Nueva alerta urgente',
    body: 'Se requiere acción de conservación.',
    isRead: false,
    createdAt: '2026-10-02T12:00:00Z',
    targetUrl: '/admin/retention/actions?cohort=2021',
  };

  const testReadItem: UserNotificationItem = {
    id: 'notif-102',
    userId: 'user-1',
    title: 'Aviso leído',
    body: 'Este aviso ya fue revisado.',
    isRead: true,
    createdAt: '2026-10-02T11:00:00Z',
    targetUrl: '/courses/details/1',
  };

  const testItemWithoutUrl: UserNotificationItem = {
    id: 'notif-103',
    userId: 'user-1',
    title: 'Aviso sin URL',
    body: 'Este aviso no tiene targetUrl.',
    isRead: false,
    createdAt: '2026-10-02T10:00:00Z',
    targetUrl: null,
  };

  beforeEach(() => {
    notificationsSignal.set([]);
    loadErrorSignal.set(null);
    isLoadingSignal.set(false);
    currentPageSignal.set(0);
    hasMoreSignal.set(false);

    mockService = {
      notifications: notificationsSignal,
      loadError: loadErrorSignal,
      isLoading: isLoadingSignal,
      currentPage: currentPageSignal,
      hasMore: hasMoreSignal,
      fetchNotifications: vi.fn(),
      connectStream: vi.fn(),
      disconnectStream: vi.fn(),
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
    };

    mockRouter = {
      navigateByUrl: vi.fn().mockResolvedValue(true),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: NotificationsService, useValue: mockService },
        { provide: Router, useValue: mockRouter },
      ],
    });

    page = TestBed.runInInjectionContext(() => new NotificationsPageComponent());
  });

  describe('onNotificationSelected (Single Owner of Navigation)', () => {
    it('marks unread notification as read and navigates to targetUrl', () => {
      page.onNotificationSelected(testUnreadItem);

      expect(mockService.markAsRead).toHaveBeenCalledWith('notif-101');
      expect(mockRouter.navigateByUrl).toHaveBeenCalledWith('/admin/retention/actions?cohort=2021');
    });

    it('does not mark already read notification as read, but still navigates', () => {
      page.onNotificationSelected(testReadItem);

      expect(mockService.markAsRead).not.toHaveBeenCalled();
      expect(mockRouter.navigateByUrl).toHaveBeenCalledWith('/courses/details/1');
    });

    it('opens the chat panel instead of navigating for a chat notification', () => {
      const chatUrl = '/chat/direct/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30';
      TestBed.inject(ChatPanelStateService).setAvailable(true);

      page.onNotificationSelected({ ...testUnreadItem, targetUrl: chatUrl });

      expect(TestBed.inject(ChatPanelStateService).pendingTarget()).toEqual({
        kind: 'direct',
        conversationId: '3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30',
      });
      expect(mockRouter.navigateByUrl).not.toHaveBeenCalled();
    });

    it('navigates to the full chat when the signed-in role has no chat panel', () => {
      const chatUrl = '/chat/3f2b8c1e-7d4a-4b6e-9a10-5c2d8e7f1a30';

      page.onNotificationSelected({ ...testUnreadItem, targetUrl: chatUrl });

      expect(TestBed.inject(ChatPanelStateService).isOpen()).toBe(false);
      expect(mockRouter.navigateByUrl).toHaveBeenCalledWith(chatUrl);
    });

    it('marks unread notification as read but does not navigate if targetUrl is null', () => {
      page.onNotificationSelected(testItemWithoutUrl);

      expect(mockService.markAsRead).toHaveBeenCalledWith('notif-103');
      expect(mockRouter.navigateByUrl).not.toHaveBeenCalled();
    });
  });
});
