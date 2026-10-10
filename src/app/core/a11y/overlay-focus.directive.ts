import { FocusTrap, FocusTrapFactory } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  Injector,
  untracked,
} from '@angular/core';
import { GenericDrawer, GenericModal } from '@2026-p4-fe/ui';

/**
 * The element a pointer most recently went down on, anywhere in the app.
 *
 * Safari does not move focus to a `<button>` on click (only on `Tab` or an explicit
 * `.focus()` call), so `document.activeElement` can still be `<body>` right when an
 * overlay opens from a button click. `pointerdown` fires before that click, on the
 * real target, so it survives Safari's quirk; it is also a cheaper, synchronous
 * source of truth than trying to read focus back out of a `click` handler.
 */
let lastPointerTarget: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    event => {
      lastPointerTarget = event.target instanceof HTMLElement ? event.target : null;
    },
    { capture: true },
  );
}

/**
 * Focus management for `<generic-modal>` and `<generic-drawer>`.
 *
 * The library overlays set `role="dialog"` and close on `Esc`, but they do not move focus.
 * This directive is applied automatically to every overlay in a template whose component
 * imports it, so no markup change is needed:
 *
 * - on open, focus goes to the first interactive element (or to `[cdkFocusInitial]` when the
 *   overlay marks a safer default, e.g. the cancel button of a destructive confirmation);
 * - while open, `Tab` / `Shift+Tab` cycle inside the overlay;
 * - on close (or when the overlay is destroyed while open) focus returns to the element that
 *   had it before opening, i.e. the trigger.
 *
 * TODO(ui-kit): remove once `GenericModal` / `GenericDrawer` manage focus themselves.
 */
@Directive({ selector: 'generic-modal, generic-drawer' })
export class OverlayFocusDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly focusTrapFactory = inject(FocusTrapFactory);
  private readonly overlay =
    inject(GenericModal, { self: true, optional: true }) ??
    inject(GenericDrawer, { self: true, optional: true });

  private trap: FocusTrap | null = null;
  private trigger: HTMLElement | null = null;
  private active = false;

  constructor() {
    effect(() => {
      const isOpen = this.overlay?.open() ?? false;
      untracked(() => (isOpen ? this.activate() : this.deactivate()));
    });
    inject(DestroyRef).onDestroy(() => this.deactivate());
  }

  private activate(): void {
    if (this.active) {
      return;
    }
    this.active = true;
    // The trigger still owns focus here: the overlay has not rendered yet. Fall back to
    // the last pointerdown target when activeElement is still <body> (Safari button
    // clicks, a trigger row that re-rendered) so focus still has somewhere to return to.
    const active = this.document.activeElement as HTMLElement | null;
    this.trigger = active && active !== this.document.body ? active : lastPointerTarget;
    afterNextRender(
      () => {
        if (!this.active) {
          return;
        }
        this.trap = this.focusTrapFactory.create(this.host.nativeElement);
        void this.trap.focusInitialElementWhenReady();
      },
      { injector: this.injector },
    );
  }

  private deactivate(): void {
    if (!this.active) {
      return;
    }
    this.active = false;
    this.trap?.destroy();
    this.trap = null;
    const trigger = this.trigger;
    this.trigger = null;
    if (trigger && trigger !== this.document.body && trigger.isConnected) {
      trigger.focus();
    }
  }
}
