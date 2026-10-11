import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GenericMenuItem } from '@2026-p4-fe/ui';

import { RowActionsMenuComponent } from './row-actions-menu.component';

const ITEMS: GenericMenuItem[] = [
  { id: 'edit', label: 'Editar' },
  { id: 'history', label: 'Historial', disabled: true },
  { id: 'delete', label: 'Eliminar', danger: true },
];

describe('RowActionsMenuComponent', () => {
  let fixture: ComponentFixture<RowActionsMenuComponent>;
  let picked: GenericMenuItem[];

  beforeEach(() => {
    fixture = TestBed.createComponent(RowActionsMenuComponent);
    fixture.componentRef.setInput('label', 'Acciones de PAR-01');
    fixture.componentRef.setInput('items', ITEMS);
    fixture.detectChanges();
    picked = [];
    fixture.componentInstance.itemSelect.subscribe(item => picked.push(item));
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function trigger(): HTMLButtonElement {
    return host().querySelector<HTMLButtonElement>('button.kebab')!;
  }

  function menuItems(): HTMLButtonElement[] {
    return Array.from(host().querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  }

  function openMenu(): void {
    trigger().click();
    fixture.detectChanges();
  }

  it('shows three vertical dots named after the row, with the menu closed', () => {
    expect(trigger().getAttribute('aria-label')).toBe('Acciones de PAR-01');
    expect(trigger().querySelectorAll('circle').length).toBe(3);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(menuItems()).toEqual([]);
  });

  it('lists the actions when opened', () => {
    openMenu();

    expect(menuItems().map(item => item.textContent?.trim())).toEqual([
      'Editar',
      'Historial',
      'Eliminar',
    ]);
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it('emits the picked action and closes', () => {
    openMenu();

    menuItems()[0].click();
    fixture.detectChanges();

    expect(picked).toEqual([ITEMS[0]]);
    expect(menuItems()).toEqual([]);
  });

  it('does not emit a disabled action', () => {
    openMenu();

    expect(menuItems()[1].disabled).toBe(true);
    menuItems()[1].click();
    fixture.detectChanges();

    expect(picked).toEqual([]);
  });

  it('closes on Escape and on a click outside', () => {
    openMenu();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(menuItems()).toEqual([]);

    openMenu();
    document.body.click();
    fixture.detectChanges();
    expect(menuItems()).toEqual([]);
  });

  it('does not open when disabled', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(trigger().disabled).toBe(true);
  });
});
