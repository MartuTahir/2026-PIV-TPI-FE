import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

/**
 * Question shown inside the parameter edit panel, above its buttons, while the form is locked.
 * The admin must accept or go back before anything else happens. It is inline on purpose: a
 * full-screen modal pulled the admin out of the panel they were editing.
 *
 * The safe option (go back) takes the focus when the question appears, so pressing Enter by
 * mistake does not discard anything. The message is projected by the parent.
 */
@Component({
  selector: 'app-parameter-confirm-dialog',
  standalone: true,
  imports: [GenericButton, GenericCallout],
  template: `
    <section class="inline-confirm" role="alertdialog" [attr.aria-label]="title()">
      <generic-callout tone="warning" [title]="title()">
        <div class="inline-confirm-body">
          <ng-content />
        </div>
        <div class="actions">
          <generic-button type="button" variant="ghost" (click)="cancelled.emit()">
            {{ cancelLabel() }}
          </generic-button>
          <generic-button type="button" [variant]="confirmVariant()" (click)="confirmed.emit()">
            {{ confirmLabel() }}
          </generic-button>
        </div>
      </generic-callout>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .inline-confirm-body {
      display: grid;
      gap: 0.5rem;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.75rem;
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterConfirmDialogComponent {
  /** Question or situation the dialog is about. */
  readonly title = input.required<string>();

  /** Label of the button that goes ahead with the action. */
  readonly confirmLabel = input.required<string>();

  /** Label of the safe button that goes back to editing. */
  readonly cancelLabel = input.required<string>();

  /** Look of the confirm button: `danger` when it throws something away. */
  readonly confirmVariant = input<'gold' | 'danger' | 'primary'>('gold');

  /** Emitted when the admin accepts and wants to go ahead. */
  readonly confirmed = output<void>();

  /** Emitted when the admin goes back to editing. */
  readonly cancelled = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    // The first button in the markup is the safe one.
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLButtonElement>('button')?.focus(),
      { injector: this.injector },
    );
  }
}
