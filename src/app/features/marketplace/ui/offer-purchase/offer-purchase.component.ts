import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { describePrice } from '../../data-access/offer-effect.text';
import { PurchaseOutcome } from '../../data-access/purchase-outcome';
import { KeyHintComponent } from '../key-hint/key-hint.component';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';

/** Elements that handle `Enter` on their own: the shortcut never overrides them. */
const SELF_ACTIVATING =
  'button, a[href], input, select, textarea, [contenteditable=""], [contenteditable="true"], [role="button"], [role="link"]';

/**
 * Purchase confirmation area shown in the offer detail modal (US-138).
 *
 * Keyboard: `Enter` confirms the purchase (or closes the result step) and `Esc` cancels,
 * which the modal already handles. Both shortcuts are shown on the buttons and exposed
 * with `aria-keyshortcuts`. `Enter` on another control (e.g. "Cancelar") keeps that
 * control's own action, so it never buys by surprise.
 *
 * Presentational component: the container owns the order request, decides when
 * the purchase is processing or blocked, translates failures into `errorMessage` and
 * renders it only while the dialog is open (the `Enter` shortcut listens on the document).
 */
@Component({
  selector: 'app-offer-purchase',
  standalone: true,
  imports: [GenericButtonStyle, GenericCallout, KeyHintComponent, PurchaseButtonComponent, TPipe],
  host: { '(document:keydown.enter)': 'onEnter($event)' },
  template: `
    @if (outcome()) {
      <div class="actions">
        <button
          #doneButton
          genericButton
          variant="primary"
          size="md"
          type="button"
          aria-keyshortcuts="Enter"
          (click)="done.emit()"
        >
          {{ 'marketplace.shop.done' | t }}
          <app-key-hint [key]="'marketplace.shop.keyEnter' | t" />
        </button>
      </div>
    } @else {
      @if (errorMessage(); as message) {
        <generic-callout tone="danger" [title]="'marketplace.shop.purchaseFailedTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      }

      <div class="actions">
        <button
          genericButton
          variant="quiet"
          size="md"
          type="button"
          aria-keyshortcuts="Escape"
          (click)="cancelled.emit()"
        >
          {{ 'marketplace.shop.cancel' | t }}
          <app-key-hint [key]="'marketplace.shop.keyEscape' | t" />
        </button>
        <app-purchase-button
          [label]="label()"
          [processing]="processing()"
          [disabled]="disabled()"
          keyShortcut="Enter"
          [keyHint]="'marketplace.shop.keyEnter' | t"
          [initialFocus]="true"
          (purchase)="purchase.emit()"
        />
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      flex: 1;
      gap: 0.75rem;
    }

    generic-callout {
      justify-self: stretch;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferPurchaseComponent {
  private readonly i18n = inject(I18nPort);

  /** True while the order request is in flight or the order is PROCESSING. */
  readonly processing = input(false);

  /** Blocks the purchase for other reasons (e.g. unavailable offer, another purchase running). */
  readonly disabled = input(false);

  /** Student-facing reason of the last failed attempt, if any. */
  readonly errorMessage = input<string | null>(null);

  /** Price in coins, shown on the confirm action. */
  readonly price = input<number | null>(null);

  /** Result of the finished order: switches the actions to the single "Listo" button. */
  readonly outcome = input<PurchaseOutcome | null>(null);

  /** Emitted when the student confirms the purchase. */
  readonly purchase = output<void>();

  /** Emitted when the student backs out from the modal. */
  readonly cancelled = output<void>();

  /** Emitted when the student closes the result step. */
  readonly done = output<void>();

  private readonly doneButton = viewChild<ElementRef<HTMLButtonElement>>('doneButton');

  protected readonly label = computed(() => {
    this.i18n.lang();
    const price = this.price();
    return price === null
      ? this.i18n.t('marketplace.shop.confirmPurchase')
      : this.i18n.t('marketplace.shop.buyFor', { price: describePrice(this.i18n, price) });
  });

  private readonly canPurchase = computed(() => !this.processing() && !this.disabled());

  constructor() {
    // The confirm button disappears with the result step, so focus moves to "Listo" with it.
    afterRenderEffect(() => this.doneButton()?.nativeElement.focus());
  }

  protected onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.defaultPrevented || key.repeat || key.isComposing) {
      return;
    }
    if (key.target instanceof Element && key.target.closest(SELF_ACTIVATING)) {
      return;
    }
    if (this.outcome()) {
      key.preventDefault();
      this.done.emit();
    } else if (this.canPurchase()) {
      key.preventDefault();
      this.purchase.emit();
    }
  }
}
