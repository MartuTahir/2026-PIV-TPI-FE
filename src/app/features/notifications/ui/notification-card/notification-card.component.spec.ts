import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by the test runner
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { UserNotificationItem } from '../../data-access/notifications.models';
import { NotificationsService } from '../../data-access/services/notifications.service';
import { NotificationCardComponent } from './notification-card.component';

describe('NotificationCardComponent (FE-01, FE-02)', () => {
  let fixture: ComponentFixture<NotificationCardComponent>;
  let component: NotificationCardComponent;
  let compiled: HTMLElement;
  let mockNotificationsService: {
    executeAction: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
  };
  let mockToastService: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    info: ReturnType<typeof vi.fn>;
  };

  const urgentItem: UserNotificationItem = {
    id: 'notif-1',
    userId: 'admin-1',
    title: 'Preaviso: 90 días para vencimiento de conservación',
    body: 'Los registros de la cohorte 2021 alcanzan el plazo de conservación legal.',
    isRead: false,
    createdAt: '2026-09-29T12:00:00Z',
    targetUrl: '/admin/retention/actions?cohort=cohort-2021',
  };

  const finalExpirationItem: UserNotificationItem = {
    id: 'notif-2',
    userId: 'admin-1',
    title: 'Vencimiento de plazo legal de conservación (5 años)',
    body: 'Se ha cumplido el plazo legal de 5 años. Se requiere acción de purga definitiva.',
    isRead: false,
    createdAt: '2026-09-29T12:00:00Z',
    targetUrl: '/admin/retention/actions?cohort=cohort-2020',
  };

  const normalItem: UserNotificationItem = {
    id: 'notif-3',
    userId: 'student-1',
    title: '¡Desafío completado!',
    body: 'Has sumado 50 puntos de experiencia en el módulo de algoritmos.',
    isRead: true,
    createdAt: '2026-09-29T10:00:00Z',
    targetUrl: null,
  };

  const actionableItem: UserNotificationItem = {
    id: 'notif-action-1',
    userId: 'prof-1',
    title: 'Alerta de inactividad de alumnos',
    body: 'Hay 5 alumnos sin actividad en el curso de Algoritmos.',
    isRead: false,
    createdAt: '2026-10-18T10:00:00Z',
    targetUrl: null,
    isActionable: true,
    actionLabel: 'Reenviar recordatorio',
    actionType: 'REMIND_INACTIVE_STUDENTS',
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    mockNotificationsService = {
      executeAction: vi.fn().mockReturnValue(of({ success: true, message: 'Acción ejecutada' })),
      markAsRead: vi.fn(),
    };
    mockToastService = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [NotificationCardComponent],
      providers: [
        provideSpanishI18n(),
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: ToastService, useValue: mockToastService },
      ],
    });

    fixture = TestBed.createComponent(NotificationCardComponent);
    fixture.componentRef.setInput('item', normalItem);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
  });

  describe('FE-01: Urgent Retention Alert Styling', () => {
    it('applies urgent styling class and badge to retention preaviso alerts', () => {
      fixture.componentRef.setInput('item', urgentItem);
      fixture.detectChanges();

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      expect(card?.classList.contains('urgent')).toBe(true);

      const title = compiled.querySelector<HTMLElement>('.card-title');
      expect(title?.textContent).toContain('Preaviso: 90 días');

      expect(card?.textContent).toContain('ALERTA CONSERVACIÓN');
    });

    it('renders final 5-year expiration with maximum urgency badge and fire icon', () => {
      fixture.componentRef.setInput('item', finalExpirationItem);
      fixture.detectChanges();

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      expect(card?.classList.contains('urgent')).toBe(true);
      expect(card?.textContent).toContain('URGENTE - VENCIMIENTO');
    });

    it('renders standard styling without urgent badges for regular notifications', () => {
      fixture.componentRef.setInput('item', normalItem);
      fixture.detectChanges();

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      expect(card?.classList.contains('urgent')).toBe(false);
      expect(card?.textContent).not.toContain('ALERTA CONSERVACIÓN');
      expect(card?.textContent).not.toContain('URGENTE');
    });
  });

  describe('FE-02: Navigation and Accessibility (WCAG)', () => {
    it('provides accessible role and aria-label attributes', () => {
      fixture.componentRef.setInput('item', urgentItem);
      fixture.detectChanges();

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      expect(card?.getAttribute('role')).toBe('article');
      expect(card?.getAttribute('tabindex')).toBe('0');

      const ariaLabel = card?.getAttribute('aria-label');
      expect(ariaLabel).toContain('Alerta urgente de conservación de datos');
      expect(ariaLabel).toContain('Preaviso');
    });

    it('emits actionSelected on card click', () => {
      fixture.componentRef.setInput('item', urgentItem);
      fixture.detectChanges();

      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      card?.click();

      expect(emitSpy).toHaveBeenCalledWith(urgentItem);
    });

    it('emits actionSelected when pressing Enter key', () => {
      fixture.componentRef.setInput('item', urgentItem);
      fixture.detectChanges();

      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      card?.dispatchEvent(enterEvent);

      expect(emitSpy).toHaveBeenCalledWith(urgentItem);
    });

    it('emits actionSelected when pressing Space key', () => {
      fixture.componentRef.setInput('item', urgentItem);
      fixture.detectChanges();

      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      const card = compiled.querySelector<HTMLElement>('.notification-card');
      const spaceEvent = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
      card?.dispatchEvent(spaceEvent);

      expect(emitSpy).toHaveBeenCalledWith(urgentItem);
    });

    it('emits actionSelected when clicking action button', () => {
      fixture.componentRef.setInput('item', urgentItem);
      fixture.detectChanges();

      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      const actionButton = compiled.querySelector<HTMLElement>('.card-footer generic-button');
      actionButton?.click();

      expect(emitSpy).toHaveBeenCalledWith(urgentItem);
    });

    it('displays mobile warning callout when in mobile viewport on urgent alert', () => {
      fixture.componentRef.setInput('item', urgentItem);
      component.isMobile.set(true);
      fixture.detectChanges();

      const warning = compiled.querySelector<HTMLElement>('.mobile-warning-wrapper');
      expect(warning).toBeTruthy();
      expect(warning?.textContent).toContain('resolución de pantalla de escritorio');
    });

    it('does not display mobile warning callout when in desktop viewport', () => {
      fixture.componentRef.setInput('item', urgentItem);
      component.isMobile.set(false);
      fixture.detectChanges();

      const warning = compiled.querySelector<HTMLElement>('.mobile-warning-wrapper');
      expect(warning).toBeFalsy();
    });
  });

  describe('Scannable layout', () => {
    it('marks an unread notification with a dot instead of a badge', () => {
      fixture.componentRef.setInput('item', { ...normalItem, isRead: false });
      fixture.detectChanges();

      expect(compiled.querySelector('.unread-dot')).not.toBeNull();
      expect(compiled.querySelector('.notification-card')?.classList).toContain('unread');
      expect(compiled.textContent).not.toContain('Nueva');
    });

    it('shows no dot once it is read', () => {
      fixture.componentRef.setInput('item', normalItem);
      fixture.detectChanges();

      expect(compiled.querySelector('.unread-dot')).toBeNull();
    });

    it('shows how long ago it arrived, with the full date for screen readers', () => {
      fixture.componentRef.setInput('item', { ...normalItem, createdAt: '2026-10-23T14:56:00Z' });
      fixture.componentRef.setInput('now', new Date('2026-10-23T15:00:00Z'));
      fixture.detectChanges();

      expect(compiled.querySelector('.card-meta time')?.textContent).toContain('Hace 4 minutos');
      expect(compiled.querySelector('.card-meta .tpi-sr-only')?.textContent?.trim()).not.toBe('');
    });

    it('shows the icon of its category', () => {
      fixture.componentRef.setInput('item', { ...normalItem, category: 'CHALLENGES' });
      fixture.detectChanges();

      expect(compiled.querySelector('app-notification-icon .tile')?.getAttribute('data-tone')).toBe(
        'accent',
      );
    });
  });

  describe('Card menu', () => {
    it('offers to mark an unread notice as read and to open it', () => {
      fixture.componentRef.setInput('item', { ...normalItem, isRead: false, targetUrl: '/x' });
      fixture.detectChanges();

      expect(component.menuItems().map(entry => entry.label)).toEqual([
        'Marcar como leída',
        'Abrir',
      ]);
    });

    it('has no menu for a read notice without a target', () => {
      fixture.componentRef.setInput('item', normalItem);
      fixture.detectChanges();

      expect(compiled.querySelector('generic-dropdown')).toBeNull();
    });

    it('marks it read from the menu without opening it', () => {
      const unread = { ...normalItem, isRead: false, targetUrl: '/x' };
      fixture.componentRef.setInput('item', unread);
      fixture.detectChanges();
      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      component.onMenuSelect({ id: 'mark-read', label: 'Marcar como leída' });

      expect(mockNotificationsService.markAsRead).toHaveBeenCalledWith(unread.id);
      expect(emitSpy).not.toHaveBeenCalled();
    });

    it('does not open the notice when its menu button is clicked', () => {
      fixture.componentRef.setInput('item', { ...normalItem, isRead: false, targetUrl: '/x' });
      fixture.detectChanges();
      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      compiled.querySelector<HTMLElement>('.card-menu button')?.click();

      expect(emitSpy).not.toHaveBeenCalled();
    });
  });

  describe('Category tag', () => {
    it('shows the category name when the page knows it', () => {
      fixture.componentRef.setInput('item', normalItem);
      fixture.componentRef.setInput('category', 'Desafíos');
      fixture.detectChanges();

      expect(compiled.querySelector('.category-badge')?.textContent).toContain('Desafíos');
    });

    it('shows no tag while the category is unknown', () => {
      fixture.componentRef.setInput('item', normalItem);
      fixture.detectChanges();

      expect(compiled.querySelector('.category-badge')).toBeNull();
    });
  });

  describe('Actionable Notifications', () => {
    it('renders the action button when isActionable is true', () => {
      fixture.componentRef.setInput('item', actionableItem);
      fixture.detectChanges();

      const actionBtn = compiled.querySelector<HTMLElement>(
        '.card-footer generic-button[variant="primary"]',
      );
      expect(actionBtn).toBeTruthy();
      expect(actionBtn?.textContent).toContain('Reenviar recordatorio');
    });

    it('does not render the action button when isActionable is falsy', () => {
      fixture.componentRef.setInput('item', normalItem);
      fixture.detectChanges();

      const actionBtn = compiled.querySelector<HTMLElement>(
        '.card-footer generic-button[variant="primary"]',
      );
      expect(actionBtn).toBeNull();
    });

    it('executes action on click, calls executeAction, and disables button with executed label', () => {
      const emitSpy = vi.fn();
      component.actionSelected.subscribe(emitSpy);

      fixture.componentRef.setInput('item', actionableItem);
      fixture.detectChanges();

      const actionBtn = compiled.querySelector<HTMLElement>(
        '.card-footer generic-button[variant="primary"]',
      );
      actionBtn?.click();
      fixture.detectChanges();

      expect(mockNotificationsService.executeAction).toHaveBeenCalledWith('notif-action-1');
      expect(mockNotificationsService.markAsRead).toHaveBeenCalledWith('notif-action-1');
      expect(mockToastService.success).toHaveBeenCalledWith('Acción ejecutada');
      expect(emitSpy).not.toHaveBeenCalled();
      expect(component.isActionDisabled()).toBe(true);
      expect(
        compiled.querySelector('.card-footer generic-button[variant="primary"]')?.textContent,
      ).toContain('Acción ejecutada');
    });

    it('shows spinner while executing action', () => {
      fixture.componentRef.setInput('item', actionableItem);
      component.executingActionId.set('notif-action-1');
      fixture.detectChanges();

      const spinner = compiled.querySelector('.card-footer generic-spinner');
      expect(spinner).toBeTruthy();
    });

    it('disables the action button and shows executed label when already executed', () => {
      fixture.componentRef.setInput('item', {
        ...actionableItem,
        actionExecutedAt: '2026-10-18T10:05:00Z',
      });
      fixture.detectChanges();

      const actionBtn = compiled.querySelector<HTMLButtonElement>(
        '.card-footer generic-button[variant="primary"] button',
      );
      expect(actionBtn?.disabled).toBe(true);
      expect(
        compiled.querySelector('.card-footer generic-button[variant="primary"]')?.textContent,
      ).toContain('Acción ejecutada');
    });
  });
});
