import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButtonStyle, GenericIcon, GenericPopover, ItemKind } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { iconVariants } from './item-icon-variants';
import { ItemVariantSpriteComponent } from './item-variant-sprite.component';

/**
 * Icon choice of an item: a slot tile showing the current icon opens a popover anchored to it with
 * every colour variant of the item's kit sprite, drawn at the item's tier. Picking one closes the
 * popover and the kit returns the focus to the slot, as it does on Escape.
 * Presentational: emits the picked variant id and renders nothing for a kind without variants.
 */
@Component({
  selector: 'app-item-icon-picker',
  standalone: true,
  imports: [GenericButtonStyle, GenericIcon, GenericPopover, ItemVariantSpriteComponent, TPipe],
  template: `
    @if (variants().length) {
      <!-- The slot sits at the right of its pane: the panel opens below it, towards the left. -->
      <generic-popover
        [triggerLabel]="
          'marketplace.offerForm.icon.changeAria'
            | t: { name: ('marketplace.offerForm.icon.variants.' + selected() | t) }
        "
        [panelLabel]="'marketplace.offerForm.icon.panelTitle' | t"
        placement="bottom"
        alignment="end"
        [width]="400"
        [viewportMargin]="16"
        [(open)]="open"
      >
        <span popoverTrigger class="icon-slot">
          <span class="slot-art">
            <app-item-variant-sprite
              [kind]="kind()"
              [variant]="selected()"
              [tier]="tier()"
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

        <div class="icon-panel">
          <p class="panel-title" aria-hidden="true">
            {{ 'marketplace.offerForm.icon.panelTitle' | t }}
          </p>
          <p class="panel-note">{{ 'marketplace.offerForm.icon.panelNote' | t }}</p>
          <div
            class="icon-grid"
            role="group"
            [attr.aria-label]="'marketplace.offerForm.icon.label' | t"
          >
            @for (id of variants(); track id) {
              <button
                type="button"
                genericButton
                variant="quiet"
                class="icon-choice"
                [class.is-selected]="id === selected()"
                [attr.aria-pressed]="id === selected()"
                (click)="pick(id)"
              >
                <span class="choice-art">
                  <app-item-variant-sprite
                    [kind]="kind()"
                    [variant]="id"
                    [tier]="tier()"
                    [size]="48"
                  />
                </span>
                <span class="choice-name">
                  {{ 'marketplace.offerForm.icon.variants.' + id | t }}
                </span>
                @if (id === selected()) {
                  <span class="choice-check" aria-hidden="true">
                    <generic-icon name="check" [size]="12" />
                  </span>
                }
              </button>
            }
          </div>
        </div>
      </generic-popover>
    }
  `,
  styleUrl: './item-icon-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemIconPickerComponent {
  readonly kind = input.required<ItemKind>();
  /** Strength tier the sprites are drawn at, as on the item's card. */
  readonly tier = input(1);
  /** Id of the picked variant. */
  readonly selected = input('');
  readonly variantSelect = output<string>();

  protected readonly variants = computed(() => iconVariants(this.kind()));
  /** Whether the popover with the options is showing. */
  protected readonly open = signal(false);

  protected pick(id: string): void {
    this.variantSelect.emit(id);
    this.open.set(false);
  }
}
