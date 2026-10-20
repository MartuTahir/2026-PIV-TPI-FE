import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableAction,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';

import {
  BANK_LIST_PAGE_SIZE,
  BANK_SORT_FIELDS,
  BankPage,
  BankSort,
  theoryItemTypeLabel,
  THEORY_ITEM_TYPES,
  TheoryItemSummary,
  isTheoryItemType,
  parseBackendError,
} from '../../data-access/theory-bank.models';
import {
  ALL_CATEGORIES,
  ItemCategory,
  UNCATEGORIZED,
} from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { editQuestionUrl, newQuestionUrl, routeCohortId } from '../../data-access/course-bank';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { GENERATOR_ENABLED } from '../../generator-flag';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';
import {
  CategoryRename,
  ItemCategoriesManagerComponent,
} from '../../ui/item-categories-manager/item-categories-manager.component';
import { ItemCategoryPickerComponent } from '../../ui/item-category-picker/item-category-picker.component';
import { toBankRows } from '../../ui/theory-bank-table/theory-bank-table.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** Select value that stands for "every type". */
export const ALL_TYPES = 'ALL';

/** Order the backend applies when none is asked for: newest questions first. */
export const DEFAULT_SORT = 'item_id,desc';

/** Wait after the last keystroke before searching, so each letter does not trigger requests. */
export const SEARCH_DELAY_MS = 500;

/** Minimum characters required to trigger automatic live search. */
export const SEARCH_MIN_LENGTH = 2;

/** HU110: the row action that opens the categories of one question. */
const CATEGORIES_ACTION = 'categories';

/** Rows the table lays out on a single screen before it would paginate on its own (HU58 CA2). */
const ROWS_PER_SCREEN = 50;

/**
 * Orders offered to the professor, as `field,dir` values the backend
 * understands. The table does not sort by itself: it would only reorder the
 * current page, and by the text it shows (a date as dd/mm/yyyy, "v2 de 3").
 */
export const SORT_OPTIONS: readonly { value: string; key: string }[] = [
  { value: DEFAULT_SORT, key: 'newest' },
  { value: 'item_id,asc', key: 'oldest' },
  { value: 'updated_at,desc', key: 'recentlyEdited' },
  { value: 'updated_at,asc', key: 'leastRecentlyEdited' },
  { value: 'statement,asc', key: 'statementAsc' },
  { value: 'statement,desc', key: 'statementDesc' },
  { value: 'version_number,desc', key: 'mostVersions' },
];

/**
 * Reads a sort option value.
 * @param value a `field,dir` value
 * @returns the order, or undefined for the default or an unknown value
 */
export const parseSortOption = (value: string): BankSort | undefined => {
  const [field, direction] = value.split(',');
  if (value === DEFAULT_SORT || (direction !== 'asc' && direction !== 'desc')) {
    return undefined;
  }
  const known = BANK_SORT_FIELDS.find(candidate => candidate === field);
  return known ? { field: known, direction } : undefined;
};

/**
 * Professor-facing listing of the theory question bank (Tema 04), paginated,
 * filtered by question type, searched and ordered on the server (HU58).
 */
