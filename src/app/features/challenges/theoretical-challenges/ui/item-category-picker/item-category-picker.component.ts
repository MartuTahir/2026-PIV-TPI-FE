import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { GenericFilterChipOption, GenericFilterChips } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { ItemCategory, MAX_CATEGORIES_PER_ITEM } from '../../data-access/item-category.models';

/**
 * HU110: picks the categories of one question among the professor's. Each category is a toggle
 * button with its name as text, so the choice never depends on color; a live line says how many
 * are chosen. Once the question has the most categories it can hold, the rest are disabled.
 */
@Component({
  selector: 'app-item-category-picker',
  imports: [GenericFilterChips, TPipe],
  template: `
    @if (categories().length === 0) {
      <p class="picker-empty">{{ 'theoryBankUi.categories.pickerEmpty' | t }}</p>
    } @else {
      <generic-filter-chips
        [multiple]="true"
        [label]="label()"
        [options]="options()"
        [value]="chosenValues()"
        (valueChange)="onChange($event)"
      />
      <p class="picker-count" aria-live="polite">
        {{
          (selected().length === 1
            ? 'theoryBankUi.categories.chosenOne'
            : 'theoryBankUi.categories.chosenMany'
          ) | t: { n: selected().length, max: max }
        }}
      </p>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: var(--space-2);
        min-width: 0;
      }

      .picker-empty,
      .picker-count {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemCategoryPickerComponent {
  /** The professor's categories to choose from. */
  readonly categories = input.required<readonly ItemCategory[]>();

  /** Accessible name of the group of categories. */
  readonly label = input.required<string>();

  /** The chosen category ids (two-way). */
  readonly selected = model<number[]>([]);

  /** Most categories a question can be in. */
  protected readonly max = MAX_CATEGORIES_PER_ITEM;

  /** The chosen ids as the chips read them. */
  protected readonly chosenValues = computed(() => this.selected().map(String));

  /** One chip per category; past the limit only the chosen ones stay enabled, to take them out. */
  protected readonly options = computed((): GenericFilterChipOption[] => {
    const chosen = new Set(this.selected());
    const full = chosen.size >= MAX_CATEGORIES_PER_ITEM;
    return this.categories().map(category => ({
      value: String(category.id),
      label: category.name,
      disabled: full && !chosen.has(category.id),
    }));
  });

  /**
   * Keeps the chosen ids that are still categories of the professor.
   * @param values the chosen chip values
   */
  protected onChange(values: string[]): void {
    const known = new Set(this.categories().map(category => category.id));
    this.selected.set(values.map(Number).filter(id => known.has(id)));
  }
}
