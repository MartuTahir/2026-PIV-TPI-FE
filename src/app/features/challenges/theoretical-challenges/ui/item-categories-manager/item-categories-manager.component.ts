import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericFitPage,
  GenericInput,
  GenericPageCapacity,
  GenericPagination,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { arrowPaging } from '../arrow-paging';
import {
  CATEGORY_NAME_MAX_LENGTH,
  CategoryRow,
  ItemCategory,
  MAX_SUBCATEGORIES,
  categoryRows,
  hasParent,
} from '../../data-access/item-category.models';

/** Height of one category row and the space between rows, as drawn. */
const ROW_HEIGHT = 50;
const ROW_GAP = 8;
/** The pager below the list (its buttons and the «Mostrando» line) with the gap above it. */
const FOOTER_HEIGHT = 96;

/** A rename the professor confirmed. */
export interface CategoryRename {
  id: number;
  name: string;
}

/** A subcategory the professor asked to create. */
export interface SubcategoryCreate {
  parentId: number;
  name: string;
}

/**
 * HU110: creates, renames and deletes the categories of the course, inside the drawer of the bank.
 * A category can have subcategories (one level): they are listed under it, indented, and only a
 * first-level category offers «Agregar subcategoría», disabled with a notice at the limit.
 * Presentational: the page calls the backend and hands back the errors, which stay next to their
 * field without closing anything (a repeated name is shown on the form). "Sin categoría" is not
 * listed: it is not a category, so it cannot be renamed nor deleted. The list never scrolls: it
 * shows as many categories as fit the drawer, with a pager below for the rest.
 */
