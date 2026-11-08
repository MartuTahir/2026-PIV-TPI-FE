import { Directive, ElementRef, afterEveryRender, inject } from '@angular/core';

/**
 * Keyboard of the kit's cards/list toggle (`generic-view-toggle`), as one radio group: Tab stops
 * only on the option in use, ← picks the cards and → picks the list, and the focus follows.
 * The kit gives each option its own Tab stop and no arrow keys; this directive covers it until the
 * kit does it itself (TODO(ui-kit#392)).
 */
@Directive({
  selector: 'generic-view-toggle[appViewToggleKeys]',
  standalone: true,
  host: { '(keydown)': 'onKeydown($event)' },
})
export class ViewToggleKeysDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // The kit renders the pressed state: after each render, only the pressed option keeps Tab.
    afterEveryRender({
      write: () => {
        const options = this.options();
        const pressed = options.find(option => option.getAttribute('aria-pressed') === 'true');
        for (const option of options) {
          option.tabIndex = !pressed || option === pressed ? 0 : -1;
        }
      },
    });
  }

  protected onKeydown(event: KeyboardEvent): void {
    const index = event.key === 'ArrowLeft' ? 0 : event.key === 'ArrowRight' ? 1 : -1;
    const option = this.options()[index];
    if (!option) return;
    event.preventDefault();
    if (option.getAttribute('aria-pressed') !== 'true') option.click();
    option.focus();
  }

  /** The two options of the kit's toggle, cards first. */
  private options(): HTMLButtonElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLButtonElement>('button'));
  }
}
