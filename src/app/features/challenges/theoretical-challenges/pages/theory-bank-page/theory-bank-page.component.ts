import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericDataItem,
  GenericDataList,
  GenericDrawer,
  GenericDropdown,
  GenericEmptyState,
  GenericFitPage,
  GenericIcon,
  GenericMenuItem,
  GenericPageCapacity,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
  GenericTableAction,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../../core/format';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { errorCodeMessage } from '../../../../../core/http';

import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';
import { cohortContextAiPermission } from '../../../utils/course-ai-permission';
import {
  BANK_LIST_PAGE_SIZE,
  BANK_SORT_FIELDS,
  BankPage,
  BankSort,
  theoryItemTypeLabel,
  THEORY_ITEM_TYPES,
  TheoryItem,
  TheoryItemSummary,
  isTheoryItemType,
  parseBackendError,
} from '../../data-access/theory-bank.models';
import {
  ALL_CATEGORIES,
  CATEGORY_READ_ONLY_KEY,
  ItemCategory,
  UNCATEGORIZED,
  categoryRows,
  hasParent,
  isCategoryReadOnly,
} from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { CourseTabHeaderComponent } from '../../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  bankUrl,
  editQuestionUrl,
  generatorUrl,
  importQuestionsUrl,
  newQuestionUrl,
  routeCohortId,
} from '../../data-access/course-bank';
import { TheoryBankService, bankSearchText } from '../../data-access/theory-bank.service';
import { GENERATOR_ENABLED } from '../../generator-flag';
import {
  CategoryRename,
  SubcategoryCreate,
  ItemCategoriesManagerComponent,
} from '../../ui/item-categories-manager/item-categories-manager.component';
import { ItemCategoryPickerComponent } from '../../ui/item-category-picker/item-category-picker.component';
import {
  BankRowAction,
  TheoryBankTableComponent,
  formatBankDate,
  formatCategories,
  formatUsage,
  formatVersion,
} from '../../ui/theory-bank-table/theory-bank-table.component';
import { TheoryBankCardsComponent } from '../../ui/theory-bank-cards/theory-bank-cards.component';
import { TheoryQuestionViewComponent } from '../../ui/theory-question-view/theory-question-view.component';
import { arrowPaging } from '../../ui/arrow-paging';
import { windowFitHeight } from '../../ui/window-fit';

/** Select value that stands for "every type". */
export const ALL_TYPES = 'ALL';

/** Order the backend applies when none is asked for: newest questions first. */
export const DEFAULT_SORT = 'item_id,desc';

/** Wait after the last keystroke before searching, so each letter does not trigger requests. */
export const SEARCH_DELAY_MS = 500;

/** Minimum characters required to trigger automatic live search. */
export const SEARCH_MIN_LENGTH = 2;

/** Wait after the results area changes size before asking for a page of the new size. */
export const CAPACITY_DELAY_MS = 200;

/** How long a question just created or saved stays marked in the list if nothing is touched. */
export const HIGHLIGHT_MS = 6000;

/** UI preference: the view of the bank the professor chose last (`list-views` skill). */
export const VIEW_KEY = 'tpi.view.challenges.questionBank';

/** How one question of the list is measured: one row per question, under the header row. */
export const LIST_FIT = {
  itemWidth: 1,
  itemHeight: 59,
  gap: 0,
  // The header row of the table, and the pager below it with its gap and a little slack.
  footerHeight: 50 + 70,
  maxColumns: 1,
} as const;

/** How one question card is measured: up to four columns, the pager below them. */
export const CARDS_FIT = {
  itemWidth: 256,
  itemHeight: 228,
  gap: 16,
  // The pager below the cards, with its gap and a little slack.
  footerHeight: 70,
  maxColumns: 4,
} as const;

/** Lower case and without accents, to compare a search with a statement. */
const foldText = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The view of the bank the professor chose last.
 * @returns `cards` when it was saved, otherwise the list
 */
const savedViewMode = (): ViewMode => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
  }
};

/** The actions of the menu of each row. */
export const ROW_ACTIONS = {
  view: 'view',
  edit: 'edit',
  duplicate: 'duplicate',
  categories: 'categories',
  discard: 'discard',
} as const;

/**
 * Orders offered to the professor, as `field,dir` values the backend
 * understands. The table does not sort by itself: it would only reorder the
 * current page, and by the text it shows (a date as dd/mm/yyyy, "v2 de 3").
 * Only one direction of each: the opposite of an order is rarely what is looked for.
 */
export const SORT_OPTIONS: readonly { value: string; key: string }[] = [
  { value: DEFAULT_SORT, key: 'newest' },
  { value: 'updated_at,desc', key: 'recentlyEdited' },
  { value: 'item_id,asc', key: 'oldest' },
  { value: 'statement,asc', key: 'statementAsc' },
];

/** HU120: the options of the "Nueva pregunta" menu of a course with AI. */
const NEW_QUESTION_BY_HAND = 'by-hand';
const NEW_QUESTION_WITH_AI = 'with-ai';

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
 *
 * The search, the filters, the order and the page live in the URL, so Back and a reload keep
 * them. A click on a question opens it in a side panel, where it can be edited, duplicated,
 * categorized or retired without losing the list.
 */