@Component({
  selector: 'app-item-categories-manager',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericFitPage,
    GenericInput,
    GenericPagination,
    GenericSkeleton,
    TPipe,
  ],
  template: `
    <form class="create-form" (submit)="$event.preventDefault(); submitCreate()">
      <generic-input
        [label]="'theoryBankUi.categories.newLabel' | t"
        [placeholder]="'theoryBankUi.categories.newPlaceholder' | t"
        [hint]="'theoryBankUi.categories.nameHint' | t: { max: nameMax }"
        [maxlength]="nameMax"
        [error]="createError()"
        [disabled]="busy()"
        [(value)]="newName"
      />
      <generic-button variant="primary" [type]="'submit'" [disabled]="busy() || !newName().trim()">
        {{ 'theoryBankUi.categories.add' | t }}
      </generic-button>
    </form>

    <p class="tpi-sr-only" role="status">{{ status() }}</p>

    <!-- What is left of the drawer holds as many categories as fit: it never scrolls. -->
    <div
      class="category-results"
      genericFitPage
      [itemWidth]="1"
      [itemHeight]="rowHeight"
      [gap]="rowGap"
      [footerHeight]="footerHeight"
      [maxColumns]="1"
      (capacityChange)="onCapacity($event)"
    >
      @if (loading()) {
        <generic-skeleton variant="text" [lines]="3" />
      } @else if (failed()) {
        <generic-callout tone="danger" [title]="'theoryBankUi.categories.loadFailed' | t">
          <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
            {{ 'theoryBankUi.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (categories().length === 0) {
        <generic-empty-state
          appearance="plain"
          [title]="'theoryBankUi.categories.emptyTitle' | t"
          [description]="'theoryBankUi.categories.empty' | t"
        />
      } @else {
        <!-- Focus comes back here after a deletion, so the keyboard does not fall to the page. -->
        <ul
          #list
          class="category-list"
          tabindex="-1"
          [attr.aria-label]="'theoryBankUi.categories.listLabel' | t"
        >
          @for (row of pageRows(); track row.category.id) {
            <li class="category-row" [class.is-sub]="row.depth === 1">
              @let category = row.category;
              @if (editingId() === category.id) {
                <form
                  class="rename-form"
                  (submit)="$event.preventDefault(); submitRename(category)"
                >
                  <generic-input
                    [label]="'theoryBankUi.categories.renameLabel' | t: { name: category.name }"
                    [maxlength]="nameMax"
                    [error]="renameError()"
                    [disabled]="busy()"
                    [(value)]="editName"
                  />
                  <div class="row-actions">
                    <generic-button variant="ghost" size="sm" (click)="editingId.set(null)">
                      {{ 'theoryBankUi.categories.cancel' | t }}
                    </generic-button>
                    <generic-button
                      variant="primary"
                      size="sm"
                      [type]="'submit'"
                      [disabled]="busy() || !editName().trim()"
                    >
                      {{ 'theoryBankUi.categories.save' | t }}
                    </generic-button>
                  </div>
                </form>
              } @else {
                <span class="category-name" [attr.title]="category.name">{{ category.name }}</span>
                <span class="category-count">
                  {{
                    (category.itemCount === 1
                      ? 'theoryBankUi.categories.countOne'
                      : 'theoryBankUi.categories.countMany'
                    ) | t: { n: category.itemCount }
                  }}
                </span>
                <div class="row-actions">
                  @if (row.depth === 0) {
                    <generic-button
                      variant="ghost"
                      size="sm"
                      [disabled]="busy() || atSubcategoryLimit(category)"
                      [ariaLabel]="
                        'theoryBankUi.categories.addSubAction' | t: { name: category.name }
                      "
                      (click)="startAddSub(category)"
                    >
                      {{ 'theoryBankUi.categories.addSub' | t }}
                    </generic-button>
                  }
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="busy()"
                    [ariaLabel]="
                      'theoryBankUi.categories.renameAction' | t: { name: category.name }
                    "
                    (click)="startRename(category)"
                  >
                    {{ 'theoryBankUi.categories.rename' | t }}
                  </generic-button>
                  <generic-button
                    variant="ghost"
                    [destructive]="true"
                    size="sm"
                    [disabled]="busy()"
                    [ariaLabel]="
                      'theoryBankUi.categories.deleteAction' | t: { name: category.name }
                    "
                    (click)="remove.emit(category)"
                  >
                    {{ 'theoryBankUi.categories.delete' | t }}
                  </generic-button>
                </div>
                @if (row.depth === 0 && atSubcategoryLimit(category)) {
                  <p class="sub-limit">
                    {{ 'theoryBankUi.categories.subLimit' | t: { max: subMax } }}
                  </p>
                }
              }
              @if (addingToId() === category.id) {
                <form
                  class="rename-form sub-form"
                  (submit)="$event.preventDefault(); submitSub(category)"
                >
                  <generic-input
                    [label]="'theoryBankUi.categories.subLabel' | t: { name: category.name }"
                    [hint]="'theoryBankUi.categories.subHint' | t"
                    [maxlength]="nameMax"
                    [error]="childError()"
                    [disabled]="busy()"
                    [(value)]="childName"
                  />
                  <div class="row-actions">
                    <generic-button variant="ghost" size="sm" (click)="addingToId.set(null)">
                      {{ 'theoryBankUi.categories.cancel' | t }}
                    </generic-button>
                    <generic-button
                      variant="primary"
                      size="sm"
                      [type]="'submit'"
                      [disabled]="busy() || !childName().trim()"
                    >
                      {{ 'theoryBankUi.categories.add' | t }}
                    </generic-button>
                  </div>
                </form>
              }
            </li>
          }
        </ul>
        @if (rows().length > pageSize()) {
          <generic-pagination
            [(page)]="page"
            [total]="rows().length"
            [pageSize]="pageSize()"
            [pageSizeOptions]="[]"
            [noun]="'theoryBankUi.categories.noun' | t"
            [showingLabel]="'common.pagination.showing' | t"
            [ofLabel]="'common.pagination.of' | t"
            [pageSizeLabel]="'common.pagination.pageSize' | t"
            [navLabel]="'common.pagination.nav' | t"
            [previousLabel]="'common.pagination.previous' | t"
            [nextLabel]="'common.pagination.next' | t"
            [pageLabel]="'common.pagination.page' | t"
          />
        }
      }
    </div>
  `,
  styles: [
    `
      /* Fills the drawer: the form and the status on top, the paged list in the rest. */
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        height: 100%;
        min-width: 0;
        min-height: 0;
      }

      /* The list on top and the pager pinned to the bottom of the drawer. */
      .category-results {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        min-height: 0;
        /* A fallback: at 200 % zoom the drawer may not hold one row and its pager. */
        overflow-y: auto;
      }

      /* Squeezed to its intrinsic width, the kit pager stacks up its parts. */
      .category-results > generic-pagination {
        display: block;
        width: 100%;
        min-width: 0;
        margin-top: auto;
      }

      .create-form,
      .rename-form {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: var(--space-2);
        min-width: 0;
      }

      .create-form generic-input,
      .rename-form generic-input {
        flex: 1 1 14rem;
        min-width: 0;
      }

      .create-form generic-button {
        margin-top: var(--space-5);
      }

      .category-list {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .category-list:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      .category-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--tpi-border);
        border-radius: var(--tpi-radius-md);
      }

      /* One line per row, so every row is as tall as the page measured; the full name on hover. */
      .category-name {
        flex: 1 1 10rem;
        min-width: 0;
        overflow: hidden;
        font-weight: 600;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      /* A subcategory hangs under its parent. */
      .category-row.is-sub {
        margin-left: var(--space-5);
      }

      .sub-limit {
        flex-basis: 100%;
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .sub-form {
        flex-basis: 100%;
      }

      .category-count {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .row-actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemCategoriesManagerComponent {
  /** The categories of the course, flat as the backend lists them; the tree is built here. */
  readonly categories = input.required<readonly ItemCategory[]>();
  readonly loading = input(false);
  readonly failed = input(false);
  /** True while a create, rename or delete is running. */
  readonly busy = input(false);
  /** Why the last create failed, next to its field (a repeated name, a name too long). */
  readonly createError = input('');
  /** Why the last rename failed, next to its field. */
  readonly renameError = input('');
  /** Why the last subcategory could not be created, next to its field. */
  readonly childError = input('');
  /** Result of the last action, read by screen readers. */
  readonly status = input('');

  /** Name typed for the new category (two-way: the page empties it once created). */
  readonly newName = model('');
  /** The category being renamed, or null (two-way: the page closes it once renamed). */
  readonly editingId = model<number | null>(null);
  /** Name typed for the rename. */
  readonly editName = model('');
  /** The category a subcategory is being added to, or null (two-way: the page closes it once created). */
  readonly addingToId = model<number | null>(null);
  /** Name typed for the new subcategory. */
  readonly childName = model('');

  readonly create = output<string>();
  readonly createSub = output<SubcategoryCreate>();
  readonly rename = output<CategoryRename>();
  readonly remove = output<ItemCategory>();
  readonly retry = output<void>();

  protected readonly nameMax = CATEGORY_NAME_MAX_LENGTH;
  protected readonly subMax = MAX_SUBCATEGORIES;

  /** The rows in tree order: each category followed by its subcategories. */
  protected readonly rows = computed((): CategoryRow[] => categoryRows(this.categories()));

  /** How many subcategories each first-level category has. */
  private readonly subCounts = computed(() => {
    const counts = new Map<number, number>();
    for (const { category, depth } of this.rows()) {
      if (depth === 1 && hasParent(category)) {
        counts.set(category.parentId, (counts.get(category.parentId) ?? 0) + 1);
      }
    }
    return counts;
  });

  protected readonly rowHeight = ROW_HEIGHT;
  protected readonly rowGap = ROW_GAP;
  protected readonly footerHeight = FOOTER_HEIGHT;

  /** Categories per page: as many as fit the drawer, measured by the list area. */
  protected readonly pageSize = signal(8);

  /** Zero-based page shown; back within range when the categories or the page size change. */
  protected readonly page = linkedSignal<{ total: number; size: number }, number>({
    source: () => ({ total: this.rows().length, size: this.pageSize() }),
    computation: ({ total, size }, previous) =>
      Math.min(previous?.value ?? 0, Math.max(0, Math.ceil(total / size) - 1)),
  });

  /** The rows of the page shown. */
  protected readonly pageRows = computed(() => {
    const start = this.page() * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });

  /**
   * Shows as many categories as fit the drawer.
   * @param capacity rows that fit, measured by the list area
   */
  protected onCapacity(capacity: GenericPageCapacity): void {
    this.pageSize.set(capacity.pageSize);
  }

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // ← and → page the categories while the keys come from the drawer they live in.
    arrowPaging({
      step: delta => this.stepPage(delta),
      within: () => this.host.nativeElement.closest('[role="dialog"]'),
    });
  }

  /**
   * Moves one page back or forward, when there is one.
   * @param delta -1 for the previous page, 1 for the next one
   */
  protected stepPage(delta: -1 | 1): void {
    const pages = Math.ceil(this.rows().length / this.pageSize());
    const next = this.page() + delta;
    if (next >= 0 && next < pages) {
      this.page.set(next);
    }
  }

  /** Moves the focus back to the list, e.g. after a deletion closes its confirmation. */
  focusList(): void {
    this.list()?.nativeElement.focus();
  }

  protected submitCreate(): void {
    const name = this.newName().trim();
    if (name) {
      this.create.emit(name);
    }
  }

  /**
   * Whether a category already has the most subcategories it can hold.
   * @param category a first-level category
   * @returns true at the limit
   */
  protected atSubcategoryLimit(category: ItemCategory): boolean {
    return (this.subCounts().get(category.id) ?? 0) >= MAX_SUBCATEGORIES;
  }

  protected startAddSub(category: ItemCategory): void {
    this.childName.set('');
    this.addingToId.set(category.id);
  }

  protected submitSub(category: ItemCategory): void {
    const name = this.childName().trim();
    if (name) {
      this.createSub.emit({ parentId: category.id, name });
    }
  }

  protected startRename(category: ItemCategory): void {
    this.editName.set(category.name);
    this.editingId.set(category.id);
  }

  protected submitRename(category: ItemCategory): void {
    const name = this.editName().trim();
    if (name) {
      this.rename.emit({ id: category.id, name });
    }
  }
}
