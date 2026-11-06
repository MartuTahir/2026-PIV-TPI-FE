import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
  GenericPopover,
  GenericTooltip,
  ItemIconVariant,
  ItemKind,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/** How long the pointer rests on a shape before its name shows; the kit's tooltip has no delay. */
const TIP_DELAY_MS = 500;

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
 * outside closes it and the kit returns the focus to the slot. For kinds with named shapes, like
 * chests, a shape shows only its drawing and says its name in a tooltip.
 * Presentational: emits the picked shape and variant.
 */
@Component({
  selector: 'app-item-icon-picker',
  standalone: true,
  imports: [
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    GenericPopover,
    GenericTooltip,
    TPipe,
  ],
  template: `
    <!-- The slot sits at the right of its pane: the panel opens below it, towards the left. -->
    <generic-popover
      [triggerLabel]="
        (shapeName(shape())
          ? 'marketplace.chests.iconChangeAria'
          : 'marketplace.offerForm.icon.changeAria'
        )
          | t
            : {
                shape: shapeName(shape()) || shape(),
                color: ('marketplace.offerForm.icon.variants.' + variant() | t),
              }
      "
      [panelLabel]="'marketplace.offerForm.icon.panelTitle' | t"
      placement="bottom"
      alignment="end"
      [width]="440"
      [viewportMargin]="16"
      [(open)]="open"
      (opened)="focusPickedShape()"
    >
      <span popoverTrigger class="icon-slot">
        <span class="slot-art">
          <generic-item-icon
            [kind]="kindOf(shape())"
            [tier]="shape()"
            [variant]="variant()"
            [size]="40"
          />
        </span>
        <span class="slot-edit" aria-hidden="true">
          <generic-icon name="edit" [size]="11" />
        </span>
        <span class="slot-caption" aria-hidden="true">
          {{ 'marketplace.offerForm.icon.label' | t }}
        </span>
      </span>

      <div class="icon-panel" [class.has-six-columns]="hasSixColumns()">
        <p class="panel-title" aria-hidden="true">
          {{ 'marketplace.offerForm.icon.panelTitle' | t }}
        </p>
        <p class="panel-note">{{ noteKey() | t }}</p>

        <p [id]="idBase + '-shape-title'" class="row-title">
          {{ 'marketplace.offerForm.icon.shapeTitle' | t }}
        </p>
        <div class="icon-grid" role="radiogroup" [attr.aria-labelledby]="idBase + '-shape-title'">
          @for (option of shapes(); track option; let index = $index) {
            <generic-tooltip
              class="choice-tip"
              position="top"
              [text]="shapeName(option)"
              [disabled]="tipShape() !== option"
              (pointerenter)="showTipSoon(option)"
              (pointerleave)="cancelTip()"
              (focusin)="onTipFocus($event, option)"
            >
              <button
                type="button"
                genericButton
                variant="quiet"
                class="icon-choice"
                role="radio"
                [class.is-selected]="option === shape()"
                [attr.aria-checked]="option === shape()"
                [attr.aria-label]="shapeName(option) || null"
                [tabindex]="option === shapeTabStop() ? 0 : -1"
                (click)="shapeSelect.emit(option)"
                (keydown)="onShapeKeydown($event, index)"
              >
                <span class="choice-art">
                  <generic-item-icon
                    [kind]="kindOf(option)"
                    [tier]="option"
                    [variant]="variant()"
                    [size]="40"
                  />
                </span>
                @if (!shapeName(option)) {
                  <span class="choice-name">
                    {{ 'marketplace.offerForm.icon.shapeOption' | t: { n: option } }}
                  </span>
                }
                @if (option === shape()) {
                  <span class="choice-check" aria-hidden="true">
                    <generic-icon name="check" [size]="12" />
                  </span>
                }
              </button>
            </generic-tooltip>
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
                  [kind]="kindOf(shape())"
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
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private tipTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.tipTimer));
    effect(() => {
      if (!this.tips().some(tip => tip.visible())) this.tipShape.set(null);
    });
  }

  readonly kind = input.required<ItemKind>();
  /** How many shapes the kit draws for the kind. */
  readonly maxShape = input(1);
  /**
   * For items the kit draws as one kind per shape, like chests: the kind of each shape, in order.
   * Replaces `kind` and `maxShape` when it is not empty.
   */
  readonly shapeKinds = input<readonly ItemKind[]>([]);
  /**
   * Dictionary keys of the shape names, in order. A named shape shows only its drawing and says
   * its name in a tooltip; without names each one is labelled "Forma N".
   */
  readonly shapeNameKeys = input<readonly string[]>([]);
  /** Dictionary key of the note that says where the choice is kept. */
  readonly noteKey = input('marketplace.offerForm.icon.panelNote');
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
    Array.from(
      { length: this.shapeKinds().length || Math.max(1, this.maxShape()) },
      (_, index) => index + 1,
    ),
  );
  /** Both rows keep the same columns, so a shape and a colour line up. */
  protected readonly hasSixColumns = computed(
    () => this.shapes().length > 5 || this.variants().length > 5,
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
  /** Shape whose name may show; the next one waits again once the kit closes this one. */
  protected readonly tipShape = signal<number | null>(null);
  private readonly tips = viewChildren(GenericTooltip);

  /**
   * The kit focuses the panel when it opens; the keyboard goes on to the picked shape instead, so
   * the arrow keys work at once (#14228). Escape still closes and returns to the slot.
   */
  protected focusPickedShape(): void {
    afterNextRender(
      () =>
        this.document
          .querySelector<HTMLElement>(
            `[aria-labelledby="${this.idBase}-shape-title"] [role="radio"][tabindex="0"]`,
          )
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  protected shapeName(shape: number): string {
    const key = this.shapeNameKeys()[shape - 1];
    return key ? this.i18n.t(key) : '';
  }

  protected showTipSoon(shape: number): void {
    this.cancelTip();
    this.tipTimer = setTimeout(() => this.tipShape.set(shape), TIP_DELAY_MS);
  }

  /** Only stops a pending name: one on screen is closed by the kit, so it can still be hovered. */
  protected cancelTip(): void {
    clearTimeout(this.tipTimer);
  }

  /** The keyboard shows the name at once; a focus that follows a click waits like any hover. */
  protected onTipFocus(event: FocusEvent, shape: number): void {
    if ((event.target as HTMLElement).matches(':focus-visible')) {
      this.cancelTip();
      this.tipShape.set(shape);
    }
  }

  protected kindOf(shape: number): ItemKind {
    return this.shapeKinds()[shape - 1] ?? this.kind();
  }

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
