import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { Forum } from '../../data-access/community.models';
import { CommunityForumActionsComponent } from './community-forum-actions.component';

describe('CommunityForumActionsComponent', () => {
  let fixture: ComponentFixture<CommunityForumActionsComponent>;
  let component: CommunityForumActionsComponent;

  const activeForum: Forum = {
    id: 'f-1',
    cohortId: 'cohort-1',
    title: 'General',
    description: null,
    displayOrder: 1,
    isOfficial: true,
    isArchived: false,
    createdByUserId: 'u-1',
    createdAt: '2026-10-19T00:00:00Z',
  };
  const archivedForum: Forum = { ...activeForum, id: 'f-2', title: 'Viejo', isArchived: true };

  const dictionary: Record<string, string> = {
    'community.forums.actions.create': 'Nuevo foro',
    'community.forums.actions.menuLabel': 'Acciones del foro {{ title }}',
    'community.forums.actions.edit': 'Editar',
    'community.forums.actions.archive': 'Archivar',
    'community.forums.actions.restore': 'Restaurar',
    'community.forums.actions.delete': 'Eliminar',
    'community.forums.actions.readOnlyHint':
      'La comunidad está archivada: no se pueden editar foros.',
  };

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const createButton = (): HTMLButtonElement | null =>
    host().querySelector<HTMLButtonElement>('button[data-action="create"]');
  const menuTrigger = (): HTMLButtonElement | null =>
    host().querySelector<HTMLButtonElement>('generic-dropdown button');
  const disabledMenuTrigger = (): HTMLButtonElement | null =>
    host().querySelector<HTMLButtonElement>('button[data-action="menu-disabled"]');
  const openMenu = (): void => {
    menuTrigger()?.click();
    fixture.detectChanges();
  };
  const menuItems = (): HTMLButtonElement[] =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  const pick = (label: string): void => {
    menuItems()
      .find(item => item.textContent?.trim() === label)
      ?.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommunityForumActionsComponent],
      providers: [provideFakeI18n(dictionary)],
    }).compileComponents();

    fixture = TestBed.createComponent(CommunityForumActionsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('canManage', true);
    fixture.componentRef.setInput('readOnly', false);
    fixture.componentRef.setInput('forum', activeForum);
    fixture.detectChanges();
  });

  describe('part', () => {
    it('renders both the create button and the forum menu by default', () => {
      expect(createButton()).not.toBeNull();
      expect(menuTrigger()).not.toBeNull();
    });

    it('renders only «Nuevo foro» for the forum list heading', () => {
      fixture.componentRef.setInput('part', 'create');
      fixture.detectChanges();

      expect(createButton()).not.toBeNull();
      expect(menuTrigger()).toBeNull();
    });

    it('renders only the menu of the selected forum for the hero', () => {
      fixture.componentRef.setInput('part', 'forum');
      fixture.detectChanges();

      expect(createButton()).toBeNull();
      expect(menuTrigger()).not.toBeNull();
    });

    it('keeps the read-only hint in the hero part', () => {
      fixture.componentRef.setInput('part', 'forum');
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(disabledMenuTrigger()).not.toBeNull();
      expect(host().querySelector('[data-role="read-only-hint"]')).not.toBeNull();
    });
  });

  describe('permission', () => {
    it('renders nothing of the management UI when the caller cannot manage forums', () => {
      fixture.componentRef.setInput('canManage', false);
      fixture.detectChanges();

      expect(createButton()).toBeNull();
      expect(menuTrigger()).toBeNull();
      expect(disabledMenuTrigger()).toBeNull();
      expect(host().textContent?.trim()).toBe('');
    });

    it('hides the explanation too when the caller cannot manage, even if read-only', () => {
      fixture.componentRef.setInput('canManage', false);
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(host().textContent?.trim()).toBe('');
    });
  });

  describe('create button', () => {
    it('shows "Nuevo foro" as a kit button and emits createRequested', () => {
      const spy = vi.fn();
      component.createRequested.subscribe(spy);

      expect(createButton()?.textContent?.trim()).toBe('Nuevo foro');
      expect(createButton()?.classList.contains('tpi-btn-primary')).toBe(true);
      createButton()?.click();

      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('stays visible without a selected forum', () => {
      fixture.componentRef.setInput('forum', null);
      fixture.detectChanges();

      expect(createButton()).not.toBeNull();
    });
  });

  describe('overflow menu', () => {
    it('is named after the forum it applies to', () => {
      expect(menuTrigger()?.getAttribute('aria-label')).toBe('Acciones del foro General');
    });

    it('is absent when there is no selected forum', () => {
      fixture.componentRef.setInput('forum', null);
      fixture.detectChanges();

      expect(menuTrigger()).toBeNull();
      expect(disabledMenuTrigger()).toBeNull();
    });

    it('offers text-only Edit, Archive and Delete for an active forum', () => {
      openMenu();

      expect(menuItems().map(item => item.textContent?.trim())).toEqual([
        'Editar',
        'Archivar',
        'Eliminar',
      ]);
      expect(menuItems().every(item => item.querySelector('generic-icon, svg') === null)).toBe(
        true,
      );
    });

    it('offers Edit and Restore instead of Archive for an archived forum, and still Delete', () => {
      fixture.componentRef.setInput('forum', archivedForum);
      fixture.detectChanges();
      openMenu();

      expect(menuItems().map(item => item.textContent?.trim())).toEqual([
        'Editar',
        'Restaurar',
        'Eliminar',
      ]);
    });

    it('emits deleteRequested and nothing else', () => {
      const remove = vi.fn();
      const archive = vi.fn();
      const restore = vi.fn();
      component.deleteRequested.subscribe(remove);
      component.archiveRequested.subscribe(archive);
      component.restoreRequested.subscribe(restore);
      openMenu();

      pick('Eliminar');

      expect(remove).toHaveBeenCalledTimes(1);
      expect(archive).not.toHaveBeenCalled();
      expect(restore).not.toHaveBeenCalled();
    });

    it('emits editRequested', () => {
      const spy = vi.fn();
      component.editRequested.subscribe(spy);
      openMenu();

      pick('Editar');

      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('emits archiveRequested for an active forum and nothing else', () => {
      const archive = vi.fn();
      const restore = vi.fn();
      component.archiveRequested.subscribe(archive);
      component.restoreRequested.subscribe(restore);
      openMenu();

      pick('Archivar');

      expect(archive).toHaveBeenCalledTimes(1);
      expect(restore).not.toHaveBeenCalled();
    });

    it('emits restoreRequested for an archived forum and nothing else', () => {
      const archive = vi.fn();
      const restore = vi.fn();
      component.archiveRequested.subscribe(archive);
      component.restoreRequested.subscribe(restore);
      fixture.componentRef.setInput('forum', archivedForum);
      fixture.detectChanges();
      openMenu();

      pick('Restaurar');

      expect(restore).toHaveBeenCalledTimes(1);
      expect(archive).not.toHaveBeenCalled();
    });

    it('opens as a menu the trigger exposes to assistive technology', () => {
      expect(menuTrigger()?.getAttribute('aria-haspopup')).toBe('menu');
      expect(menuTrigger()?.getAttribute('aria-expanded')).toBe('false');

      openMenu();

      expect(menuTrigger()?.getAttribute('aria-expanded')).toBe('true');
    });
  });

  describe('read-only community', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();
    });

    it('keeps the controls on screen but disabled', () => {
      expect(createButton()?.getAttribute('aria-disabled')).toBe('true');
      expect(disabledMenuTrigger()?.getAttribute('aria-disabled')).toBe('true');
      expect(menuTrigger()).toBeNull();
    });

    it('explains why, with text tied to every disabled control through aria-describedby', () => {
      const hint = host().querySelector('[data-role="read-only-hint"]');

      expect(hint?.textContent?.trim()).toBe(
        'La comunidad está archivada: no se pueden editar foros.',
      );
      expect(hint?.id).toBeTruthy();
      expect(createButton()?.getAttribute('aria-describedby')).toBe(hint?.id);
      expect(disabledMenuTrigger()?.getAttribute('aria-describedby')).toBe(hint?.id);
    });

    it('does not emit createRequested when the button is activated', () => {
      const spy = vi.fn();
      component.createRequested.subscribe(spy);

      createButton()?.click();

      expect(spy).not.toHaveBeenCalled();
    });

    it('keeps the disabled controls focusable so the explanation is reachable', () => {
      expect(createButton()?.disabled).toBe(false);
      expect(disabledMenuTrigger()?.disabled).toBe(false);
    });

    it('does not offer the menu entries', () => {
      disabledMenuTrigger()?.click();
      fixture.detectChanges();

      expect(menuItems().length).toBe(0);
    });

    it('drops the description reference once the community is writable again', () => {
      fixture.componentRef.setInput('readOnly', false);
      fixture.detectChanges();

      expect(host().querySelector('[data-role="read-only-hint"]')).toBeNull();
      expect(createButton()?.getAttribute('aria-disabled')).toBeNull();
      expect(createButton()?.hasAttribute('aria-describedby')).toBe(false);
      expect(menuTrigger()).not.toBeNull();
    });
  });
});