@Component({
  selector: 'app-theory-bank-page',
  imports: [
    TheoryNavComponent,
    BankPagerComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericDrawer,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    ItemCategoriesManagerComponent,
    ItemCategoryPickerComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <!-- HU111: inside a course the course tabs are the navigation, not the hub of theory challenges. -->
    @if (!cohortId()) {
      <app-theory-nav />
    }
    <section class="bank-page" [attr.aria-busy]="items.isLoading()">
      <header class="bank-header">
        <div class="bank-title">
          <generic-title [level]="2">{{ 'theoryBankUi.title' | t }}</generic-title>
          @if (items.hasValue()) {
            <generic-badge tone="primary" appearance="outline">
              {{
                (totalItems() === 1 ? 'theoryBankUi.countOne' : 'theoryBankUi.countMany')
                  | t: { n: totalItems() }
              }}
            </generic-badge>
          }
        </div>
        <div class="bank-header-actions">
          <!-- HU110: the categories are the professor's, so they are managed from any bank. -->
          <generic-button
            variant="secondary"
            [ariaExpanded]="managerOpen()"
            (click)="managerOpen.set(true)"
          >
            {{ 'theoryBankUi.categories.manage' | t }}
          </generic-button>
          <!-- HU111: questions are created only in the bank of a course. -->
          @if (cohortId()) {
            @if (generatorEnabled) {
              <generic-button variant="secondary" (click)="goToGenerator()">
                {{ 'theoryBankUi.generate' | t }}
              </generic-button>
            }
            <generic-button variant="primary" (click)="goToCreateQuestion()">
              {{ 'theoryBankUi.newQuestion' | t }}
            </generic-button>
          } @else {
            <p class="bank-course-hint">{{ 'theoryBankUi.createInCourse' | t }}</p>
          }
        </div>
      </header>

      @if (showCreatedBanner()) {
        <div class="created-banner" role="status">
          <span>
            {{
              created()
                ? ('theoryBankUi.createdNumbered' | t: { id: created() ?? '' })
                : ('theoryBankUi.created' | t)
            }}
          </span>
          <generic-button variant="ghost" size="sm" (click)="dismissCreatedBanner()">
            {{ 'theoryBankUi.close' | t }}
          </generic-button>
        </div>
      }

      <div class="bank-filters">
        <div class="bank-search">
          <generic-input
            type="search"
            [label]="'theoryBankUi.searchLabel' | t"
            [placeholder]="'theoryBankUi.searchPlaceholder' | t"
            [value]="searchInput()"
            (valueChange)="onSearchInput($event)"
            (keydown.enter)="applySearch()"
          />
          <generic-button variant="secondary" (click)="applySearch()">
            {{ 'theoryBankUi.search' | t }}
          </generic-button>
          @if (service.search()) {
            <generic-button variant="ghost" (click)="clearSearch()">
              {{ 'theoryBankUi.clear' | t }}
            </generic-button>
          }
        </div>
        <div class="bank-filter">
          <generic-select
            [label]="'theoryBankUi.typeLabel' | t"
            [options]="typeOptions()"
            [value]="selectedTypeValue()"
            (valueChange)="onTypeChange($event)"
          />
        </div>
        <div class="bank-filter">
          <generic-select
            [label]="'theoryBankUi.categories.filterLabel' | t"
            [options]="categoryOptions()"
            [value]="selectedCategoryValue()"
            (valueChange)="onCategoryChange($event)"
          />
        </div>
        <div class="bank-filter">
          <generic-select
            [label]="'theoryBankUi.sortLabel' | t"
            [options]="sortOptions()"
            [value]="selectedSortValue()"
            (valueChange)="onSortChange($event)"
          />
        </div>
      </div>

      <p class="tpi-sr-only" role="status">
        @if (items.isLoading()) {
          {{ 'theoryBankUi.searching' | t }}
        }
      </p>
      @if (items.isLoading() && !lastPage()) {
        <div class="bank-skeleton" aria-hidden="true">
          @for (row of skeletonRows; track row) {
            <generic-skeleton variant="text" [lines]="1" />
          }
        </div>
      } @else if (items.error() && !lastPage()) {
        <generic-callout tone="danger" [title]="'theoryBankUi.loadFailedTitle' | t">
          <p>{{ 'theoryBankUi.loadFailedBody' | t }}</p>
          <generic-button variant="ghost" size="sm" (click)="items.reload()">
            {{ 'theoryBankUi.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (totalItems() === 0) {
        <generic-empty-state [title]="emptyTitle()" [description]="emptyDescription()">
          @if (service.search()) {
            <generic-button action variant="ghost" (click)="clearSearch()">
              {{ 'theoryBankUi.clearSearch' | t }}
            </generic-button>
          } @else if (cohortId()) {
            <generic-button action variant="primary" (click)="goToCreateQuestion()">
              {{ 'theoryBankUi.newQuestion' | t }}
            </generic-button>
          }
        </generic-empty-state>
      } @else {
        <div class="bank-table-container">
          @if (items.error()) {
            <generic-callout tone="danger" [title]="'theoryBankUi.refreshFailedTitle' | t">
              <p>{{ 'theoryBankUi.refreshFailedBody' | t }}</p>
              <generic-button variant="ghost" size="sm" (click)="items.reload()">
                {{ 'theoryBankUi.retry' | t }}
              </generic-button>
            </generic-callout>
          }
          <generic-card padding="none">
            <generic-table
              [caption]="'theoryBankUi.title' | t"
              [columns]="columns()"
              [rows]="tableRows()"
              [searchable]="false"
              [pageSize]="rowsPerScreen"
              [emptyMessage]="'theoryBankUi.table.empty' | t"
              [actions]="rowActions()"
              [actionsHeader]="'theoryBankUi.table.actions' | t"
              actionsLabelKey="statement"
              (rowClick)="onRowClick($event)"
              (actionClick)="onRowAction($event.action, $event.row)"
            >
              <ng-template genericTableCell="usage" let-row>
                <span class="nowrap-cell">{{ row['usage'] }}</span>
              </ng-template>
              <ng-template genericTableCell="createdAt" let-row>
                <span class="nowrap-cell">{{ row['createdAt'] }}</span>
              </ng-template>
            </generic-table>
          </generic-card>
          <app-bank-pager
            [label]="'theoryBankUi.pagerLabel' | t"
            [page]="currentPage()"
            [totalPages]="totalPages()"
            (pageChange)="goToPage($event)"
          />
        </div>
      }
    </section>

    <!-- HU110: the professor's categories, created, renamed and deleted without leaving the bank. -->
    <generic-drawer
      side="right"
      size="md"
      [(open)]="managerOpen"
      [title]="'theoryBankUi.categories.title' | t"
      [subtitle]="'theoryBankUi.categories.subtitle' | t"
      [closeLabel]="'theoryBankUi.close' | t"
    >
      <app-item-categories-manager
        [categories]="categories()"
        [loading]="categoryService.categories.isLoading() && !categoryService.categories.hasValue()"
        [failed]="!!categoryService.categories.error()"
        [busy]="categoryBusy()"
        [createError]="createError()"
        [renameError]="renameError()"
        [status]="categoryStatus()"
        [(newName)]="newCategoryName"
        [(editingId)]="renamingId"
        (create)="createCategory($event)"
        (rename)="renameCategory($event)"
        (remove)="deleting.set($event)"
        (retry)="categoryService.reload()"
      />
    </generic-drawer>

    <!-- HU110: the categories of one question, from its row; saving them creates no version. -->
    <generic-drawer
      side="right"
      size="md"
      [open]="assigning() !== null"
      [title]="'theoryBankUi.categories.assignTitle' | t: { id: assigning()?.itemId ?? '' }"
      [subtitle]="assigning()?.statement ?? ''"
      [closeLabel]="'theoryBankUi.close' | t"
      (closed)="assigning.set(null)"
    >
      @if (assigning()) {
        <div class="assign-body">
          @if (assignError()) {
            <generic-callout tone="danger" [title]="'theoryBankUi.categories.assignFailed' | t">
              <p>{{ assignError() }}</p>
            </generic-callout>
          }
          <app-item-category-picker
            [categories]="categories()"
            [label]="'theoryBankUi.categories.pickerLabel' | t"
            [(selected)]="assignedIds"
          />
          <div class="assign-actions">
            <generic-button variant="ghost" (click)="assigning.set(null)">
              {{ 'theoryBankUi.categories.cancel' | t }}
            </generic-button>
            <generic-button
              variant="primary"
              [disabled]="categoryBusy()"
              (click)="saveAssignment()"
            >
              {{ 'theoryBankUi.categories.save' | t }}
            </generic-button>
          </div>
        </div>
      }
    </generic-drawer>

    <!-- Deleting a category leaves its questions in the bank: the confirmation says so. -->
    <generic-confirm-modal
      destructive
      [open]="deleting() !== null"
      [title]="'theoryBankUi.categories.deleteConfirm.title' | t: { name: deleting()?.name ?? '' }"
      [message]="'theoryBankUi.categories.deleteConfirm.message' | t"
      [confirmLabel]="'theoryBankUi.categories.deleteConfirm.confirm' | t"
      [cancelLabel]="'theoryBankUi.categories.cancel' | t"
      (confirmed)="deleteCategory()"
      (cancelled)="cancelDelete()"
    />
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .bank-skeleton {
        display: grid;
        gap: var(--space-2);
      }

      .bank-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--page-gap);
        min-width: 0;
      }

      .bank-table-container {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-3);
        align-content: start;
        min-width: 0;
      }

      .bank-header {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-4);
        align-items: center;
        justify-content: space-between;
        min-width: 0;
      }

      .bank-title {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3);
        min-width: 0;
      }

      .created-banner {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-4);
        padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
        border: 1px solid var(--tpi-success);
        border-radius: var(--tpi-radius-md);
        color: var(--tpi-success);
        font-weight: 600;
      }

      .bank-header-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3);
        max-width: 100%;
      }

      .bank-filters {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: var(--space-3) var(--space-4);
        min-width: 0;
      }

      .bank-search {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
        align-items: flex-end;
        flex: 1 1 18rem;
        min-width: 0;
        max-width: 100%;
      }

      .bank-search generic-input {
        flex: 1 1 12rem;
        min-width: 0;
      }

      .bank-filter {
        flex: 1 1 12rem;
        min-width: 0;
        max-width: 100%;
      }

      generic-card,
      generic-table,
      app-bank-pager {
        display: block;
        min-width: 0;
        max-width: 100%;
      }

      .nowrap-cell {
        white-space: nowrap;
      }

      .assign-body {
        display: grid;
        gap: var(--space-4);
      }

      .assign-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: var(--space-2);
      }

      .bank-course-hint {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankPageComponent implements OnInit {
  protected readonly service = inject(TheoryBankService);
  protected readonly categoryService = inject(ItemCategoryService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  /** HU85: the generator button shows only when the generator is enabled, like its route. */
  protected readonly generatorEnabled = GENERATOR_ENABLED;

  /** HU111: the course whose bank this is, or undefined for the whole bank outside a course. */
  protected readonly cohortId = routeCohortId();

  /**
   * The listing follows the course of the route. ngOnInit sets it too: this effect first runs after
   * the first render, too late for the reload in ngOnInit, which would list the course seen before;
   * ngOnInit runs once, and this effect covers moving to another course, which reuses this page.
   */
  private readonly followCourse = effect(() => this.service.useCourse(this.cohortId()));

  /** Optional item ID when arriving from question-editor-page upon creation. */
  readonly created = input<string | undefined>();
  readonly createdDismissed = signal(false);
  readonly showCreatedBanner = computed(() => !!this.created() && !this.createdDismissed());

  ngOnInit(): void {
    // Before the first reload, so it never lists the bank of the course seen before.
    this.service.useCourse(this.cohortId());
    if (this.created()) {
      this.service.resetFilters();
      this.searchInput.set('');
    }
    this.service.items.reload();
  }

  /** Text typed in the search box, ahead of the search actually applied. */
  readonly searchInput = signal(this.service.search());

  /** Orders offered in the "Ordenar por" select. */
  readonly sortOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return SORT_OPTIONS.map(({ value, key }) => ({
      value,
      label: this.i18n.t(`theoryBankUi.sort.${key}`),
    }));
  });

  /** Value shown by the "Ordenar por" select. */
  readonly selectedSortValue = computed(() => {
    const sort = this.service.sort();
    return sort ? `${sort.field},${sort.direction}` : DEFAULT_SORT;
  });

  /** Reactive bank listing. */
  readonly items = this.service.items;

  /**
   * Last successfully fetched page of bank items.
   * Angular's `httpResource` clears its `value` (and `hasValue()` drops to false)
   * whenever request parameters change. Preserving the last known good page
   * across refetches prevents the UI from tearing down the table and flashing
   * the spinner on sub-second queries.
   */
  readonly lastPage = linkedSignal<
    BankPage<TheoryItemSummary> | undefined,
    BankPage<TheoryItemSummary> | undefined
  >({
    source: () => this.items.value(),
    computation: (current, prev) => current ?? prev?.value,
  });

  /** Options of the type filter: every type first, then one per type. */
  readonly typeOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return [
      { value: ALL_TYPES, label: this.i18n.t('theoryBankUi.allTypes') },
      ...THEORY_ITEM_TYPES.map(type => ({
        value: type,
        label: theoryItemTypeLabel(this.i18n, type),
      })),
    ];
  });

  /** Value shown by the type filter. */
  readonly selectedTypeValue = computed(() => this.service.selectedType() ?? ALL_TYPES);

  /** Zero-based page currently listed. */
  readonly currentPage = this.service.currentPage;

  /** Questions of the current page. */
  readonly pageItems = computed(() => this.lastPage()?.content ?? []);

  /** HU110: the professor's categories, by name. */
  readonly categories = computed((): readonly ItemCategory[] =>
    this.categoryService.categories.hasValue() ? this.categoryService.categories.value() : [],
  );

  /** Options of the category filter: every question, the ones without a category, then each one. */
  readonly categoryOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return [
      { value: ALL_CATEGORIES, label: this.i18n.t('theoryBankUi.categories.all') },
      { value: UNCATEGORIZED, label: this.i18n.t('theoryBankUi.categories.none') },
      ...this.categories().map(category => ({
        value: String(category.id),
        label: this.i18n.t('theoryBankUi.categories.optionWithCount', {
          name: category.name,
          n: category.itemCount,
        }),
      })),
    ];
  });

  /** Value shown by the category filter. */
  readonly selectedCategoryValue = computed(
    () => this.service.selectedCategory() ?? ALL_CATEGORIES,
  );

  /** The drawer of the categories is open. */
  readonly managerOpen = signal(false);
  /** A create, rename, delete or assignment of categories is running. */
  readonly categoryBusy = signal(false);
  readonly newCategoryName = signal('');
  readonly renamingId = signal<number | null>(null);
  readonly createError = signal('');
  readonly renameError = signal('');
  /** Result of the last action on the categories, for screen readers. */
  readonly categoryStatus = signal('');
  /** The category waiting for its delete confirmation, or null. */
  readonly deleting = signal<ItemCategory | null>(null);
  /** The question whose categories are being chosen from its row, or null. */
  readonly assigning = signal<TheoryItemSummary | null>(null);
  readonly assignedIds = signal<number[]>([]);
  readonly assignError = signal('');

  private readonly manager = viewChild(ItemCategoriesManagerComponent);

  /** HU110: one action per row to choose its categories without opening the editor. */
  readonly rowActions = computed((): GenericTableAction[] => {
    this.i18n.lang();
    return [{ id: CATEGORIES_ACTION, label: this.i18n.t('theoryBankUi.categories.rowAction') }];
  });

  /** Rows the table lays out before it would paginate on its own. */
  readonly rowsPerScreen = ROWS_PER_SCREEN;

  /** One placeholder row per question of a page while the first page loads. */
  readonly skeletonRows = Array.from({ length: BANK_LIST_PAGE_SIZE }, (_, index) => index);

  /** Columns of the bank table, without client-side sorting. */
  readonly columns = computed((): GenericTableColumn[] => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`theoryBankUi.table.${key}`);
    return [
      { key: 'itemId', header: '#', align: 'right', width: '72px' },
      { key: 'statement', header: header('statement') },
      { key: 'type', header: header('type'), width: '200px' },
      { key: 'categories', header: header('categories'), width: '200px' },
      { key: 'version', header: header('versionHeader'), align: 'center', width: '110px' },
      { key: 'usage', header: header('usage'), width: '200px' },
      { key: 'createdAt', header: header('lastEdit'), width: '180px' },
    ];
  });

  /** Questions flattened into table rows. */
  readonly tableRows = computed(() => {
    this.i18n.lang();
    return toBankRows(this.i18n, this.pageItems());
  });

  /** Number of questions of the bank across every page, with the current filter. */
  readonly totalItems = computed(() => this.lastPage()?.totalElements ?? 0);

  /** Number of pages of the bank, with the current filter. */
  readonly totalPages = computed(() => this.lastPage()?.totalPages ?? 0);

  constructor() {
    // A page past the end (e.g. after deleting the last question of the last
    // page) comes back empty: move to the last page that still has questions.
    effect(() => {
      const pages = this.totalPages();
      if (pages > 0 && this.pageItems().length === 0 && this.currentPage() >= pages) {
        this.service.goToPage(pages - 1);
      }
    });
  }

  /** Title of the empty state, which depends on the search and the filter applied. */
  readonly emptyTitle = computed(() => {
    this.i18n.lang();
    const search = this.service.search();
    const type = this.service.selectedType();
    if (search) {
      return this.i18n.t('theoryBankUi.emptySearch', { search });
    }
    if (this.service.selectedCategory()) {
      return this.i18n.t('theoryBankUi.categories.emptyFilter');
    }
    return type
      ? this.i18n.t('theoryBankUi.emptyType', {
          type: theoryItemTypeLabel(this.i18n, type).toLowerCase(),
        })
      : this.i18n.t('theoryBankUi.emptyBank');
  });

  /** Hint of the empty state: how to find something, or how to start the bank. */
  readonly emptyDescription = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.service.search() || this.service.selectedType() || this.service.selectedCategory()
        ? 'theoryBankUi.emptyTryOther'
        : 'theoryBankUi.emptyStart',
    );
  });

  /**
   * Updates typed text in the signal without triggering network requests while typing.
   * @param text the current text of the search box
   */
  onSearchInput(text: string): void {
    this.searchInput.set(text);
  }

  /**
   * Applies the search query to the backend when clicking Buscar or pressing Enter.
   */
  applySearch(): void {
    this.service.searchStatements(this.searchInput());
  }

  /** Empties the search box and lists the whole bank again. */
  clearSearch(): void {
    this.searchInput.set('');
    this.service.searchStatements('');
  }

  /**
   * Applies the order chosen in "Ordenar por".
   * @param value the selected `field,dir` option value
   */
  onSortChange(value: string): void {
    this.service.sortBy(parseSortOption(value));
  }

  /**
   * Applies the type chosen in the filter.
   * @param value the selected option value
   */
  onTypeChange(value: string): void {
    this.service.filterByType(isTheoryItemType(value) ? value : undefined);
  }

  /**
   * HU110: applies the category chosen in the filter.
   * @param value a category id, `NONE` for the questions without one, or `ALL`
   */
  onCategoryChange(value: string): void {
    this.service.filterByCategory(value === ALL_CATEGORIES ? undefined : value);
  }

  /**
   * HU110: creates a category. A repeated name stays on the form, with the drawer open.
   * @param name the trimmed name
   */
  createCategory(name: string): void {
    this.createError.set('');
    this.categoryBusy.set(true);
    this.categoryService.create(name).subscribe({
      next: created => {
        this.categoryBusy.set(false);
        this.newCategoryName.set('');
        this.categoryStatus.set(
          this.i18n.t('theoryBankUi.categories.created', { name: created.name }),
        );
      },
      error: err => {
        this.categoryBusy.set(false);
        this.createError.set(this.nameError(err));
      },
    });
  }

  /**
   * HU110: renames a category; the rows show the new name once the bank reloads.
   * @param rename the category and its new name
   */
  renameCategory({ id, name }: CategoryRename): void {
    this.renameError.set('');
    this.categoryBusy.set(true);
    this.categoryService.rename(id, name).subscribe({
      next: renamed => {
        this.categoryBusy.set(false);
        this.renamingId.set(null);
        this.categoryStatus.set(
          this.i18n.t('theoryBankUi.categories.renamed', { name: renamed.name }),
        );
        this.service.reload();
      },
      error: err => {
        this.categoryBusy.set(false);
        this.renameError.set(this.nameError(err));
      },
    });
  }

  /** HU110: the professor confirmed: the category goes, its questions stay. */
  deleteCategory(): void {
    const category = this.deleting();
    if (!category) return;
    this.deleting.set(null);
    this.categoryBusy.set(true);
    this.categoryService.delete(category.id).subscribe({
      next: () => {
        this.categoryBusy.set(false);
        // A filter by the deleted category would list nothing: go back to every question.
        if (this.service.selectedCategory() === String(category.id)) {
          this.service.filterByCategory(undefined);
        }
        this.service.reload();
        this.categoryStatus.set(
          this.i18n.t('theoryBankUi.categories.deleted', { name: category.name }),
        );
        this.manager()?.focusList();
      },
      error: err => {
        this.categoryBusy.set(false);
        this.categoryStatus.set(
          parseBackendError(this.i18n, err).generalError ??
            this.i18n.t('theoryBankUi.categories.deleteFailed'),
        );
        this.manager()?.focusList();
      },
    });
  }

  /** Keeps the category and gives the focus back to the list. */
  cancelDelete(): void {
    this.deleting.set(null);
    this.manager()?.focusList();
  }

  /**
   * HU110: opens the categories of a question from its row.
   * @param action the row action clicked
   * @param row the row of the question
   */
  onRowAction(action: GenericTableAction, row: GenericTableRow): void {
    const item = this.pageItems().find(candidate => candidate.itemId === row['itemId']);
    if (action.id !== CATEGORIES_ACTION || !item) return;
    this.assignError.set('');
    this.assignedIds.set((item.categories ?? []).map(category => category.id));
    this.assigning.set(item);
  }

  /** HU110: saves the categories of the question; its version does not change. */
  saveAssignment(): void {
    const item = this.assigning();
    if (!item) return;
    this.assignError.set('');
    this.categoryBusy.set(true);
    this.categoryService.assign(item.itemId, this.assignedIds()).subscribe({
      next: () => {
        this.categoryBusy.set(false);
        this.assigning.set(null);
        this.service.reload();
      },
      error: err => {
        this.categoryBusy.set(false);
        const parsed = parseBackendError(this.i18n, err);
        this.assignError.set(
          parsed.fieldErrors['category_ids'] ??
            parsed.generalError ??
            this.i18n.t('theoryBankUi.categories.assignFailed'),
        );
      },
    });
  }

  /**
   * Why a name was refused: the backend names the field `name` (a repeated name is a 409).
   * @param err the failed create or rename
   * @returns the message to show next to the name
   */
  private nameError(err: unknown): string {
    const parsed = parseBackendError(this.i18n, err);
    return (
      parsed.fieldErrors['name'] ??
      parsed.generalError ??
      this.i18n.t('theoryBankUi.categories.saveFailed')
    );
  }

  /**
   * Lists another page of the bank.
   * @param page zero-based page number
   */
  goToPage(page: number): void {
    this.service.goToPage(page);
  }

  /**
   * Navigates to create a new question in the bank.
   */
  goToCreateQuestion(): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(newQuestionUrl(cohortId));
    }
  }

  /**
   * HU85: opens the question generator of LLM, where the professor asks for
   * generated questions to review and import into this bank.
   */
  goToGenerator(): void {
    // HU111: the generator starts on this course, so the imported questions land in this bank.
    void this.router.navigate(['/challenges/theoretical/generator'], {
      queryParams: { course: this.cohortId() },
    });
  }

  /**
   * Navigates to edit a question when its table row is clicked.
   */
  onRowClick(row: GenericTableRow): void {
    if (row['itemId']) {
      void this.router.navigate(editQuestionUrl(String(row['itemId']), this.cohortId()));
    }
  }

  /**
   * Dismisses the created question notification and clears the query param.
   */
  dismissCreatedBanner(): void {
    this.createdDismissed.set(true);
    void this.router.navigate([], {
      queryParams: { created: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
