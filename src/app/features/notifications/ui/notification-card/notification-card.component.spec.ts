import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { NotificationCardComponent } from './notification-card.component';
import { UserNotificationItem } from '../../data-access/notifications.models';

describe('NotificationCardComponent (FE-01, FE-02)', () => {
  let fixture: ComponentFixture<NotificationCardComponent>;
  let component: NotificationCardComponent;
  let compiled: HTMLElement;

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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationCardComponent);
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

    it('keeps the time in a secondary line and the detail link visible', () => {
      fixture.componentRef.setInput('item', { ...normalItem, targetUrl: '/challenges' });
      fixture.detectChanges();

      expect(compiled.querySelector('.card-meta time')).not.toBeNull();
      expect(compiled.querySelector('.card-footer')?.textContent).toContain('Ver detalle');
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
});
