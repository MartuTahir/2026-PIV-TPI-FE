import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/** Position the institutional dropdown without overriding its internal styles. */
@Component({
  selector: 'app-authoring-context-menu',
  imports: [GenericDropdown, TPipe],
  host: {
    '(keydown)': 'onKeydown($event)',
    '(document:pointerdown)': 'onOutsidePointer($event)',
  },
  template: `
    <!-- UI kit extension draft: docs/design/ui-kit-authoring-extensions.md -->
    <generic-dropdown
      #menu
      [label]="'practicalAuthoringV2.create' | t"
      [items]="items()"
      (itemSelect)="picked.emit($event.id)"
    />
  `,
  styles: [':host { display: block; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthoringContextMenuComponent {
  readonly items = input.required<GenericMenuItem[]>();
  readonly picked = output<string>();
  readonly dismissed = output<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly menu = viewChild.required<GenericDropdown>('menu');

  constructor() {
    afterNextRender(() => {
      this.menu().open.set(true);
      afterNextRender(() => this.menuButtons()[0]?.focus(), { injector: this.injector });
    });
  }
  private readonly injector = inject(Injector);

  onOutsidePointer(event: PointerEvent): void {
    if (event.target instanceof Node && !this.host.nativeElement.contains(event.target)) {
      this.dismissed.emit();
    }
  }
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      this.dismissed.emit();
      return;
    }
    const buttons = this.menuButtons();
    const index = buttons.findIndex(button => button === document.activeElement);
    const next =
      event.key === 'ArrowDown'
        ? (index + 1) % buttons.length
        : event.key === 'ArrowUp'
          ? (index - 1 + buttons.length) % buttons.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    buttons[next]?.focus();
  }
  private menuButtons(): HTMLButtonElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ),
    );
  }
}
