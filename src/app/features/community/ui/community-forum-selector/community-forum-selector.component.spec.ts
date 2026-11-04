import { CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { GenericIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { Forum } from '../../data-access/community.models';
import { CommunityForumSelectorComponent } from './community-forum-selector.component';

describe('CommunityForumSelectorComponent', () => {
  let component: CommunityForumSelectorComponent;
  let fixture: ComponentFixture<CommunityForumSelectorComponent>;

  const mockForums: Forum[] = [
    {
      id: 'f-1',
      cohortId: 'cohort-1',
      title: 'General',
      description: 'Foro general',
      displayOrder: 1,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'f-2',
      cohortId: 'cohort-1',
      title: 'Dudas TP',
      description: 'Dudas sobre trabajos prácticos',
      displayOrder: 2,
      isOfficial: true,
      isArchived: false,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
    {
      id: 'f-3',
      cohortId: 'cohort-1',
      title: 'Foro viejo',
      description: null,
      displayOrder: 3,
      isOfficial: false,
      isArchived: true,
      createdByUserId: 'u-1',
      createdAt: '2026-10-19T00:00:00Z',
    },
  ];

  const dictionary: Record<string, string> = {
    'community.forums.listTitle': 'Foros',
    'community.forums.archivedBadge': 'Archivado',
    'community.forums.actions.menuLabel': 'Acciones del foro {{ title }}',
    'community.forums.actions.edit': 'Editar',
    'community.forums.actions.archive': 'Archivar',
    'community.forums.actions.restore': 'Restaurar',
    'community.forums.actions.delete': 'Eliminar',
    'community.forums.list.showAll': 'Ver todos ({{ count }})',
    'community.forums.list.showLess': 'Ver menos',
    'community.forums.reorder.start': 'Ordenar foros',
    'community.forums.reorder.done': 'Terminar de ordenar',
    'community.forums.reorder.modeOn': 'Modo ordenar activado',
    'community.forums.reorder.modeOff': 'Modo ordenar desactivado',
    'community.forums.reorder.dragAria': 'Arrastrar {{ title }}',
    'community.forums.reorder.upAria': 'Subir {{ title }}',
    'community.forums.reorder.downAria': 'Bajar {{ title }}',
    'community.forums.reorder.moved': '{{ title }} movido a {{ position }} de {{ total }}',
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const items = (): HTMLElement[] =>
    Array.from(root().querySelectorAll<HTMLElement>('[role="list"] generic-list-item'));
  const itemButton = (index: number): HTMLButtonElement | null =>
    items()[index]?.querySelector('button') ?? null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommunityForumSelectorComponent],
      providers: [provideFakeI18n(dictionary)],
    }).compileComponents();

    fixture = TestBed.createComponent(CommunityForumSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('forums', mockForums);
    fixture.detectChanges();
  });

  it('is a navigation landmark named by its «Foros» heading', () => {
    const nav = root().querySelector('nav');
    const heading = root().querySelector('h2');

    expect(heading?.textContent?.trim()).toBe('Foros');
    expect(nav?.getAttribute('aria-labelledby')).toBe(heading?.id);
  });

  it('lists one item per forum in server order, with the title only', () => {
    expect(items().map(item => item.querySelector('.title')?.textContent?.trim())).toEqual([
      'General',
      'Dudas TP',
      'Foro viejo',
    ]);
    expect(root().textContent).not.toContain('c/');
    expect(root().querySelector('select')).toBeNull();
  });

  it('marks an archived forum with text, never by color alone', () => {
    expect(items()[2].textContent).toContain('Archivado');
    expect(items()[0].textContent).not.toContain('Archivado');
  });

  it('marks the selected forum with aria-current on its button and a visible style', () => {
    fixture.componentRef.setInput('selectedForumId', 'f-2');
    fixture.detectChanges();

    expect(itemButton(1)?.getAttribute('aria-current')).toBe('page');
    expect(items()[1].classList).toContain('is-selected');
    expect(itemButton(0)?.hasAttribute('aria-current')).toBe(false);
    expect(items()[0].classList).not.toContain('is-selected');
  });

  it('emits the forum id the person activates, archived ones included', () => {
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    itemButton(2)?.click();

    expect(spy).toHaveBeenCalledWith('f-3');
  });

  it('emits an empty id when the person activates the selected forum, to unselect it', () => {
    fixture.componentRef.setInput('selectedForumId', 'f-2');
    fixture.detectChanges();
    const spy = vi.fn();
    component.forumSelected.subscribe(spy);

    itemButton(1)?.click();

    expect(spy).toHaveBeenCalledWith('');
  });

  it('falls back to the first forum when the selected id is no longer listed', () => {
    fixture.componentRef.setInput('selectedForumId', 'gone');
    fixture.detectChanges();

    expect(itemButton(0)?.getAttribute('aria-current')).toBe('page');
  });

  it('marks no forum while none is selected, which is the «All forums» view', () => {
    fixture.componentRef.setInput('selectedForumId', null);
    fixture.detectChanges();

    expect(items().some(item => item.classList.contains('is-selected'))).toBe(false);
    expect(itemButton(0)?.hasAttribute('aria-current')).toBe(false);
  });

  it('renders no list when there are no forums', () => {
    fixture.componentRef.setInput('forums', []);
    fixture.detectChanges();

    expect(root().querySelector('[role="list"]')).toBeNull();
  });

  /** Entries of the open menu, which the kit draws in an overlay outside the component. */
  const menuEntries = (): string[] =>
    Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).map(
      item => item.textContent?.trim() ?? '',
    );
  const pickMenuEntry = (label: string): void => {
    Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
      .find(item => item.textContent?.trim() === label)
      ?.click();
    fixture.detectChanges();
  };

  describe('reordering', () => {
    const control = (index: number, kind: 'handle' | 'up' | 'down'): HTMLButtonElement | null =>
      root().querySelector<HTMLButtonElement>(
        `[data-forum-control="${mockForums[index].id}:${kind}"]`,
      );
    /** The icon-only button of the header: «Ordenar foros» when off, «Terminar de ordenar» when on. */
    const reorderToggle = (): HTMLButtonElement | null =>
      root().querySelector<HTMLButtonElement>('.forum-nav-head [data-action="reorder"]');
    /** The icon is bound through the kit's `name` input, so it is read from the component. */
    const toggleIconName = (): string | undefined =>
      (
        fixture.debugElement.query(By.css('.forum-nav-head [data-action="reorder"] generic-icon'))
          ?.componentInstance as GenericIcon | undefined
      )?.name();
    /** The kit tooltip wrapping the toggle carries its visible help text. */
    const toggleTooltipText = (): string | undefined =>
      (
        fixture.debugElement.query(By.css('.forum-nav-head generic-tooltip'))?.componentInstance as
          GenericTooltip | undefined
      )?.text();
    const liveRegion = (): HTMLElement | null => root().querySelector('[role="status"]');
    const dropList = (): CdkDropList =>
      fixture.debugElement.query(By.directive(CdkDropList)).injector.get(CdkDropList);
    const drop = (previousIndex: number, currentIndex: number): void =>
      dropList().dropped.emit({ previousIndex, currentIndex } as CdkDragDrop<Forum[]>);
    const setSortable = (value = true): void => {
      fixture.componentRef.setInput('sortable', value);
      fixture.detectChanges();
    };
    /** Turns reordering on and enters the reorder mode with the button of the header. */
    const enterReorderMode = (): void => {
      setSortable();
      reorderToggle()?.click();
      fixture.detectChanges();
    };

    describe('default view', () => {
      it('renders exactly the plain list when it is not sortable', () => {
        expect(reorderToggle()).toBeNull();
        expect(root().querySelector('[data-forum-control]')).toBeNull();
        expect(root().querySelector('.move-controls')).toBeNull();
        expect(liveRegion()).toBeNull();
      });

      it('offers only the reorder button, no handles or arrows, even when sortable', () => {
        setSortable();

        expect(reorderToggle()?.getAttribute('aria-label')).toBe('Ordenar foros');
        expect(toggleTooltipText()).toBe('Ordenar foros');
        expect(reorderToggle()?.getAttribute('aria-pressed')).toBe('false');
        expect(toggleIconName()).toBe('sort');
        expect(root().querySelector('[data-forum-control]')).toBeNull();
        expect(root().querySelector('.drag-handle')).toBeNull();
        expect(
          root().querySelector('generic-list-item generic-icon[name="grip-vertical"]'),
        ).toBeNull();
        expect(items().every(item => item.querySelector(':scope > button') !== null)).toBe(true);
      });

      it('puts the button in the header, before the projected actions', () => {
        setSortable();

        const head = root().querySelector('.forum-nav-head');
        expect(head?.querySelector('.forum-nav-actions [data-action="reorder"]')).not.toBeNull();
        expect(head?.querySelector('generic-dropdown')).toBeNull();
      });

      it('renders no reorder button with a single forum', () => {
        fixture.componentRef.setInput('forums', [mockForums[0]]);
        setSortable();

        expect(reorderToggle()).toBeNull();
      });

      it('ignores drops until the mode is on', () => {
        setSortable();
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        drop(0, 2);

        expect(spy).not.toHaveBeenCalled();
      });

      it('ignores drops when it is not sortable', () => {
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        drop(0, 2);

        expect(spy).not.toHaveBeenCalled();
      });
    });

    describe('reorder mode', () => {
      it('shows a drag handle per row and move up / down buttons, and turns the header button into the ✓ one', () => {
        enterReorderMode();

        expect(reorderToggle()?.getAttribute('aria-label')).toBe('Terminar de ordenar');
        expect(toggleTooltipText()).toBe('Terminar de ordenar');
        expect(reorderToggle()?.getAttribute('aria-pressed')).toBe('true');
        expect(toggleIconName()).toBe('check');
        expect(root().querySelectorAll('.drag-handle')).toHaveLength(3);
        expect(control(0, 'handle')?.getAttribute('aria-label')).toBe('Arrastrar General');
        expect(control(1, 'up')?.getAttribute('aria-label')).toBe('Subir Dudas TP');
        expect(control(1, 'down')?.getAttribute('aria-label')).toBe('Bajar Dudas TP');
        expect(liveRegion()).not.toBeNull();
      });

      it('puts the handle in the leading slot, in place of the folder / lock icon', () => {
        enterReorderMode();

        for (const item of items()) {
          expect(item.querySelector('.lead-slot .drag-handle')).not.toBeNull();
        }
      });

      it('keeps the title and the archived text of every row', () => {
        enterReorderMode();

        expect(items().map(item => item.querySelector('.title')?.textContent?.trim())).toEqual([
          'General',
          'Dudas TP',
          'Foro viejo',
        ]);
        expect(items()[2].textContent).toContain('Archivado');
        expect(items()[1].getAttribute('title')).toBe('Dudas TP');
      });

      it('announces that the mode is on and off', () => {
        enterReorderMode();
        expect(liveRegion()?.textContent?.trim()).toBe('Modo ordenar activado');

        reorderToggle()?.click();
        fixture.detectChanges();

        expect(liveRegion()?.textContent?.trim()).toBe('Modo ordenar desactivado');
      });

      it('does not select a forum when its row is clicked, and keeps the selected one', () => {
        fixture.componentRef.setInput('selectedForumId', 'f-2');
        enterReorderMode();
        const spy = vi.fn();
        component.forumSelected.subscribe(spy);

        items()[0].querySelector<HTMLElement>('.row')?.click();
        control(1, 'handle')?.click();
        control(1, 'down')?.click();

        expect(spy).not.toHaveBeenCalled();
        expect(items()[1].classList).toContain('is-selected');
      });

      it('the ✓ button goes back to the plain list and selecting works again', () => {
        enterReorderMode();

        reorderToggle()?.click();
        fixture.detectChanges();

        expect(reorderToggle()?.getAttribute('aria-label')).toBe('Ordenar foros');
        expect(reorderToggle()?.getAttribute('aria-pressed')).toBe('false');
        expect(root().querySelector('[data-forum-control]')).toBeNull();
        const spy = vi.fn();
        component.forumSelected.subscribe(spy);
        itemButton(1)?.click();
        expect(spy).toHaveBeenCalledWith('f-2');
      });

      it('leaves the mode when sortable turns off, and does not come back with it', () => {
        enterReorderMode();

        setSortable(false);
        expect(reorderToggle()).toBeNull();
        expect(root().querySelector('[data-forum-control]')).toBeNull();

        setSortable(true);
        expect(reorderToggle()?.getAttribute('aria-pressed')).toBe('false');
        expect(root().querySelector('[data-forum-control]')).toBeNull();
      });

      it('keeps aria-current on the selected forum when the mode ends', () => {
        fixture.componentRef.setInput('selectedForumId', 'f-2');
        enterReorderMode();
        expect(items().some(item => item.querySelector('[aria-current]') !== null)).toBe(false);

        reorderToggle()?.click();
        fixture.detectChanges();

        expect(itemButton(1)?.getAttribute('aria-current')).toBe('page');
        expect(itemButton(0)?.hasAttribute('aria-current')).toBe(false);
      });

      it('keeps aria-current on the selected forum after the list is reordered', () => {
        fixture.componentRef.setInput('selectedForumId', 'f-2');
        setSortable();

        fixture.componentRef.setInput('forums', [mockForums[1], mockForums[0], mockForums[2]]);
        fixture.detectChanges();

        expect(itemButton(0)?.getAttribute('aria-current')).toBe('page');
        expect(items()[0].classList).toContain('is-selected');
        expect(itemButton(1)?.hasAttribute('aria-current')).toBe(false);
      });

      it('cannot move the first forum up or the last one down', () => {
        enterReorderMode();

        expect(control(0, 'up')?.disabled).toBe(true);
        expect(control(0, 'down')?.disabled).toBe(false);
        expect(control(2, 'down')?.disabled).toBe(true);
        expect(control(2, 'up')?.disabled).toBe(false);
      });

      it('emits the full order, archived forums included, when a forum moves down', () => {
        enterReorderMode();
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        control(0, 'down')?.click();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(['f-2', 'f-1', 'f-3']);
      });

      it('emits the full order when a forum moves up, and announces the move', () => {
        enterReorderMode();
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        control(2, 'up')?.click();
        fixture.detectChanges();

        expect(spy).toHaveBeenCalledWith(['f-1', 'f-3', 'f-2']);
        expect(liveRegion()?.textContent?.trim()).toBe('Foro viejo movido a 2 de 3');
      });

      it('does not reorder by itself: the list stays as the parent gave it', () => {
        enterReorderMode();

        control(0, 'down')?.click();
        fixture.detectChanges();

        expect(items().map(item => item.querySelector('.title')?.textContent?.trim())).toEqual([
          'General',
          'Dudas TP',
          'Foro viejo',
        ]);
      });

      it('emits the full order when a forum is dropped in another place', () => {
        enterReorderMode();
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        drop(0, 2);

        expect(spy).toHaveBeenCalledWith(['f-2', 'f-3', 'f-1']);
      });

      it('emits nothing when a forum is dropped where it was', () => {
        enterReorderMode();
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        drop(1, 1);

        expect(spy).not.toHaveBeenCalled();
      });

      it('ignores drops and disables every control while busy, but the ✓ button still works', () => {
        enterReorderMode();
        fixture.componentRef.setInput('busy', true);
        fixture.detectChanges();
        const spy = vi.fn();
        component.orderChanged.subscribe(spy);

        drop(0, 2);

        expect(spy).not.toHaveBeenCalled();
        for (const kind of ['handle', 'up', 'down'] as const) {
          expect(control(1, kind)?.disabled).toBe(true);
        }
        expect(reorderToggle()?.disabled).toBe(false);

        reorderToggle()?.click();
        fixture.detectChanges();
        expect(root().querySelector('[data-forum-control]')).toBeNull();
      });

      it('puts the focus back on the control used once the new order is rendered', async () => {
        enterReorderMode();
        control(1, 'down')?.click();

        fixture.componentRef.setInput('forums', [mockForums[0], mockForums[2], mockForums[1]]);
        fixture.detectChanges();
        await fixture.whenStable();

        // The moved forum is now the last one, so «down» is disabled and the focus falls back to «up».
        expect(document.activeElement).toBe(control(1, 'up'));
      });

      it('waits for the save to finish before moving the focus', async () => {
        enterReorderMode();
        control(1, 'down')?.click();
        fixture.componentRef.setInput('busy', true);
        fixture.componentRef.setInput('forums', [mockForums[0], mockForums[2], mockForums[1]]);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(document.activeElement).not.toBe(control(1, 'up'));

        fixture.componentRef.setInput('busy', false);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(document.activeElement).toBe(control(1, 'up'));
      });
    });
  });

  describe('row menus', () => {
    const rowMenuTrigger = (index: number): HTMLButtonElement | null =>
      items()[index]?.querySelector<HTMLButtonElement>('generic-dropdown button') ?? null;
    const reorderToggle = (): HTMLButtonElement | null =>
      root().querySelector<HTMLButtonElement>('.forum-nav-head [data-action="reorder"]');
    const enterReorderMode = (): void => {
      fixture.componentRef.setInput('sortable', true);
      fixture.detectChanges();
      reorderToggle()?.click();
      fixture.detectChanges();
    };
    const setManageable = (value = true): void => {
      fixture.componentRef.setInput('manageable', value);
      fixture.detectChanges();
    };
    const openRowMenu = (index: number): void => {
      rowMenuTrigger(index)?.click();
      fixture.detectChanges();
    };

    it('renders no row menus for people who cannot manage forums', () => {
      expect(root().querySelector('generic-list-item generic-dropdown')).toBeNull();
    });

    it('renders one ⋮ menu per row for managers, named after its forum', () => {
      setManageable();

      expect(root().querySelectorAll('generic-list-item generic-dropdown')).toHaveLength(3);
      expect(rowMenuTrigger(0)?.getAttribute('aria-label')).toBe('Acciones del foro General');
      expect(rowMenuTrigger(2)?.getAttribute('aria-label')).toBe('Acciones del foro Foro viejo');
    });

    it('keeps the title of each row in its title attribute', () => {
      setManageable();

      expect(items()[1].getAttribute('title')).toBe('Dudas TP');
    });

    it('offers Edit, Archive and Delete for an active forum', () => {
      setManageable();
      openRowMenu(0);

      expect(menuEntries()).toEqual(['Editar', 'Archivar', 'Eliminar']);
    });

    it('offers Edit, Restore and Delete for an archived forum', () => {
      setManageable();
      openRowMenu(2);

      expect(menuEntries()).toEqual(['Editar', 'Restaurar', 'Eliminar']);
    });

    it.each([
      [0, 'Editar', 'edit', 'f-1'],
      [0, 'Archivar', 'archive', 'f-1'],
      [2, 'Restaurar', 'restore', 'f-3'],
      [1, 'Eliminar', 'delete', 'f-2'],
    ])(
      'row %i, entry «%s»: emits %s with the forum of that row',
      (index, label, action, forumId) => {
        setManageable();
        const spy = vi.fn();
        component.forumAction.subscribe(spy);
        openRowMenu(index);

        pickMenuEntry(label);

        expect(spy).toHaveBeenCalledTimes(1);
        const request = spy.mock.calls[0][0] as { action: string; forum: Forum };
        expect(request.action).toBe(action);
        expect(request.forum.id).toBe(forumId);
      },
    );

    it('never selects the forum when its menu is opened or used', () => {
      setManageable();
      fixture.componentRef.setInput('selectedForumId', 'f-1');
      fixture.detectChanges();
      const selected = vi.fn();
      component.forumSelected.subscribe(selected);

      openRowMenu(1);
      pickMenuEntry('Eliminar');

      expect(selected).not.toHaveBeenCalled();
    });

    it('still selects a forum from its row button', () => {
      setManageable();
      const selected = vi.fn();
      component.forumSelected.subscribe(selected);

      itemButton(1)?.click();

      expect(selected).toHaveBeenCalledWith('f-2');
    });

    it('keeps aria-current on the row button of the selected forum', () => {
      setManageable();
      fixture.componentRef.setInput('selectedForumId', 'f-2');
      fixture.detectChanges();

      expect(itemButton(1)?.getAttribute('aria-current')).toBe('page');
      expect(rowMenuTrigger(1)?.hasAttribute('aria-current')).toBe(false);
    });

    it('hides the row menus in the reorder mode and brings them back afterwards', () => {
      setManageable();
      enterReorderMode();

      expect(root().querySelector('generic-list-item generic-dropdown')).toBeNull();

      reorderToggle()?.click();
      fixture.detectChanges();

      expect(root().querySelectorAll('generic-list-item generic-dropdown')).toHaveLength(3);
    });
  });

  describe('titles', () => {
    it('keeps the full title in the title attribute of every row', () => {
      expect(items().map(item => item.getAttribute('title'))).toEqual([
        'General',
        'Dudas TP',
        'Foro viejo',
      ]);
    });

    it('does not truncate by itself: titles are clamped by CSS, not cut in the template', () => {
      const long = 'Preguntas frecuentes sobre la entrega del trabajo práctico integrador final';
      fixture.componentRef.setInput('forums', [{ ...mockForums[0], title: long }]);
      fixture.detectChanges();

      expect(items()[0].querySelector('.title')?.textContent?.trim()).toBe(long);
      expect(items()[0].getAttribute('title')).toBe(long);
    });
  });

  describe('long lists', () => {
    const forumList = (count: number): Forum[] =>
      Array.from({ length: count }, (_, index) => ({
        ...mockForums[0],
        id: `g-${index + 1}`,
        title: `Foro ${index + 1}`,
        displayOrder: index,
      }));
    const titles = (): (string | undefined)[] =>
      items().map(item => item.querySelector('.title')?.textContent?.trim());
    const showAll = (): HTMLButtonElement | null =>
      root().querySelector<HTMLButtonElement>('button.show-all');
    const setForums = (forums: Forum[]): void => {
      fixture.componentRef.setInput('forums', forums);
      fixture.detectChanges();
    };

    it('shows every forum and no toggle with 8 or fewer', () => {
      setForums(forumList(8));

      expect(items()).toHaveLength(8);
      expect(showAll()).toBeNull();
    });

    it('shows the first 8 and «Ver todos (N)» with more than 8', () => {
      setForums(forumList(11));

      expect(titles()).toEqual(forumList(8).map(forum => forum.title));
      expect(showAll()?.textContent?.trim()).toBe('Ver todos (11)');
      expect(showAll()?.getAttribute('aria-expanded')).toBe('false');
      expect(showAll()?.getAttribute('aria-controls')).toBe(
        root().querySelector('[role="list"]')?.id,
      );
    });

    it('expands in place and collapses again', () => {
      setForums(forumList(11));

      showAll()?.click();
      fixture.detectChanges();
      expect(items()).toHaveLength(11);
      expect(showAll()?.textContent?.trim()).toBe('Ver menos');
      expect(showAll()?.getAttribute('aria-expanded')).toBe('true');

      showAll()?.click();
      fixture.detectChanges();
      expect(items()).toHaveLength(8);
      expect(showAll()?.textContent?.trim()).toBe('Ver todos (11)');
    });

    it('lists the selected forum after the first 8 when it is further down', () => {
      setForums(forumList(11));
      fixture.componentRef.setInput('selectedForumId', 'g-10');
      fixture.detectChanges();

      expect(titles()).toEqual([...forumList(8).map(forum => forum.title), 'Foro 10']);
      expect(items()[8].classList).toContain('is-selected');
      expect(itemButton(8)?.getAttribute('aria-current')).toBe('page');
    });

    it('adds nothing extra when the selected forum is already among the first 8', () => {
      setForums(forumList(11));
      fixture.componentRef.setInput('selectedForumId', 'g-3');
      fixture.detectChanges();

      expect(items()).toHaveLength(8);
    });

    it('lists every forum in the reorder mode, hides the toggle, and brings it back after', () => {
      setForums(forumList(11));
      fixture.componentRef.setInput('sortable', true);
      fixture.detectChanges();

      root().querySelector<HTMLButtonElement>('[data-action="reorder"]')?.click();
      fixture.detectChanges();
      expect(items()).toHaveLength(11);
      expect(showAll()).toBeNull();

      root().querySelector<HTMLButtonElement>('[data-action="reorder"]')?.click();
      fixture.detectChanges();
      expect(items()).toHaveLength(8);
      expect(showAll()?.textContent?.trim()).toBe('Ver todos (11)');
    });

    it('moves by the index in the full list and emits every id, whatever the list was showing', () => {
      const forums = forumList(11);
      setForums(forums);
      fixture.componentRef.setInput('sortable', true);
      fixture.detectChanges();
      root().querySelector<HTMLButtonElement>('[data-action="reorder"]')?.click();
      fixture.detectChanges();
      const spy = vi.fn();
      component.orderChanged.subscribe(spy);

      root().querySelector<HTMLButtonElement>('[data-forum-control="g-10:up"]')?.click();

      const expected = forums.map(forum => forum.id);
      [expected[8], expected[9]] = [expected[9], expected[8]];
      expect(spy).toHaveBeenCalledWith(expected);
    });

    it('drops a row dragged below the first 8 using full-list indices', () => {
      const forums = forumList(11);
      setForums(forums);
      fixture.componentRef.setInput('sortable', true);
      fixture.detectChanges();
      root().querySelector<HTMLButtonElement>('[data-action="reorder"]')?.click();
      fixture.detectChanges();
      const spy = vi.fn();
      component.orderChanged.subscribe(spy);

      fixture.debugElement
        .query(By.directive(CdkDropList))
        .injector.get(CdkDropList)
        .dropped.emit({ previousIndex: 0, currentIndex: 10 } as CdkDragDrop<Forum[]>);

      expect(spy).toHaveBeenCalledWith([...forums.slice(1), forums[0]].map(forum => forum.id));
    });
  });
});
