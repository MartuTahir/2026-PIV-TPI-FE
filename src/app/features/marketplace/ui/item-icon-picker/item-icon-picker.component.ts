import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
  GenericPopover,
  ItemIconVariant,
  ItemKind,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Icon choice of an item: a slot tile showing the current icon opens a popover anchored to it with
 * a "Forma" row (every shape the kit draws for the kind) and a "Color" row (the given variants).
 * Each option is drawn with the other choice applied. Picking keeps the popover open so both can
 * be tried; Escape or a click outside closes it and the kit returns the focus to the slot.
 * Presentational: emits the picked shape and variant.
 */
@Component({
  selector: 'app-item-icon-picker',
  standalone: true,
  imports: [GenericButtonStyle, GenericIcon, GenericItemIcon, GenericPopover, TPipe],
  template: `
    <!-- The slot sits at the right of its pane: the panel opens below it, towards the left. -->
    <generic-popover
      [triggerLabel]="
        'marketplace.offerForm.icon.changeAria'
          | t
            : {
                shape: shape(),
                color: ('marketplace.offerForm.icon.variants.' + variant() | t),
              }
      "
      [panelLabel]="'marketplace.offerForm.icon.panelTitle' | t"
      placement="bottom"
      alignment="end"
      [width]="440"
      [viewportMargin]="16"
      [(open)]="open"
    >
      <span popoverTrigger class="icon-slot">
        <span class="slot-art">
          <generic-item-icon [kind]="kind()" [tier]="shape()" [variant]="variant()" [size]="40" />
        </span>
        <span class="slot-edit" aria-hidden="true">
          <generic-icon name="edit" [size]="11" />
        </span>
        <span class="slot-caption" aria-hidden="true">
          {{ 'marketplace.offerForm.icon.label' | t }}
        </span>
      </span>

      <div class="icon-panel">
        <p class="panel-title" aria-hidden="true">
          {{ 'marketplace.offerForm.icon.panelTitle' | t }}
        </p>
        <p class="panel-note">{{ 'marketplace.offerForm.icon.panelNote' | t }}</p>

        <p id="icon-shape-title" class="row-title">
          {{ 'marketplace.offerForm.icon.shapeTitle' | t }}
        </p>
        <div class="icon-grid" role="group" aria-labelledby="icon-shape-title">
          @for (option of shapes(); track option) {
            <button
              type="button"
              genericButton
              variant="quiet"
              class="icon-choice"
              [class.is-selected]="option === shape()"
              [attr.aria-pressed]="option === shape()"
              (click)="shapeSelect.emit(option)"
            >
              <span class="choice-art">
                <generic-item-icon
                  [kind]="kind()"
                  [tier]="option"
                  [variant]="variant()"
                  [size]="40"
                />
              </span>
              <span class="choice-name">
                {{ 'marketplace.offerForm.icon.shapeOption' | t: { n: option } }}
              </span>
              @if (option === shape()) {
                <span class="choice-check" aria-hidden="true">
                  <generic-icon name="check" [size]="12" />
                </span>
              }
            </button>
          }
        </div>

        <p id="icon-color-title" class="row-title">
          {{ 'marketplace.offerForm.icon.colorTitle' | t }}
        </p>
        <div class="icon-grid" role="group" aria-labelledby="icon-color-title">
          @for (option of variants(); track option) {
            <button
              type="button"
              genericButton
              variant="quiet"
              class="icon-choice"
              [class.is-selected]="option === variant()"
              [attr.aria-pressed]="option === variant()"
              (click)="variantSelect.emit(option)"
            >
              <span class="choice-art">
                <generic-item-icon
                  [kind]="kind()"
                  [tier]="shape()"
                  [variant]="option"
                  [size]="40"
                />
              </span>
              <span class="choice-name">
                {{ 'marketplace.offerForm.icon.variants.' + option | t }}
              </span>
              @if (option === variant()) {
                <span class="choice-check" aria-hidden="true">
                  <generic-icon name="check" [size]="12" />
                </span>
              }
            </button>
          }
        </div>
      </div>
    </generic-popover>
  `,
  styleUrl: './item-icon-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemIconPickerComponent {
  readonly kind = input.required<ItemKind>();
  /** How many shapes the kit draws for the kind. */
  readonly maxShape = input(1);
  /** Colours to offer, in order. */
  readonly variants = input<readonly ItemIconVariant[]>([]);
  /** Picked shape, as the kit's `tier`. */
  readonly shape = input(1);
  /** Picked colour. */
  readonly variant = input<ItemIconVariant>('default');
  readonly shapeSelect = output<number>();
  readonly variantSelect = output<ItemIconVariant>();

  protected readonly shapes = computed(() =>
    Array.from({ length: Math.max(1, this.maxShape()) }, (_, index) => index + 1),
  );
  /** Whether the popover with the options is showing. */
  protected readonly open = signal(false);
}
