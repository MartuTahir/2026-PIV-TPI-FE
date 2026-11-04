import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import {
  GenericFilterChipOption,
  GenericFilterChips,
  GenericPagination,
  GenericPopover,
  GenericSearchField,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import {
  ItemCategory,
  MAX_CATEGORIES_PER_ITEM,
  categoryLabels,
  inTreeOrder,
} from '../../data-access/item-category.models';
import { THEORY_HELP_TOPICS } from '../../help-topics';

/** Up to this many categories they are all shown; with more, they are found by searching. */
export const SEARCH_FROM = 12;

/** Chosen categories in sight at most; the rest are listed in the «+N» panel beside them. */
export const VISIBLE_CHOSEN = 6;

/** Categories offered at once, so the list never pushes the form out of the window. */
export const VISIBLE_MATCHES = 4;

/** Few categories (no search): this many are offered per page, with arrows to see the rest. */
export const OFFERED_PER_PAGE = 4;

/**
 * Lowercase, without accents and with every dash as a hyphen, so «logica» finds «Lógica» and
 * «java -» finds «Java – básico» (names often carry an en dash the keyboard does not type).
 */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\p{Dash_Punctuation}|−/gu, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

/**
 * HU110: picks the categories of one question among the professor's, who may have a hundred.
 * Everything stays on the page, with no dropdown or modal: the chosen categories come first,
 * (six at most; the rest in a «+N» panel beside them), followed by the most used ones while the search is empty, or by the first matches while
 * searching (all of them, when they are few). While searching, a short line says how many more
 * match or that nothing does; the help beside the heading explains the rest. Each category is a toggle button with its name as text, so the choice never
 * depends on color; a live line says how many are chosen. Once the question has the most
 * categories it can hold, the rest are disabled.
 */
@Component({
  selector: 'app-item-category-picker',
  imports: [
    GenericFilterChips,
    GenericPagination,
    GenericPopover,
    GenericSearchField,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    @if (ordered().length === 0) {
      @if (heading()) {
        <!-- The help sits beside the heading, never inside it, so the heading keeps its name. -->
        <div class="picker-title">
          <h2 class="picker-heading">{{ heading() }}</h2>
          <app-help-hint [topic]="help.categories" [iconSize]="20" />
        </div>
      }
      <p class="picker-empty">{{ 'theoryBankUi.categories.pickerEmpty' | t }}</p>
    } @else {
      <!-- Title, search and how many are chosen share one row, to keep the form short. -->
      <div class="picker-head">
        @if (heading()) {
          <div class="picker-title">
            <h2 class="picker-heading">{{ heading() }}</h2>
            <app-help-hint [topic]="help.categories" [iconSize]="20" />
          </div>
        }
        @if (searchable()) {
          <generic-search-field
            class="picker-search"
            size="sm"
            [label]="'theoryBankUi.categories.searchLabel' | t"
            [placeholder]="'theoryBankUi.categories.searchPlaceholder' | t: { n: ordered().length }"
            [clearLabel]="'theoryBankUi.categories.searchClear' | t"
            [(value)]="query"
          />
        }
        <!-- Green, then yellow and red as the question nears the most categories it can hold. -->
        <p class="picker-count" [class]="'picker-count is-' + fill()" aria-live="polite">
          {{ 'theoryBankUi.categories.chosenCount' | t: { n: chosen().length, max: max } }}
          <span class="tpi-sr-only">{{ 'theoryBankUi.categories.chosenSuffix' | t }}</span>
        </p>
      </div>
      <!-- A few chosen ones in sight; past them, «+N» opens every chosen one, to take any out. -->
      <div class="picker-chips">
        <generic-filter-chips
          [multiple]="true"
          [label]="label()"
          [options]="options()"
          [value]="visibleValues()"
          (valueChange)="onChange($event)"
        />
        @if (pageCount() > 1) {
          <!-- The offered categories do not fit in one row: arrows go through them by pages. -->
          <generic-pagination
            class="picker-pager"
            [page]="pageIndex()"
            [pageSize]="offeredPerPage"
            [pageSizeOptions]="noPageSizeChoices"
            [total]="offeredCount()"
            [noun]="'theoryBankUi.categories.rowAction' | t"
            [showSummary]="false"
            [navLabel]="'common.pagination.nav' | t"
            [previousLabel]="'theoryBankUi.categories.prevPage' | t"
            [nextLabel]="'theoryBankUi.categories.nextPage' | t"
            [pageLabel]="'common.pagination.page' | t"
            (pageChange)="turnPageTo($event)"
          />
        }
        <!-- More matches than the suggestions: «+N» lists them all, so nothing is a guess. -->
        @if (moreMatches() > 0) {
          <generic-popover
            placement="bottom"
            [width]="360"
            [triggerLabel]="
              'theoryBankUi.categories.moreMatchesLabel'
                | t: { n: moreMatches(), q: query().trim() }
            "
            [panelLabel]="'theoryBankUi.categories.matchesTitle' | t: { q: query().trim() }"
          >
            <span popoverTrigger class="more-chip">
              {{ 'theoryBankUi.categories.moreToChoose' | t: { n: moreMatches() } }}
            </span>
            <div class="chosen-panel">
              <p class="chosen-title">
                {{ 'theoryBankUi.categories.matchesTitle' | t: { q: query().trim() } }}
              </p>
              <generic-filter-chips
                [multiple]="true"
                [label]="'theoryBankUi.categories.matchesTitle' | t: { q: query().trim() }"
                [options]="allMatchOptions()"
                [value]="chosenValues()"
                (valueChange)="onMatchesChange($event)"
              />
            </div>
          </generic-popover>
        }
        @if (hiddenChosen().length > 0) {
          <generic-popover
            placement="bottom"
            [width]="360"
            [triggerLabel]="
              'theoryBankUi.categories.moreChosenLabel' | t: { n: hiddenChosen().length }
            "
            [panelLabel]="'theoryBankUi.categories.chosenTitle' | t"
          >
            <span popoverTrigger class="more-chip more-chosen">
              {{ 'theoryBankUi.categories.moreChosen' | t: { n: hiddenChosen().length } }}
            </span>
            <div class="chosen-panel">
              <p class="chosen-title">{{ 'theoryBankUi.categories.chosenTitle' | t }}</p>
              <generic-filter-chips
                [multiple]="true"
                [label]="'theoryBankUi.categories.chosenTitle' | t"
                [options]="chosenOptions()"
                [value]="chosenValues()"
                (valueChange)="onChosenChange($event)"
              />
            </div>
          </generic-popover>
        }
      </div>
      <!-- Only while searching, and only when nothing matches. -->
      <p class="picker-hint" aria-live="polite">{{ hint() }}</p>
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

      .picker-title {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: var(--space-1);
      }

      /* The chips start at the left under the heading, the «+N» triggers right after them. */
      .picker-chips {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-start;
        align-items: flex-start;
        gap: var(--space-2);
        min-width: 0;
      }

      .picker-chips > generic-filter-chips {
        display: block;
        width: fit-content;
        max-width: 100%;
      }

      .picker-pager {
        display: inline-flex;
        align-items: center;
      }

      /* Looks like one more chip: the trigger of a panel with more categories. */
      .more-chip {
        display: inline-flex;
        align-items: center;
        padding: var(--space-1) var(--space-3);
        border: 1px dashed var(--tpi-border);
        border-radius: var(--tpi-radius-md);
        color: var(--tpi-text);
        font-weight: 600;
      }

      .chosen-panel {
        display: grid;
        gap: var(--space-3);
        padding: var(--space-3) var(--space-4);
      }

      .chosen-title {
        margin: 0;
        font-weight: 600;
      }

      .picker-hint:empty {
        display: none;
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

      /* Heading and counter on one line: the counter takes the end of the row. */
      .picker-count {
        margin-left: auto;
        font-weight: 600;
      }

      .picker-count.is-low {
        color: var(--tpi-success);
      }

      .picker-count.is-mid {
        color: var(--tpi-warning);
      }

      .picker-count.is-high {
        color: var(--tpi-danger);
      }

      .picker-empty,
      .picker-hint {
        color: var(--tpi-text-secondary);
      }

      .picker-empty,
      .picker-hint,
      .picker-count {
        margin-block: 0;
        font-size: var(--fs-small);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemCategoryPickerComponent {
  private readonly i18n = inject(I18nPort);

  /** The categories of the course to choose from, flat; a subcategory carries its `parentId`. */
  readonly categories = input.required<readonly ItemCategory[]>();

  /**
   * The categories in the order of the tree: each one followed by its subcategories, which can be
   * chosen like any other. Either level can be chosen. Without subcategories the list stays as it came.
   */
  protected readonly ordered = computed((): readonly ItemCategory[] =>
    inTreeOrder(this.categories()),
  );

  /** What each category is called here: a subcategory says its parent («Java › Teoría»). */
  private readonly labels = computed(() => categoryLabels(this.categories()));

  private labelOf(category: ItemCategory): string {
    return this.labels().get(category.id) ?? category.name;
  }

  /** Visible title, on the same row as the search; none when the page already titles it. */
  readonly heading = input('');

  /** Accessible name of the group of categories. */
  readonly label = input.required<string>();

  /** The chosen category ids (two-way). */
  readonly selected = model<number[]>([]);

  /** Most categories a question can be in. */
  protected readonly max = MAX_CATEGORIES_PER_ITEM;

  /** How full the question is: under half, under 85 % of the most it can hold, or near it. */
  protected readonly fill = computed(() => {
    const ratio = this.chosen().length / MAX_CATEGORIES_PER_ITEM;
    return ratio < 0.5 ? 'low' : ratio < 0.85 ? 'mid' : 'high';
  });

  /** Too many categories to show them all: they are found by searching. */
  protected readonly searchable = computed(() => this.ordered().length > SEARCH_FROM);

  /** What the professor typed to find a category. */
  protected readonly query = signal('');

  /** The categories not chosen yet that match the search, in the professor's order. */
  protected readonly matches = computed((): readonly ItemCategory[] => {
    const chosen = new Set(this.selected());
    const query = normalize(this.query());
    return this.ordered().filter(
      category => !chosen.has(category.id) && normalize(this.labelOf(category)).includes(query),
    );
  });

  /** Whether the professor is searching, not just looking at the suggestions. */
  private readonly searching = computed(() => this.query().trim() !== '');

  /**
   * The suggestions: the first matches of the search, or the most used categories while it is
   * empty. They are picked among every category, chosen or not, so choosing one takes it out of
   * the suggestions without another one taking its place.
   */
  private readonly suggestions = computed((): readonly ItemCategory[] => {
    if (this.searching()) {
      const query = normalize(this.query());
      return this.ordered()
        .filter(category => normalize(this.labelOf(category)).includes(query))
        .slice(0, VISIBLE_MATCHES);
    }
    return [...this.ordered()]
      .sort((a, b) => b.itemCount - a.itemCount || a.name.localeCompare(b.name))
      .slice(0, VISIBLE_MATCHES);
  });

  /** The categories offered to choose: all when they are few, else the suggestions not chosen. */
  private readonly offered = computed((): readonly ItemCategory[] => {
    if (!this.searchable()) {
      return this.matches();
    }
    const chosen = new Set(this.selected());
    return this.suggestions().filter(category => !chosen.has(category.id));
  });

  /** Number of categories offered, exposed to the template for its shared pager. */
  protected readonly offeredCount = computed(() => this.offered().length);

  /** The page of offered categories in sight, when they are few and do not fit in a row. */
  protected readonly page = signal(0);

  /** Fixed page size for the short list of offered categories. */
  protected readonly offeredPerPage = OFFERED_PER_PAGE;

  /** The page-size choices are hidden because this picker uses a fixed number of categories. */
  protected readonly noPageSizeChoices: number[] = [];

  /** How many pages the offered categories take; with a search the «+N» panels do the job. */
  protected readonly pageCount = computed(() =>
    this.searchable() ? 1 : Math.max(1, Math.ceil(this.offered().length / OFFERED_PER_PAGE)),
  );

  /** The page in sight, kept in range when categories are chosen and leave the offer. */
  protected readonly pageIndex = computed(() => Math.min(this.page(), this.pageCount() - 1));

  /** The offered categories of the page in sight. */
  private readonly offeredInSight = computed((): readonly ItemCategory[] => {
    if (this.pageCount() <= 1) {
      return this.offered();
    }
    const from = this.pageIndex() * OFFERED_PER_PAGE;
    return this.offered().slice(from, from + OFFERED_PER_PAGE);
  });

  /**
   * Goes to the given page of categories; a page out of range is clamped to the existing ones.
   * @param page the zero-based page to show
   */
  protected turnPageTo(page: number): void {
    this.page.set(Math.max(0, Math.min(this.pageCount() - 1, page)));
  }

  /** That nothing matches the search; else nothing (the «+N» lists the matches left out). */
  protected readonly hint = computed(() => {
    this.i18n.lang();
    const q = this.query().trim();
    if (!this.searchable() || !q) {
      return '';
    }
    const n = this.matches().length;
    if (n === 0) {
      // Only the chosen ones may match: they are already in sight.
      const chosen = new Set(this.selected());
      const anyChosen = this.ordered().some(
        category =>
          chosen.has(category.id) && normalize(this.labelOf(category)).includes(normalize(q)),
      );
      return anyChosen ? '' : this.i18n.t('theoryBankUi.categories.noMatch', { q });
    }
    return '';
  });

  /** Every category matching the search, chosen or not, in the professor's order. */
  private readonly allMatches = computed((): readonly ItemCategory[] => {
    if (!this.searching()) {
      return [];
    }
    const query = normalize(this.query());
    return this.ordered().filter(category => normalize(this.labelOf(category)).includes(query));
  });

  /** Matches beyond the suggestions, which the «+N» beside them lists. */
  protected readonly moreMatches = computed(() =>
    Math.max(0, this.allMatches().length - this.suggestions().length),
  );

  /** Every match, for the «+N» panel; past the limit only the chosen ones stay enabled. */
  protected readonly allMatchOptions = computed((): GenericFilterChipOption[] => {
    const chosen = new Set(this.selected());
    const full = chosen.size >= MAX_CATEGORIES_PER_ITEM;
    return this.allMatches().map(category => ({
      value: String(category.id),
      label: this.labelOf(category),
      disabled: full && !chosen.has(category.id),
    }));
  });

  /** The help of the categories, beside the heading. */
  protected readonly help = THEORY_HELP_TOPICS;

  /** The chosen categories, the last one chosen first, so a category just tapped stays in sight. */
  protected readonly chosen = computed(() => {
    const byId = new Map(this.ordered().map(category => [category.id, category]));
    return [...new Set(this.selected())]
      .reverse()
      .map(id => byId.get(id))
      .filter((category): category is ItemCategory => category !== undefined);
  });

  /** Chosen categories in sight: all when they are few, else the last six chosen. */
  private readonly visibleChosen = computed(() =>
    this.searchable() ? this.chosen().slice(0, VISIBLE_CHOSEN) : this.chosen(),
  );

  /** Chosen categories left out of sight, listed in the «+N» panel. */
  protected readonly hiddenChosen = computed(() =>
    this.chosen().slice(this.visibleChosen().length),
  );

  /** Every chosen category, for the «+N» panel, where a tap takes one out. */
  protected readonly chosenOptions = computed((): GenericFilterChipOption[] =>
    this.chosen().map(category => ({ value: String(category.id), label: this.labelOf(category) })),
  );

  /** Every chosen id, as the chips of the «+N» panel read them. */
  protected readonly chosenValues = computed(() =>
    this.chosen().map(category => String(category.id)),
  );

  /** The chosen ids in sight, as the chips read them: the hidden ones are not among the chips. */
  protected readonly visibleValues = computed(() =>
    this.visibleChosen().map(category => String(category.id)),
  );

  /**
   * The chosen categories first, then the offered ones. Past the limit only the chosen ones
   * stay enabled, to take them out.
   */
  protected readonly options = computed((): GenericFilterChipOption[] => {
    const full = this.chosen().length >= MAX_CATEGORIES_PER_ITEM;
    const picked = this.visibleChosen();
    const offered = this.offeredInSight();
    return [
      ...picked.map(category => ({ value: String(category.id), label: this.labelOf(category) })),
      ...offered.map(category => ({
        value: String(category.id),
        label: this.labelOf(category),
        disabled: full,
      })),
    ];
  });

  /**
   * Keeps the chosen ids that are still categories of the professor.
   * @param values the chosen chip values
   */
  protected onChange(values: string[]): void {
    const known = new Set(this.ordered().map(category => category.id));
    const pressed = new Set(values.map(Number).filter(id => known.has(id)));
    // Only the chips in sight can change: the hidden chosen ones stay, the new ones go last.
    const removed = this.visibleChosen()
      .map(category => category.id)
      .filter(id => !pressed.has(id));
    const kept = [...new Set(this.selected())].filter(id => !removed.includes(id));
    const added = [...pressed].filter(id => !kept.includes(id));
    this.selected.set([...kept, ...added]);
  }

  /**
   * Chooses or takes out the matches ticked in the «+N» panel; the other chosen ones stay.
   * @param values the chip values ticked in the panel
   */
  protected onMatchesChange(values: string[]): void {
    const ticked = new Set(values.map(Number));
    const inPanel = new Set(this.allMatches().map(category => category.id));
    const kept = [...new Set(this.selected())].filter(id => !inPanel.has(id) || ticked.has(id));
    const added = [...ticked].filter(id => inPanel.has(id) && !kept.includes(id));
    this.selected.set([...kept, ...added]);
  }

  /**
   * Keeps the chosen categories still ticked in the «+N» panel.
   * @param values the chosen chip values left in the panel
   */
  protected onChosenChange(values: string[]): void {
    const left = new Set(values.map(Number));
    this.selected.set([...new Set(this.selected())].filter(id => left.has(id)));
  }
}
