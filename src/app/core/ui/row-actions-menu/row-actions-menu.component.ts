import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericMenuItem } from '@2026-p4-fe/ui';

/** Where the open menu sits, relative to the viewport. */
interface MenuPosition {
  readonly right: number;
  readonly top?: number;
  readonly bottom?: number;
}

/** Height reserved for the menu when deciding whether it opens upwards. */
const ITEM_HEIGHT_PX = 38;
const MENU_PADDING_PX = 16;
const MENU_GAP_PX = 4;

/**
 * Three-dots button for the "Acciones" column of a table: the actions of a row live in
 * a menu instead of taking room in the row. The menu is fixed to the viewport, so a
 * table wrapper that scrolls never clips it, and it flips upwards near the bottom.
 */
@Component({
  selector: 'app-row-actions-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
    '(window:resize)': 'close()',
    '(window:scroll)': 'close()',
  },
  template: `
    <button
      type="button"
      class="kebab"
      aria-haspopup="menu"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="open()"
      [class.is-open]="open()"
      [disabled]="disabled()"
      (click)="toggle()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="5" r="1.75" />
        <circle cx="12" cy="12" r="1.75" />
        <circle cx="12" cy="19" r="1.75" />
      </svg>
    </button>
    @if (open()) {
      <ul
        class="tpi-action-dropdown-menu menu"
        role="menu"
        [style.right.px]="position().right"
        [style.top.px]="position().top ?? null"
        [style.bottom.px]="position().bottom ?? null"
      >
        @for (item of items(); track item.id) {
          <li role="none">
            <button
              type="button"
              role="menuitem"
              class="tpi-action-dropdown-item"
              [class.danger]="item.danger"
              [disabled]="item.disabled"
              (click)="pick(item)"
            >
              {{ item.label }}
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .kebab {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-control, 6px);
      background: transparent;
      color: var(--tpi-text-secondary);
      cursor: pointer;
      transition:
        background-color 0.15s ease,
        color 0.15s ease;
    }

    .kebab svg {
      width: 1.125rem;
      height: 1.125rem;
      fill: currentcolor;
    }

    .kebab:hover:not(:disabled),
    .kebab.is-open {
      background: color-mix(in srgb, var(--tpi-text) 10%, transparent);
      color: var(--tpi-text);
    }

    .kebab:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    .kebab:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .menu {
      position: fixed;
      left: auto;
      z-index: 1000;
      min-width: 11rem;
      margin: 0;
      padding: 0.25rem;
      list-style: none;
    }

    .tpi-action-dropdown-item {
      width: 100%;
      text-align: left;
    }

    .tpi-action-dropdown-item:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .danger {
      color: var(--tpi-danger);
    }
  `,
})
export class RowActionsMenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Accessible name of the button, e.g. "Acciones de PAR-01". */
  readonly label = input.required<string>();
  /** Entries of the menu, in order. */
  readonly items = input.required<readonly GenericMenuItem[]>();
  /** Blocks the whole menu. */
  readonly disabled = input(false);
  /** Emits the picked entry; disabled entries never emit. */
  readonly itemSelect = output<GenericMenuItem>();

  protected readonly open = signal(false);
  protected readonly position = signal<MenuPosition>({ right: 0, top: 0 });

  protected toggle(): void {
    if (this.open()) {
      this.close();
      return;
    }
    const trigger = this.host.nativeElement.getBoundingClientRect();
    const view = document.documentElement;
    const right = view.clientWidth - trigger.right;
    const menuHeight = this.items().length * ITEM_HEIGHT_PX + MENU_PADDING_PX;
    const fitsBelow = trigger.bottom + MENU_GAP_PX + menuHeight <= view.clientHeight;
    this.position.set(
      fitsBelow
        ? { right, top: trigger.bottom + MENU_GAP_PX }
        : { right, bottom: view.clientHeight - trigger.top + MENU_GAP_PX },
    );
    this.open.set(true);
  }

  protected close(): void {
    if (this.open()) {
      this.open.set(false);
    }
  }

  protected pick(item: GenericMenuItem): void {
    if (item.disabled) {
      return;
    }
    this.close();
    this.itemSelect.emit(item);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }
}