@Component({
  selector: 'app-theory-bank-page',
  imports: [
    CourseTabHeaderComponent,
    TheoryBankCardsComponent,
    TheoryBankTableComponent,
    TheoryQuestionViewComponent,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericDropdown,
    GenericIcon,
    GenericCallout,
    GenericConfirmModal,
    GenericDataList,
    GenericDrawer,
    GenericEmptyState,
    GenericFitPage,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    GenericViewToggle,
    ItemCategoriesManagerComponent,
    ItemCategoryPickerComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <!-- The breadcrumb places the bank; no tab bar of the theory challenges on top of it. -->
    <section
      class="bank-page"
      [style.height.px]="frameHeight()"
      [attr.aria-busy]="items.isLoading()"
    >
      <app-course-tab-header
        [heading]="'theoryBankUi.title' | t"
        [description]="'theoryBankUi.subtitle' | t"
      >
        <ng-container ngProjectAs="[actions]">
          <!-- HU110: the categories are the course's; the bank without a course has none. -->
          @if (cohortId()) {
            <button
              genericButton
              variant="secondary"
              size="sm"
              type="button"
              aria-haspopup="dialog"
              [attr.aria-expanded]="managerOpen()"
              (click)="managerOpen.set(true)"
            >
              {{ 'theoryBankUi.categories.manage' | t }}
            </button>
          }
          <!-- HU111: the bank is always that of a course, read from the route. -->
          @if (cohortId(); as course) {
            <!-- HU108: questions can also be imported from a file, into this course's bank. -->
            <a
              genericButton
              variant="secondary"
              size="sm"
              [routerLink]="importQuestionsLink()"
              queryParamsHandling="preserve"
            >
              {{ 'theoryBankUi.import.open' | t }}
            </a>
            <!-- HU120: with AI, a new question is written by hand or generated; without it, only by hand. -->
            @if (offersGenerator()) {
              <!-- ui-kit#268: the menu trigger is ghost until the kit has a primary variant. -->
              <generic-dropdown
                align="right"
                [label]="'theoryBankUi.newQuestion' | t"
                [menuLabel]="'theoryBankUi.newQuestionMenu' | t"
                [items]="newQuestionMenu()"
                (itemSelect)="createQuestion($event)"
              />
            } @else {
              <a genericButton variant="primary" size="sm" [routerLink]="newQuestionLink()">
                {{ 'theoryBankUi.newQuestion' | t }}
              </a>
            }
          }
        </ng-container>
      </app-course-tab-header>

      <div class="bank-filters">
        <!-- Searches as the professor types; Enter searches at once and the X clears it. -->
        <generic-search-field
          class="bank-search"
          [showLabel]="true"
          [label]="'theoryBankUi.searchLabel' | t"
          [placeholder]="'theoryBankUi.searchPlaceholder' | t"
          [clearLabel]="'theoryBankUi.clearSearchLabel' | t"
          [value]="searchInput()"
          (valueChange)="onSearchInput($event)"
          (keydown.enter)="applySearch()"
        />
        <div class="bank-filter">
          <generic-select
            [label]="'theoryBankUi.typeLabel' | t"
            [options]="typeOptions()"
            [value]="selectedTypeValue()"
            (valueChange)="onTypeChange($event)"
          />
        </div>
        @if (cohortId()) {
          <div class="bank-filter">
            <generic-select
              [label]="'theoryBankUi.categories.filterLabel' | t"
              [options]="categoryOptions()"
              [value]="selectedCategoryValue()"
              (valueChange)="onCategoryChange($event)"
            />
          </div>
          <!-- The subcategories of the category chosen; «Todas» keeps all of them. -->
          @if (subcategoryOptions().length > 0) {
            <div class="bank-filter">
              <generic-select
                [label]="'theoryBankUi.categories.subFilterLabel' | t"
                [options]="subcategoryOptions()"
                [value]="selectedSubcategoryValue()"
                (valueChange)="onSubcategoryChange($event)"
              />
            </div>
          }
        }
        <div class="bank-filter">
          <generic-select
            [label]="'theoryBankUi.sortLabel' | t"
            [options]="sortOptions()"
            [value]="selectedSortValue()"
            (valueChange)="onSortChange($event)"
          />
        </div>
        @if (activeFilterCount() > 0) {
          <generic-button class="clear-filters" variant="ghost" size="sm" (click)="clearFilters()">
            {{ 'common.actions.clearFiltersCount' | t: { count: activeFilterCount() } }}
          </generic-button>
        }
        <!-- The same count the live status announces, quiet and always in sight. -->
        @if (visibleCount(); as count) {
          <p class="bank-count">{{ count }}</p>
        }
        <generic-view-toggle
          class="view-toggle"
          size="control"
          [mode]="viewMode()"
          (modeChange)="setViewMode($event)"
          [groupLabel]="'theoryBankUi.view.label' | t"
          [cardsLabel]="'theoryBankUi.view.cards' | t"
          [cardsTitle]="'theoryBankUi.view.cardsTitle' | t"
          [listLabel]="'theoryBankUi.view.list' | t"
          [listTitle]="'theoryBankUi.view.listTitle' | t"
        />
      </div>
      @if (searchTooShort()) {
        <!-- One letter does not search: the list still shows the last search applied. -->
        <p class="search-short" role="status">
          {{ 'theoryBankUi.searchTooShort' | t: { n: searchMinLength } }}
        </p>
      }

      <!-- What is left of the window holds as many questions as fit: the page never scrolls. -->
      <div
        class="bank-results"
        genericFitPage
        [itemWidth]="fit().itemWidth"
        [itemHeight]="fit().itemHeight"
        [gap]="fit().gap"
        [footerHeight]="fit().footerHeight"
        [maxColumns]="fit().maxColumns"
        (capacityChange)="onCapacity($event)"
      >
        <p class="tpi-sr-only" role="status">{{ statusText() }}</p>
        <!-- A question just created that the active filters hide: say where it went, offer to show it. -->
        @if (createdNotice(); as notice) {
          <generic-callout class="created-notice" tone="info" [live]="true">
            <p>{{ 'theoryBankUi.createdNotice.message' | t: { where: notice.where } }}</p>
            <div action class="created-notice-actions">
              <generic-button variant="secondary" size="sm" (click)="showCreated()">
                {{ 'theoryBankUi.createdNotice.show' | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="dismissCreatedNotice()">
                {{ 'theoryBankUi.createdNotice.dismiss' | t }}
              </generic-button>
            </div>
          </generic-callout>
        }
        <!-- Loading, or still measuring how many questions fit before asking for them. -->
        @if ((items.isLoading() || !service.pageSizeMeasured()) && !lastPage()) {
          <div class="bank-skeleton" aria-hidden="true">
            @for (row of skeletonRows(); track row) {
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
            @if (activeFilterCount() > 0) {
              <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                {{ 'common.actions.clearFilters' | t }}
              </generic-button>
            } @else if (cohortId()) {
              @if (offersGenerator()) {
                <!-- ui-kit#268: the menu trigger is ghost until the kit has a primary variant. -->
                <generic-dropdown
                  action
                  [label]="'theoryBankUi.newQuestion' | t"
                  [menuLabel]="'theoryBankUi.newQuestionMenu' | t"
                  [items]="newQuestionMenu()"
                  (itemSelect)="createQuestion($event)"
                />
              } @else {
                <a genericButton action variant="primary" [routerLink]="newQuestionLink()">
                  {{ 'theoryBankUi.newQuestion' | t }}
                </a>
              }
            }
          </generic-empty-state>
        } @else {
          <div #results class="bank-table-container" tabindex="-1">
            @if (items.error()) {
              <generic-callout tone="danger" [title]="'theoryBankUi.refreshFailedTitle' | t">
                <p>{{ 'theoryBankUi.refreshFailedBody' | t }}</p>
                <generic-button variant="ghost" size="sm" (click)="items.reload()">
                  {{ 'theoryBankUi.retry' | t }}
                </generic-button>
              </generic-callout>
            }
            @if (viewMode() === 'cards') {
              <app-theory-bank-cards
                [items]="pageItems()"
                [columns]="cardColumns()"
                [actions]="rowActions()"
                [selectedId]="markedId()"
                (open)="openPreview($event)"
                (action)="onRowAction($event)"
              />
            } @else {
              <app-theory-bank-table
                [caption]="'theoryBankUi.title' | t"
                [items]="pageItems()"
                [actions]="rowActions()"
                [selectedId]="markedId()"
                (rowClick)="openPreview($event)"
                (action)="onRowAction($event)"
              />
            }
            @if (totalItems() > pageSize()) {
              <div class="pagination">
                <generic-pagination
                  [page]="currentPage()"
                  (pageChange)="goToPage($event)"
                  [total]="totalItems()"
                  [pageSize]="pageSize()"
                  [pageSizeOptions]="[]"
                  [noun]="'theoryBankUi.questionsNoun' | t"
                  [showingLabel]="'common.pagination.showing' | t"
                  [ofLabel]="'common.pagination.of' | t"
                  [pageSizeLabel]="'common.pagination.pageSize' | t"
                  [navLabel]="'common.pagination.nav' | t"
                  [previousLabel]="'common.pagination.previous' | t"
                  [nextLabel]="'common.pagination.next' | t"
                  [pageLabel]="'common.pagination.page' | t"
                />
              </div>
            }
          </div>
        }
      </div>
    </section>

    <!-- A question at a glance: its data, how the student sees it and what can be done with it. -->
    <generic-drawer
      side="right"
      size="lg"
      [open]="previewing() !== null"
      [title]="previewTypeLabel()"
      [subtitle]="previewVersionLabel()"
      [closeLabel]="'theoryBankUi.close' | t"
      (closed)="closePreview()"
    >
      @if (previewing()) {
        <div class="preview-body">
          <!-- Moves through the questions of the page the list is showing; no key bindings. -->
          <nav class="preview-nav" [attr.aria-label]="'theoryBankUi.preview.navLabel' | t">
            <generic-button
              #previousNav
              data-nav="previous"
              variant="ghost"
              size="sm"
              iconOnly
              [ariaLabel]="'theoryBankUi.preview.previous' | t"
              [disabled]="!hasPreviousPreview()"
              (click)="stepPreview(-1)"
            >
              <generic-icon name="arrow-left" [size]="16" />
            </generic-button>
            <p class="preview-position" role="status">
              {{ previewPositionLabel() }}
              <span class="tpi-sr-only">. {{ previewTitle() }}</span>
            </p>
            <generic-button
              #nextNav
              data-nav="next"
              variant="ghost"
              size="sm"
              iconOnly
              [ariaLabel]="'theoryBankUi.preview.next' | t"
              [disabled]="!hasNextPreview()"
              (click)="stepPreview(1)"
            >
              <generic-icon name="arrow-right" [size]="16" />
            </generic-button>
          </nav>
          <generic-data-list dense [columns]="2" [items]="previewData()" />
          <section class="preview-question" aria-labelledby="bank-preview-student">
            <h3 id="bank-preview-student" class="preview-heading">
              {{ 'theoryBankUi.preview.studentView' | t }}
            </h3>
            @if (preview.isLoading()) {
              <generic-spinner [label]="'theoryBankUi.preview.loading' | t" />
            } @else if (preview.error()) {
              <generic-callout tone="danger" [title]="'theoryBankUi.preview.failed' | t">
                <generic-button variant="ghost" size="sm" (click)="preview.reload()">
                  {{ 'theoryBankUi.retry' | t }}
                </generic-button>
              </generic-callout>
            } @else if (preview.hasValue()) {
              <app-theory-question-view
                [statement]="preview.value().statement"
                [type]="preview.value().type"
                [payload]="preview.value().payload"
              />
            }
          </section>
        </div>
      }
      <div footer class="preview-actions">
        @if (previewing(); as item) {
          <generic-dropdown
            variant="secondary"
            align="right"
            iconOnly
            iconOnlyTouchTarget
            [label]="'theoryBankUi.preview.moreActions' | t"
            [items]="previewMenu()"
            (itemSelect)="onPreviewAction($event, item)"
          />
          <a genericButton variant="primary" [routerLink]="editLink(item)">
            {{ 'theoryBankUi.actions.edit' | t }}
          </a>
        }
      </div>
    </generic-drawer>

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
        [childError]="childError()"
        [status]="categoryStatus()"
        [(newName)]="newCategoryName"
        [(editingId)]="renamingId"
        [(addingToId)]="addingToId"
        [(childName)]="childName"
        (create)="createCategory($event)"
        (createSub)="createSubcategory($event)"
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
      [title]="'theoryBankUi.categories.assignTitle' | t"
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
      [message]="deleteMessage()"
      [confirmLabel]="'theoryBankUi.categories.deleteConfirm.confirm' | t"
      [cancelLabel]="'theoryBankUi.categories.cancel' | t"
      (confirmed)="deleteCategory()"
      (cancelled)="cancelDelete()"
    />

    <!-- Logical deletion (HU59 #3023) from the list, without opening the editor. -->
    <generic-confirm-modal
      destructive
      [open]="discarding() !== null"
      [title]="'theoryBankUi.editor.discardConfirm.title' | t"
      [message]="'theoryBankUi.editor.discardConfirm.message' | t"
      [confirmLabel]="'theoryBankUi.editor.discardConfirm.confirm' | t"
      [cancelLabel]="'theoryBankUi.editor.cancel' | t"
      (confirmed)="confirmDiscard()"
      (cancelled)="discarding.set(null)"
    >
      @if (discarding(); as item) {
        <blockquote class="question-quote">{{ item.statement }}</blockquote>
      }
    </generic-confirm-modal>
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

      /* Fixed to what the window leaves: header and filters on top, the results fill the rest. */
      .bank-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto auto minmax(0, 1fr);
        gap: var(--page-gap);
        min-width: 0;
        min-height: 20rem;
        /* A fallback: on a low window or at 200 % zoom, what does not fit is still reachable. */
        overflow-y: auto;
      }

      .created-notice {
        display: block;
        margin-bottom: var(--space-3);
      }

      .created-notice-actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
      }

      .search-short {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .bank-results {
        min-height: 0;
        overflow-y: auto;
      }

      /* The list on top and the pager pinned to the bottom of the area, whatever the page holds. */
      .bank-table-container {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        height: 100%;
        min-width: 0;
      }

      .bank-table-container:focus {
        outline: none;
      }

      .bank-table-container:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--focus-ring-offset);
      }

      .bank-filters {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: var(--space-3) var(--space-4);
        min-width: 0;
      }

      .bank-search {
        display: block;
        flex: 2 1 18rem;
        min-width: 0;
        max-width: 100%;
      }

      .bank-filter {
        flex: 1 1 12rem;
        min-width: 0;
        max-width: 100%;
      }

      .clear-filters {
        flex: 0 0 auto;
      }

      .bank-count {
        flex: 0 0 auto;
        margin: 0;
        padding-block-end: var(--space-2);
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .view-toggle {
        flex: 0 0 auto;
        margin-left: auto;
      }

      .pagination {
        display: flex;
        justify-content: center;
        margin-top: auto;
        padding-block: var(--space-2);
      }

      /* Squeezed to its intrinsic width inside the flex row, the kit pager stacks up its parts. */
      .pagination > generic-pagination {
        display: block;
        width: 100%;
        min-width: 0;
      }

      .preview-body {
        display: grid;
        gap: var(--space-5);
        min-width: 0;
      }

      /* A line apart from the data above: the question is what the panel is about. */
      .preview-question {
        display: grid;
        gap: var(--space-3);
        min-width: 0;
        padding-top: var(--space-5);
        border-top: 1px solid var(--tpi-border);
      }

      .preview-heading {
        margin: 0;
        font-size: var(--fs-body);
        font-weight: 600;
      }

      .preview-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-2);
      }

      .preview-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
      }

      .preview-position {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
        text-align: center;
      }

      .question-quote {
        margin: 0;
        padding-inline-start: var(--space-3);
        border-inline-start: 3px solid var(--tpi-border);
        color: var(--tpi-text-secondary);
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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The first touch of the list ends the "just created" mark, so it is not shown again later.
  host: {
    'data-fit-viewport': '',
    '(click)': 'onInteraction($event)',
    '(keydown)': 'onInteraction($event)',
  },
})
export class TheoryBankPageComponent implements OnInit {
  protected readonly service = inject(TheoryBankService);
  protected readonly categoryService = inject(ItemCategoryService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly location = inject(Location);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  /** HU85: the generator button shows only when the generator is enabled, like its route. */
  protected readonly generatorEnabled = GENERATOR_ENABLED;

  /** HU111: the course whose bank this is, read from the route (undefined only before it is read). */
  protected readonly cohortId = routeCohortId();

  /** The course the layout loaded: it says whether the course has AI. */
  private readonly course = inject(CohortContextFacade);

  /**
   * HU120: the generator is offered only in a course with AI: without it, a course can only have
   * questions written by hand. Like the course AI pages, only an explicit `true` of this same
   * course shows it; while the course is loading, or when it is another one, it stays hidden.
   */
  protected readonly courseHasAi = computed(
    () => cohortContextAiPermission(this.cohortId(), this.course) === 'allowed',
  );

  private readonly permissions = inject(PermissionsService);

  /**
   * The generator is offered only where its route would let the session in: enabled, in a course
   * with AI, and with the capability its `permissionGuard` asks for.
   */
  protected readonly offersGenerator = computed(
    () => this.generatorEnabled && this.courseHasAi() && this.permissions.can('generateQuestions'),
  );

  /** HU120: how a new question can be made in a course with AI. */
  protected readonly newQuestionMenu = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    return [
      { id: NEW_QUESTION_BY_HAND, label: this.i18n.t('theoryBankUi.newQuestionByHand') },
      { id: NEW_QUESTION_WITH_AI, label: this.i18n.t('theoryBankUi.generate') },
    ];
  });

  /**
   * Opens the editor for a question written by hand, or the generator of this course (HU120).
   * @param item the option picked in the "Nueva pregunta" menu
   */
  protected createQuestion(item: GenericMenuItem): void {
    if (item.id === NEW_QUESTION_WITH_AI) {
      void this.router.navigateByUrl(generatorUrl(this.cohortId()));
      return;
    }
    void this.router.navigate(this.newQuestionLink());
  }

  /**
   * The listing follows the course of the route. ngOnInit sets it too: this effect first runs after
   * the first render, too late for the reload in ngOnInit, which would list the course seen before;
   * ngOnInit runs once, and this effect covers moving to another course, which reuses this page.
   */
  private readonly followCourse = effect(() => {
    this.service.useCourse(this.cohortId());
    this.categoryService.useCourse(this.cohortId());
  });

  /** Item ID of a question the editor just created: the bank lists it from the start, marked. */
  readonly created = input<string | undefined>();

  /** Item ID of a question the editor just saved: it is marked in the list. */
  readonly highlight = input<string | undefined>();

  /** Query parameters of the URL that carry the state of the listing. */
  readonly q = input<string | undefined>();
  readonly type = input<string | undefined>();
  readonly category = input<string | undefined>();
  readonly sort = input<string | undefined>();
  /** One-based page of the URL. */
  readonly page = input<string | undefined>();

  /** The question the professor just created or saved, marked in the list. */
  readonly highlightedId = signal<number | null>(null);

  /** Table or cards; the list is the default, since the bank is dense data to compare. */
  readonly viewMode = signal<ViewMode>(savedViewMode());

  /**
   * Shows the table or the cards, and remembers the choice for the next visit.
   * @param mode the chosen view
   */
  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // The preference is a convenience: without storage the default view is used.
    }
  }

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private highlightTimer: ReturnType<typeof setTimeout> | undefined;

  /** The question just created to check against the filters in use; undefined when there is none. */
  private readonly createdToCheck = signal<number | undefined>(undefined);

  /**
   * The question just created, read once to tell whether the filters in use hide it. A failed
   * read says nothing: the toast of the editor already confirmed the save. `getItem` asks for
   * inline errors, so this read raises no toast either.
   */
  private readonly createdItem = rxResource({
    params: () => this.createdToCheck(),
    stream: ({ params }) => this.service.getItem(params),
  });

  /** The professor closed the notice; it stays closed. */
  private readonly createdNoticeDismissed = signal(false);

  /**
   * Where a question just created went, when the filters in use hide it; null otherwise. It
   * goes away by itself once the filters list the question.
   */
  readonly createdNotice = computed((): { id: number; where: string; item: TheoryItem } | null => {
    if (this.createdNoticeDismissed() || !this.createdItem.hasValue()) return null;
    const item = this.createdItem.value();
    if (this.matchesFilters(item)) return null;
    const categories = (item.categories ?? []).map(category => category.name);
    const where = [
      theoryItemTypeLabel(this.i18n, item.type),
      categories.length ? categories.join(', ') : this.i18n.t('theoryBankUi.categories.none'),
    ].join(' · ');
    return { id: item.itemId, where, item };
  });

  /** Closes the notice without touching the filters. */
  dismissCreatedNotice(): void {
    this.createdNoticeDismissed.set(true);
  }

  /**
   * The first touch of the page ends the mark; the notice that offers to show the question is not one.
   * @param event the click or key press
   */
  protected onInteraction(event: Event): void {
    if (event.target instanceof Element && event.target.closest('.created-notice')) return;
    this.clearHighlight();
  }

  /** Ends the mark of the question just created or saved; the open question keeps its own. */
  clearHighlight(): void {
    clearTimeout(this.highlightTimer);
    if (this.highlightedId() !== null) {
      this.highlightedId.set(null);
    }
  }

  /**
   * Best-effort approximation of whether the search, type and category in use would list a
   * question. The search is cut like the one sent and compared ignoring case and accents; the
   * backend has the final word on what it matches, so this only decides whether to show a notice.
   * @param item the question
   * @returns true when the listing probably includes it
   */
  private matchesFilters(item: TheoryItem): boolean {
    const type = this.service.selectedType();
    if (type && item.type !== type) return false;
    const category = this.service.selectedCategory();
    if (category) {
      const ids = (item.categories ?? []).map(candidate => String(candidate.id));
      if (category === UNCATEGORIZED ? ids.length > 0 : !ids.includes(category)) return false;
    }
    const search = foldText(bankSearchText(this.service.search()));
    return !search || foldText(item.statement).includes(search);
  }

  /** "Ver": drops the search and filters and the order, so the new question is in sight, marked. */
  showCreated(): void {
    const notice = this.createdNotice();
    if (!notice) return;
    this.createdNoticeDismissed.set(true);
    this.clearFilters();
    this.service.sortBy(undefined);
    this.highlightedId.set(notice.id);
    clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.clearHighlight(), HIGHLIGHT_MS);
  }

  ngOnInit(): void {
    // Before the first reload, so it never lists the bank of the course seen before.
    this.service.useCourse(this.cohortId());
    // The listing stays as the professor left it, also after creating a question.
    this.applyUrlState();
    const created = Number(this.created());
    this.searchInput.set(this.service.search());
    this.highlightedId.set(created || Number(this.highlight()) || null);
    if (this.highlightedId()) {
      this.highlightTimer = setTimeout(() => this.clearHighlight(), HIGHLIGHT_MS);
    }
    if (created && this.activeFilterCount() > 0) {
      this.createdToCheck.set(created);
    }
    this.service.items.reload();
    afterNextRender(
      () => {
        // Without a way to measure (an old browser), the default page size is asked for.
        if (typeof ResizeObserver === 'undefined') {
          this.service.setPageSize(BANK_LIST_PAGE_SIZE);
        }
      },
      { injector: this.injector },
    );
  }

  /** Fewer letters than a search needs, typed in the box: the list keeps the last search. */
  readonly searchTooShort = computed(() => {
    const length = this.searchInput().trim().length;
    return length > 0 && length < SEARCH_MIN_LENGTH;
  });

  /** Letters a search needs, for its hint. */
  protected readonly searchMinLength = SEARCH_MIN_LENGTH;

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
    { page: BankPage<TheoryItemSummary> | undefined; course: string | undefined },
    BankPage<TheoryItemSummary> | undefined
  >({
    source: () => ({ page: this.items.value(), course: this.service.cohortId() }),
    // The page kept while loading belongs to the same course: another course starts empty.
    computation: (current, prev) =>
      current.page ?? (prev && prev.source.course === current.course ? prev.value : undefined),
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

  /** Questions per page: as many as fit what the window leaves, measured by the results area. */
  readonly pageSize = this.service.pageSize;

  /** The bank takes what the window leaves below the course header: the page never scrolls. */
  readonly frameHeight = windowFitHeight();

  /** Columns of the cards, as many as the measure fits; the list has one. */
  readonly cardColumns = signal(1);

  /** Size of one question in the current view, for measuring how many fit. */
  readonly fit = computed(() => (this.viewMode() === 'cards' ? CARDS_FIT : LIST_FIT));

  /**
   * Lists as many questions as fit the results area, and lays the cards out in its columns.
   * @param capacity rows and columns that fit, measured by the area
   */
  onCapacity(capacity: GenericPageCapacity): void {
    this.cardColumns.set(capacity.columns);
    clearTimeout(this.capacityTimer);
    if (this.service.pageSizeMeasured()) {
      // While the window is being resized, ask for the new size once it settles.
      this.capacityTimer = setTimeout(
        () => this.service.setPageSize(capacity.pageSize),
        CAPACITY_DELAY_MS,
      );
    } else {
      this.service.setPageSize(capacity.pageSize);
    }
  }

  private capacityTimer: ReturnType<typeof setTimeout> | undefined;

  /** Questions of the current page. */
  readonly pageItems = computed(() => this.lastPage()?.content ?? []);

  /** How many of the search and the filters narrow the list; the order is not one of them. */
  readonly activeFilterCount = computed(
    () =>
      [this.service.search(), this.service.selectedType(), this.service.selectedCategory()].filter(
        Boolean,
      ).length,
  );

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
      // First level only: a category counts the questions of its subcategories, which have their own filter.
      ...categoryRows(this.categories())
        .filter(({ depth }) => depth === 0)
        .map(({ category }) => ({
          value: String(category.id),
          label: this.i18n.t('theoryBankUi.categories.optionWithCount', {
            name: category.name,
            n: category.itemCount,
          }),
        })),
    ];
  });

  /** The first-level category of the filter: the parent when a subcategory is chosen. */
  private readonly filteredParentId = computed((): string | undefined => {
    const selected = this.service.selectedCategory();
    const category = this.categories().find(candidate => String(candidate.id) === selected);
    return category && hasParent(category) ? String(category.parentId) : selected;
  });

  /** Value shown by the category filter. */
  readonly selectedCategoryValue = computed(() => this.filteredParentId() ?? ALL_CATEGORIES);

  /** Options of the subcategory filter: «Todas» and each subcategory of the category chosen; none if it has none. */
  readonly subcategoryOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    const parent = this.filteredParentId();
    const children = this.categories()
      .filter(category => hasParent(category) && String(category.parentId) === parent)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (children.length === 0) return [];
    return [
      { value: ALL_CATEGORIES, label: this.i18n.t('theoryBankUi.categories.allSubs') },
      ...children.map(category => ({
        value: String(category.id),
        label: this.i18n.t('theoryBankUi.categories.optionWithCount', {
          name: category.name,
          n: category.itemCount,
        }),
      })),
    ];
  });

  /** Value shown by the subcategory filter: the subcategory chosen, or «Todas». */
  readonly selectedSubcategoryValue = computed(() =>
    this.service.selectedCategory() !== this.filteredParentId()
      ? (this.service.selectedCategory() ?? ALL_CATEGORIES)
      : ALL_CATEGORIES,
  );

  /** The drawer of the categories is open. */
  readonly managerOpen = signal(false);
  /** A create, rename, delete or assignment of categories is running. */
  readonly categoryBusy = signal(false);
  readonly newCategoryName = signal('');
  readonly renamingId = signal<number | null>(null);
  readonly createError = signal('');
  readonly renameError = signal('');
  /** The category a subcategory is being added to, its typed name and why it could not be created. */
  readonly addingToId = signal<number | null>(null);
  readonly childName = signal('');
  readonly childError = signal('');
  /** Result of the last action on the categories, for screen readers. */
  readonly categoryStatus = signal('');
  /** The category waiting for its delete confirmation, or null. */
  readonly deleting = signal<ItemCategory | null>(null);

  /** The confirmation of a deletion: it says that the subcategories go too, and how many. */
  readonly deleteMessage = computed((): string => {
    this.i18n.lang();
    const id = this.deleting()?.id;
    const n = this.categories().filter(
      category => id !== undefined && category.parentId === id,
    ).length;
    return n > 0
      ? this.i18n.t('theoryBankUi.categories.deleteConfirm.messageWithSubs', { n })
      : this.i18n.t('theoryBankUi.categories.deleteConfirm.message');
  });
  /** The question whose categories are being chosen from its row, or null. */
  readonly assigning = signal<TheoryItemSummary | null>(null);
  readonly assignedIds = signal<number[]>([]);
  readonly assignError = signal('');

  /** The question open in the side panel, or null. */
  readonly previewing = signal<TheoryItemSummary | null>(null);

  /** The question waiting for its retire confirmation, or null. */
  readonly discarding = signal<TheoryItemSummary | null>(null);

  /** A retire is running: no other one is asked meanwhile. */
  readonly discardBusy = signal(false);

  /** The content of the open question, read when the panel opens. */
  readonly preview = rxResource({
    params: () => this.previewing()?.itemId,
    stream: ({ params }) => this.service.getItem(params),
  });

  /** The data of the open question, as the list shows them. */
  readonly previewData = computed((): GenericDataItem[] => {
    this.i18n.lang();
    const item = this.previewing();
    if (!item) return [];
    const label = (key: string): string => this.i18n.t(`theoryBankUi.table.${key}`);
    return [
      { label: label('versionHeader'), value: formatVersion(this.i18n, item) },
      { label: label('usage'), value: formatUsage(this.i18n, item.usedInContents) },
      { label: label('categories'), value: formatCategories(this.i18n, item) },
      { label: label('lastEdit'), value: formatBankDate(item.createdAt, this.regionalFormat) },
    ];
  });

  /** Type of the open question, under its title. */
  readonly previewTypeLabel = computed(() => {
    this.i18n.lang();
    const item = this.previewing();
    return item ? theoryItemTypeLabel(this.i18n, item.type) : '';
  });

  /** Version of the open question, under its title. */
  readonly previewVersionLabel = computed(() => {
    this.i18n.lang();
    const item = this.previewing();
    return item ? this.i18n.t('theoryBankUi.preview.version', { number: item.versionNumber }) : '';
  });

  /** Place of the open question among those of the page; -1 when it is not on it. */
  private readonly previewIndex = computed(() => {
    const id = this.previewing()?.itemId;
    return this.pageItems().findIndex(item => item.itemId === id);
  });

  readonly hasPreviousPreview = computed(() => this.previewIndex() > 0);
  readonly hasNextPreview = computed(() => {
    const index = this.previewIndex();
    return index >= 0 && index < this.pageItems().length - 1;
  });

  /** "Question 2 of 6", read out politely when the open question changes. */
  readonly previewPositionLabel = computed(() => {
    this.i18n.lang();
    const index = this.previewIndex();
    return index < 0
      ? ''
      : this.i18n.t('theoryBankUi.preview.position', {
          current: index + 1,
          total: this.pageItems().length,
        });
  });

  /** The statement of the open question, cut short, for the polite announcement of the panel. */
  readonly previewTitle = computed(() => {
    const statement = this.previewing()?.statement ?? '';
    return statement.length > 120 ? `${statement.slice(0, 120)}…` : statement;
  });

  /** The row marked in the list: the open question, or the one just created or saved. */
  readonly markedId = computed(() => this.previewing()?.itemId ?? this.highlightedId());

  private readonly manager = viewChild(ItemCategoriesManagerComponent);

  /** The list, where the focus goes after moving to another page. */
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  /** The previous and next buttons of the panel, to move the focus between them. */
  private readonly previousNav = viewChild<string, ElementRef<HTMLElement>>('previousNav', {
    read: ElementRef,
  });
  private readonly nextNav = viewChild<string, ElementRef<HTMLElement>>('nextNav', {
    read: ElementRef,
  });

  /** The menu of each row, the same in the table and in the cards. */
  readonly rowActions = computed((): GenericTableAction[] => {
    this.i18n.lang();
    const label = (key: string): string => this.i18n.t(`theoryBankUi.actions.${key}`);
    return [
      { id: ROW_ACTIONS.view, label: label('view') },
      { id: ROW_ACTIONS.edit, label: label('edit') },
      { id: ROW_ACTIONS.duplicate, label: label('duplicate') },
      // The categories belong to a course: the bank without one has none to assign.
      ...(this.cohortId()
        ? [{ id: ROW_ACTIONS.categories, label: this.i18n.t('theoryBankUi.categories.rowAction') }]
        : []),
      { id: ROW_ACTIONS.discard, label: label('discard'), danger: true },
    ];
  });

  /** The menu of the panel: the secondary actions of a row, in the order the panel offers them. */
  readonly previewMenu = computed((): GenericMenuItem[] => {
    const byId = new Map(this.rowActions().map(action => [action.id, action]));
    return [ROW_ACTIONS.duplicate, ROW_ACTIONS.categories, ROW_ACTIONS.discard].flatMap(id => {
      const action = byId.get(id);
      return action ? [{ id, label: action.label, danger: action.danger }] : [];
    });
  });

  /** Where a new question is created, inside the course; the list of courses before it is read. */
  readonly newQuestionLink = computed(() => {
    const cohortId = this.cohortId();
    return cohortId ? newQuestionUrl(cohortId) : bankUrl(undefined);
  });

  /** HU108: where questions are imported from a file; like creating one, only inside a course. */
  readonly importQuestionsLink = computed(() => {
    const cohortId = this.cohortId();
    return cohortId ? importQuestionsUrl(cohortId) : bankUrl(undefined);
  });

  /** One placeholder row per question of a page while the first page loads. */
  readonly skeletonRows = computed(() =>
    Array.from({ length: this.pageSize() }, (_, index) => index),
  );

  /** Number of questions of the bank across every page, with the current filter. */
  readonly totalItems = computed(() => this.lastPage()?.totalElements ?? 0);

  /** Number of pages of the bank, with the current filter. */
  readonly totalPages = computed(() => this.lastPage()?.totalPages ?? 0);

  /** How many questions the current filter finds. */
  readonly countText = computed(() => {
    this.i18n.lang();
    const total = this.totalItems();
    return this.i18n.t(total === 1 ? 'theoryBankUi.countOne' : 'theoryBankUi.countMany', {
      n: total,
    });
  });

  /**
   * The count shown next to the filters: every question of the bank, or how many the search and
   * filters find. The backend sends no total without them, so "N of M" is not shown.
   * Empty until a page has arrived.
   */
  readonly visibleCount = computed(() => {
    this.i18n.lang();
    if (!this.lastPage()) return '';
    if (this.activeFilterCount() === 0) return this.countText();
    const total = this.totalItems();
    return this.i18n.t(
      total === 1 ? 'theoryBankUi.countFilteredOne' : 'theoryBankUi.countFilteredMany',
      { n: total },
    );
  });

  /** Announced to screen readers: the search running, then how many questions it found. */
  readonly statusText = computed(() => {
    if (this.items.isLoading()) {
      return this.i18n.t('theoryBankUi.searching');
    }
    if (!this.items.hasValue()) {
      return '';
    }
    const pages = this.totalPages();
    return pages > 1
      ? `${this.countText()}. ${this.i18n.t('theoryBankUi.pageStatus', { page: this.currentPage() + 1, pages })}`
      : this.countText();
  });

  constructor() {
    // ← and → page the bank, as the arrows of its pager do.
    arrowPaging({ step: delta => this.stepPage(delta) });

    // A page past the end (e.g. after deleting the last question of the last
    // page) comes back empty: move to the last page that still has questions.
    effect(() => {
      const pages = this.totalPages();
      if (pages > 0 && this.pageItems().length === 0 && this.currentPage() >= pages) {
        this.service.goToPage(pages - 1);
      }
    });

    // The URL follows the listing, so Back, a reload or a shared link open the same list. It
    // replaces the history entry instead of navigating: a navigation would make the layout move
    // the focus to the page content, out of the search box, on every search.
    effect(() => {
      const sort = this.service.sort();
      const page = this.currentPage();
      const url = this.router.createUrlTree([], {
        queryParams: {
          q: this.service.search() || null,
          type: this.service.selectedType() ?? null,
          category: this.service.selectedCategory() ?? null,
          sort: sort ? `${sort.field},${sort.direction}` : null,
          page: page > 0 ? page + 1 : null,
          created: null,
          highlight: null,
        },
        queryParamsHandling: 'merge',
      });
      this.location.replaceState(this.router.serializeUrl(url));
    });

    this.destroyRef.onDestroy(() => {
      clearTimeout(this.searchTimer);
      clearTimeout(this.highlightTimer);
    });
  }

  /**
   * Takes the search, the filters, the order and the page from the URL. Without
   * any of them the listing stays as the professor left it in this session.
   */
  private applyUrlState(): void {
    const [q, type, category, sort, page] = [
      this.q(),
      this.type(),
      this.category(),
      this.sort(),
      this.page(),
    ];
    if ([q, type, category, sort, page].every(value => value === undefined)) {
      return;
    }
    this.service.searchStatements(q ?? '');
    this.service.filterByType(type && isTheoryItemType(type) ? type : undefined);
    // An empty `category=` stands for no filter.
    this.service.filterByCategory(category?.trim() === '' ? undefined : category);
    this.service.sortBy(sort ? parseSortOption(sort) : undefined);
    const pageNumber = Number(page);
    if (Number.isInteger(pageNumber) && pageNumber > 1) {
      this.service.goToPage(pageNumber - 1);
    }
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
      this.activeFilterCount() > 0 ? 'theoryBankUi.emptyTryOther' : 'theoryBankUi.emptyStart',
    );
  });

  /**
   * Searches as the professor types: once the text stops changing for a moment and is long
   * enough to narrow the bank. Emptying the box lists the whole bank at once.
   * @param text the current text of the search box
   */
  onSearchInput(text: string): void {
    this.searchInput.set(text);
    clearTimeout(this.searchTimer);
    const length = text.trim().length;
    if (length === 0) {
      this.applySearch();
    } else if (length >= SEARCH_MIN_LENGTH) {
      this.searchTimer = setTimeout(() => this.applySearch(), SEARCH_DELAY_MS);
    }
  }

  /** Applies the typed search right away (Enter, or when the typing stops). */
  applySearch(): void {
    clearTimeout(this.searchTimer);
    const text = this.searchInput().trim();
    if (text !== this.service.search()) {
      this.service.searchStatements(text);
    }
  }

  /** Empties the search box and lists the whole bank again. */
  clearSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchInput.set('');
    this.service.searchStatements('');
  }

  /** Drops the search and the filters at once; the order stays. */
  clearFilters(): void {
    this.clearSearch();
    this.service.filterByType(undefined);
    this.service.filterByCategory(undefined);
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
   * HU110: applies the subcategory chosen in its filter; «Todas» goes back to the whole category.
   * @param value a subcategory id, or `ALL` for every subcategory of the category
   */
  onSubcategoryChange(value: string): void {
    this.service.filterByCategory(value === ALL_CATEGORIES ? this.filteredParentId() : value);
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
   * HU110: creates a subcategory. Its errors (a repeated name among its siblings, the limit of 20)
   * stay on its own form.
   * @param create the parent and the trimmed name
   */
  createSubcategory({ parentId, name }: SubcategoryCreate): void {
    this.childError.set('');
    this.categoryBusy.set(true);
    this.categoryService.create(name, parentId).subscribe({
      next: created => {
        this.categoryBusy.set(false);
        this.childName.set('');
        this.addingToId.set(null);
        this.categoryStatus.set(
          this.i18n.t('theoryBankUi.categories.created', { name: created.name }),
        );
      },
      error: err => {
        this.categoryBusy.set(false);
        this.childError.set(this.nameError(err));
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
          isCategoryReadOnly(err)
            ? this.i18n.t(CATEGORY_READ_ONLY_KEY)
            : (errorCodeMessage(err, this.i18n) ??
                this.i18n.t('theoryBankUi.categories.deleteFailed')),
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
   * Runs the action chosen in the menu of a row.
   * @param action the action and the question of its row
   */
  onRowAction({ id, item }: BankRowAction): void {
    switch (id) {
      case ROW_ACTIONS.view:
        this.openPreview(item);
        break;
      case ROW_ACTIONS.edit:
        void this.router.navigate(this.editLink(item));
        break;
      case ROW_ACTIONS.duplicate:
        this.duplicate(item);
        break;
      case ROW_ACTIONS.categories:
        this.openCategories(item);
        break;
      case ROW_ACTIONS.discard:
        this.askDiscard(item);
        break;
    }
  }

  /**
   * Opens a question in the side panel, without leaving the list.
   * @param item the question
   */
  openPreview(item: TheoryItemSummary): void {
    this.clearHighlight();
    this.previewing.set(item);
  }

  /**
   * Runs an action of the panel's menu on the open question.
   * @param menuItem the entry picked
   * @param item the open question
   */
  onPreviewAction(menuItem: GenericMenuItem, item: TheoryItemSummary): void {
    this.onRowAction({ id: menuItem.id, item });
  }

  /**
   * Opens the previous or next question of the current page in the panel.
   * @param delta -1 for the previous, 1 for the next
   */
  stepPreview(delta: -1 | 1): void {
    const target = this.pageItems()[this.previewIndex() + delta];
    if (!target) return;
    this.previewing.set(target);
    // A button that disables itself at the edge would drop the focus: pass it to the other one,
    // once it has rendered enabled (a disabled button cannot take the focus).
    const atEdge = this.pageItems()[this.previewIndex() + delta] === undefined;
    if (atEdge) {
      const other = delta === 1 ? this.previousNav() : this.nextNav();
      afterNextRender(() => other?.nativeElement.querySelector('button')?.focus(), {
        injector: this.injector,
      });
    }
  }

  /** Closes the side panel of the question. */
  closePreview(): void {
    this.previewing.set(null);
  }

  /**
   * Where a question is edited, inside the course when the bank is one.
   * @param item the question
   * @returns the router commands of its editor
   */
  editLink(item: TheoryItemSummary): string[] {
    return editQuestionUrl(item.itemId, this.cohortId());
  }

  /**
   * Starts a new question of the course from a copy of this one.
   * @param item the question to copy
   */
  duplicate(item: TheoryItemSummary): void {
    const cohortId = this.cohortId();
    if (!cohortId) {
      // The bank lives in a course (HU111): without one there is nowhere to create the copy.
      this.toast.error(this.i18n.t('theoryBankUi.duplicateNoCourse'));
      return;
    }
    void this.router.navigate(newQuestionUrl(cohortId), {
      queryParams: { from: item.itemId },
    });
  }

  /**
   * HU110: opens the categories of a question, from its row or its panel.
   * @param item the question
   */
  openCategories(item: TheoryItemSummary): void {
    this.closePreview();
    this.assignError.set('');
    this.assignedIds.set((item.categories ?? []).map(category => category.id));
    this.assigning.set(item);
  }

  /**
   * Asks before retiring a question; never while another retire is running.
   * @param item the question
   */
  askDiscard(item: TheoryItemSummary): void {
    if (!this.discardBusy()) {
      this.discarding.set(item);
    }
  }

  /** The professor confirmed: the question leaves the bank (HU59 #3023, a logical deletion). */
  confirmDiscard(): void {
    const item = this.discarding();
    this.discarding.set(null);
    if (!item) return;
    this.discardBusy.set(true);
    this.service.deleteItem(item.itemId).subscribe({
      next: () => {
        this.discardBusy.set(false);
        if (this.previewing()?.itemId === item.itemId) {
          this.closePreview();
        }
        this.categoryService.reload();
        this.toast.success(this.i18n.t('theoryBankUi.discarded'));
      },
      error: err => {
        this.discardBusy.set(false);
        this.toast.error(
          parseBackendError(this.i18n, err).generalError ??
            this.i18n.t('theoryBankUi.editor.discardFailed'),
        );
      },
    });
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
        // ERR-060: the server wording never reaches the professor; the drawer explains what to
        // check with the copy of its own dictionary.
        this.assignError.set(
          (isCategoryReadOnly(err) ? this.i18n.t(CATEGORY_READ_ONLY_KEY) : undefined) ??
            parsed.fieldErrors['category_ids'] ??
            errorCodeMessage(err, this.i18n) ??
            this.i18n.t('theoryBankUi.categories.assignFailedDetail'),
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
    if (isCategoryReadOnly(err)) return this.i18n.t(CATEGORY_READ_ONLY_KEY);
    return (
      parsed.fieldErrors['name'] ??
      parsed.fieldErrors['parent_id'] ??
      errorCodeMessage(err, this.i18n) ??
      this.i18n.t('theoryBankUi.categories.saveFailed')
    );
  }

  /**
   * Lists another page of the bank and takes the focus to its top, as after turning a page.
   * @param page zero-based page number
   */
  goToPage(page: number): void {
    this.service.goToPage(page);
    this.results()?.nativeElement.focus();
  }

  /**
   * Moves one page back or forward, when there is one.
   * @param delta -1 for the previous page, 1 for the next one
   */
  stepPage(delta: -1 | 1): void {
    const next = this.currentPage() + delta;
    if (next >= 0 && next < this.totalPages()) {
      this.goToPage(next);
    }
  }
}
