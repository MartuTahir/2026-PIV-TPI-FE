import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import { GenericFilterChipOption, GenericFilterChips, GenericSearchField } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ItemCategory, MAX_CATEGORIES_PER_ITEM } from '../../data-access/item-category.models';

/** Up to this many categories they are all shown; with more, they are found by searching. */
export const SEARCH_FROM = 12;

/** Categories offered at once, so the list never pushes the form out of the window. */
export const VISIBLE_MATCHES = 4;

/** Lowercase and without accents, so «logica» finds «Lógica». */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * HU110: picks the categories of one question among the professor's, who may have a hundred.
 * Everything stays on the page, with no dropdown or modal: the chosen categories come first,
 * followed by the most used ones while the search is empty, or by the first matches while
 * searching (all of them, when they are few). A line under them always says what is shown and how
 * to find the rest. Each category is a toggle button with its name as text, so the choice never
 * depends on color; a live line says how many are chosen. Once the question has the most
 * categories it can hold, the rest are disabled.
 */
@Component({
  selector: 'app-item-category-picker',
  imports: [GenericFilterChips, GenericSearchField, TPipe],
  template: `
    @if (categories().length === 0) {
      @if (heading()) {
        <h2 class="picker-heading">{{ heading() }}</h2>
      }
      <p class="picker-empty">{{ 'theoryBankUi.categories.pickerEmpty' | t }}</p>
    } @else {
      <!-- Title, search and how many are chosen share one row, to keep the form short. -->
      <div class="picker-head">
        @if (heading()) {
          <h2 class="picker-heading">{{ heading() }}</h2>
        }
        @if (searchable()) {
          <generic-search-field
            class="picker-search"
            size="sm"
            [label]="'theoryBankUi.categories.searchLabel' | t"
            [placeholder]="
              'theoryBankUi.categories.searchPlaceholder' | t: { n: categories().length }
            "
            [clearLabel]="'theoryBankUi.categories.searchClear' | t"
            [(value)]="query"
          />
        }
        <p class="picker-count" aria-live="polite">
          {{ 'theoryBankUi.categories.chosenCount' | t: { n: selected().length, max: max } }}
        </p>
      </div>
      <generic-filter-chips
        [multiple]="true"
        [label]="label()"
        [options]="options()"
        [value]="chosenValues()"
        (valueChange)="onChange($event)"
      />
      @if (searchable()) {
        <!-- What the chips show and how to find the rest, so the search is never a guess. -->
        <p class="picker-hint" aria-live="polite">{{ hint() }}</p>
      }
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: var(--space-2);
        min-width: 0;
      }

      .picker-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
      }

      .picker-heading {
        margin: 0;
        font-size: var(--fs-body);
        font-weight: 600;
      }

      .picker-search {
        flex: 1 1 12rem;
        min-width: 0;
      }

      .picker-count {
        margin-left: auto;
      }

      .picker-empty,
      .picker-hint,
      .picker-count {
        margin-block: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemCategoryPickerComponent {
  private readonly i18n = inject(I18nPort);

  /** The professor's categories to choose from. */
  readonly categories = input.required<readonly ItemCategory[]>();

  /** Visible title, on the same row as the search; none when the page already titles it. */
  readonly heading = input('');

  /** Accessible name of the group of categories. */
  readonly label = input.required<string>();

  /** The chosen category ids (two-way). */
  readonly selected = model<number[]>([]);

  /** Most categories a question can be in. */
  protected readonly max = MAX_CATEGORIES_PER_ITEM;

  /** Too many categories to show them all: they are found by searching. */
  protected readonly searchable = computed(() => this.categories().length > SEARCH_FROM);

  /** What the professor typed to find a category. */
  protected readonly query = signal('');

  /** The categories not chosen yet that match the search, in the professor's order. */
  protected readonly matches = computed((): readonly ItemCategory[] => {
    const chosen = new Set(this.selected());
    const query = normalize(this.query());
    return this.categories().filter(
      category => !chosen.has(category.id) && normalize(category.name).includes(query),
    );
  });

  /** Whether the professor is searching, not just looking at the suggestions. */
  private readonly searching = computed(() => this.query().trim() !== '');

  /**
   * The categories offered to choose: all when they are few; else the first matches of the
   * search, or the most used ones while it is empty.
   */
  private readonly offered = computed((): readonly ItemCategory[] => {
    if (!this.searchable()) {
      return this.matches();
    }
    if (this.searching()) {
      return this.matches().slice(0, VISIBLE_MATCHES);
    }
    return [...this.matches()]
      .sort((a, b) => b.itemCount - a.itemCount || a.name.localeCompare(b.name))
      .slice(0, VISIBLE_MATCHES);
  });

  /** What the chips show and how to find the rest. */
  protected readonly hint = computed(() => {
    this.i18n.lang();
    const shown = this.offered().length;
    const total = this.categories().length;
    if (!this.searching()) {
      return shown > 0
        ? this.i18n.t('theoryBankUi.categories.suggestedHint', { shown, total })
        : this.i18n.t('theoryBankUi.categories.searchHint', { total });
    }
    const q = this.query().trim();
    const n = this.matches().length;
    if (n === 0) {
      // Only the chosen ones may match: they are already in sight.
      const chosen = new Set(this.selected());
      const anyChosen = this.categories().some(
        category => chosen.has(category.id) && normalize(category.name).includes(normalize(q)),
      );
      return this.i18n.t(`theoryBankUi.categories.${anyChosen ? 'matchesAll' : 'noMatch'}`, { q });
    }
    return shown < n
      ? this.i18n.t('theoryBankUi.categories.matchesSome', { hidden: n - shown, q })
      : this.i18n.t('theoryBankUi.categories.matchesAll', { q });
  });

  /** The chosen ids as the chips read them. */
  protected readonly chosenValues = computed(() => this.selected().map(String));

  /**
   * The chosen categories first, then the offered ones. Past the limit only the chosen ones
   * stay enabled, to take them out.
   */
  protected readonly options = computed((): GenericFilterChipOption[] => {
    const chosen = new Set(this.selected());
    const full = chosen.size >= MAX_CATEGORIES_PER_ITEM;
    const picked = this.categories().filter(category => chosen.has(category.id));
    const offered = this.offered();
    return [
      ...picked.map(category => ({ value: String(category.id), label: category.name })),
      ...offered.map(category => ({
        value: String(category.id),
        label: category.name,
        disabled: full,
      })),
    ];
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
