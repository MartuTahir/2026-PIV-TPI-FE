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

const ARROW_STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

let nextPickerId = 0;

/**
 * Icon choice of an item: a slot tile showing the current icon opens a popover anchored to it with
 * a "Forma" row (every shape the kit draws for the kind) and a "Color" row (the given variants).
 * Each option is drawn with the other choice applied. Each row is a radio group: one tab stop, the
 * arrow keys move and pick. Picking keeps the popover open so both can be tried; Escape or a click
 * outside closes it and the kit returns the focus to the slot.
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

        <p [id]="idBase + '-shape-title'" class="row-title">
          {{ 'marketplace.offerForm.icon.shapeTitle' | t }}
        </p>
        <div class="icon-grid" role="radiogroup" [attr.aria-labelledby]="idBase + '-shape-title'">
          @for (option of shapes(); track option; let index = $index) {
            <button
              type="button"
              genericButton
              variant="quiet"
              class="icon-choice"
              role="radio"
              [class.is-selected]="option === shape()"
              [attr.aria-checked]="option === shape()"
              [tabindex]="option === shapeTabStop() ? 0 : -1"
              (click)="shapeSelect.emit(option)"
              (keydown)="onShapeKeydown($event, index)"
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

        <p [id]="idBase + '-color-title'" class="row-title">
          {{ 'marketplace.offerForm.icon.colorTitle' | t }}
        </p>
        <div class="icon-grid" role="radiogroup" [attr.aria-labelledby]="idBase + '-color-title'">
          @for (option of variants(); track option; let index = $index) {
            <button
              type="button"
              genericButton
              variant="quiet"
              class="icon-choice"
              role="radio"
              [class.is-selected]="option === variant()"
              [attr.aria-checked]="option === variant()"
              [tabindex]="option === variantTabStop() ? 0 : -1"
              (click)="variantSelect.emit(option)"
              (keydown)="onVariantKeydown($event, index)"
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

  /** Prefix of the row title ids, unique per picker so each row names its own group. */
  protected readonly idBase = `item-icon-picker-${++nextPickerId}`;
  protected readonly shapes = computed(() =>
    Array.from({ length: Math.max(1, this.maxShape()) }, (_, index) => index + 1),
  );
  /** Option of each row that takes the Tab key: the picked one, else the first. */
  protected readonly shapeTabStop = computed(() =>
    this.shapes().includes(this.shape()) ? this.shape() : this.shapes()[0],
  );
  protected readonly variantTabStop = computed(() =>
    this.variants().includes(this.variant()) ? this.variant() : this.variants()[0],
  );
  /** Whether the popover with the options is showing. */
  protected readonly open = signal(false);

  protected onShapeKeydown(event: KeyboardEvent, index: number): void {
    const next = arrowTarget(event, index, this.shapes().length);
    if (next === null) return;
    this.shapeSelect.emit(this.shapes()[next]);
    focusRadio(event, next);
  }

  protected onVariantKeydown(event: KeyboardEvent, index: number): void {
    const next = arrowTarget(event, index, this.variants().length);
    if (next === null) return;
    this.variantSelect.emit(this.variants()[next]);
    focusRadio(event, next);
  }
}

/**
 * Index a radio group moves to, as native radios do: arrows step and wrap, Home and End jump to the
 * ends. Selection follows the focus.
 * @param event the key pressed on an option
 * @param index the option it was pressed on
 * @param count options in the group
 * @returns the index to select, or null when the key does not move
 */
function arrowTarget(event: KeyboardEvent, index: number, count: number): number | null {
  const step = ARROW_STEPS[event.key];
  const target =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? count - 1
        : step === undefined
          ? null
          : (index + step + count) % count;
  if (target === null || count === 0) return null;
  event.preventDefault();
  return target;
}

function focusRadio(event: KeyboardEvent, index: number): void {
  const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
  group?.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.focus();
}
