import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericSelect,
  GenericSelectOption,
  GenericPageLoading,
} from '@2026-p4-fe/ui';

import {
  FieldErrors,
  parseBackendError,
  theoryItemTypeLabel,
  TheoryItem,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { bankUrl, routeCohortId } from '../../data-access/course-bank';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { ItemCategoryPickerComponent } from '../../ui/item-category-picker/item-category-picker.component';
import {
  EDITABLE_THEORY_ITEM_TYPES,
  TheoryItemFormComponent,
} from '../../ui/theory-item-form/theory-item-form.component';
import { injectHeldNavigation } from '../../../data-access/held-navigation';
import { LeaveConfirmable } from '../../../data-access/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../../core/i18n';

/**
 * Question Editor Page component for creating, editing, and logically deleting
 * theoretical questions across the supported types (HU59, Tasks #3021, #3022, #3023; HU70, Task #3472;
 * HU13, Task #4904 for the open answer).
 */
@Component({
  selector: 'app-question-editor-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericSelect,
    GenericConfirmModal,
    GenericBadge,
    GenericCallout,
    GenericPageLoading,
    TheoryItemFormComponent,
    ItemCategoryPickerComponent,
    TPipe,
  ],
  templateUrl: './question-editor-page.component.html',
  styleUrl: './question-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionEditorPageComponent implements OnInit, LeaveConfirmable {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly bankService = inject(TheoryBankService);
  private readonly categoryService = inject(ItemCategoryService);

  /**
   * Optional itemId input from route param (e.g. /questions/:itemId/edit).
   */
  readonly itemId = input<string | undefined>();

  /** HU111: the course whose bank the question belongs to; the editor goes back there. */
  private readonly cohortId = routeCohortId();

  /** The bank to go back to: the course tab, or the standalone bank outside a course. */
  readonly bankLink = computed(() => bankUrl(this.cohortId()));

  // State signals
  readonly isEditMode = computed(() => !!this.itemId());
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleteModalOpen = signal(false);
  readonly isDeleting = signal(false);

  // Existing item details in edit mode (HU59 #3023)
  readonly activeItem = signal<TheoryItem | null>(null);

  /** Version an edit creates when saved, named on the save button instead of explained. */
  readonly nextVersion = computed(() => (this.activeItem()?.versionNumber ?? 0) + 1);

  // Question type; the fields of each type live in the shared form
  readonly selectedType = signal<TheoryItemType>('MULTIPLE_CHOICE');

  /** The statement and type-specific fields (HU59 #3021, HU70 #3472); absent while loading. */
  private readonly form = viewChild(TheoryItemFormComponent);

  /** HU110: the professor's categories to choose from. */
  readonly categories = computed((): readonly ItemCategory[] =>
    this.categoryService.categories.hasValue() ? this.categoryService.categories.value() : [],
  );

  /** HU110: the categories chosen for the question. */
  readonly selectedCategoryIds = signal<number[]>([]);

  /** The categories the question had when it was opened (or last saved). */
  private readonly savedCategoryIds = signal<number[]>([]);

  /** HU110: the chosen categories differ from the saved ones. */
  readonly categoriesChanged = computed(() => {
    const saved = new Set(this.savedCategoryIds());
    const chosen = this.selectedCategoryIds();
    return chosen.length !== saved.size || chosen.some(id => !saved.has(id));
  });

  /** Whether the form holds edits that were not saved yet; merely opening a question is none. */
  readonly hasUnsavedChanges = computed(
    () => !this.isLoading() && (!!this.form()?.dirty() || this.categoriesChanged()),
  );

  /** Holds the navigation that leaves the page while its confirmation is open. */
  private readonly leave = injectHeldNavigation();

  /** The navigation the guard held back for unsaved edits, or null. */
  readonly pendingNavigation = this.leave.pending;

  // Error feedback state (HU59 #3022)
  readonly fieldErrors = signal<FieldErrors>({});
  readonly generalError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Type dropdown options
  readonly typeOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return EDITABLE_THEORY_ITEM_TYPES.map(type => ({
      value: type,
      label: theoryItemTypeLabel(this.i18n, type),
    }));
  });

  ngOnInit(): void {
    const id = this.itemId();
    if (id) {
      this.loadItem(Number(id));
    }
  }

  /**
   * Loads an existing question for versioned editing (#3023).
   */
  loadItem(id: number): void {
    this.isLoading.set(true);
    this.bankService.getItem(id).subscribe({
      next: item => {
        this.activeItem.set(item);
        this.selectedType.set(item.type);
        this.resetCategories((item.categories ?? []).map(category => category.id));
        this.isLoading.set(false);
      },
      error: err => {
        if (err instanceof HttpErrorResponse && (err.status === 403 || err.status === 404)) {
          this.generalError.set(this.i18n.t('theoryBankUi.editor.notFound'));
        } else {
          const parsed = parseBackendError(this.i18n, err);
          this.generalError.set(
            parsed.generalError ?? this.i18n.t('theoryBankUi.editor.loadFailed'),
          );
        }
        this.isLoading.set(false);
      },
    });
  }

  // --- Save / Submit ---
  saveQuestion(): void {
    this.fieldErrors.set({});
    this.generalError.set(null);
    this.successMessage.set(null);

    const form = this.form();
    if (!form) return;
    const validationError = form.validationError();
    if (validationError) {
      this.generalError.set(validationError);
      return;
    }

    const dto = form.buildRequest();
    this.isSaving.set(true);

    const activeId = this.itemId();
    if (activeId && !form.dirty() && this.categoriesChanged()) {
      // HU110 (CA2): only the categories changed, so no new version is created.
      this.saveCategories(Number(activeId), () =>
        this.successMessage.set(
          this.i18n.t('theoryBankUi.categories.savedNoVersion', {
            number: this.activeItem()?.versionNumber ?? 1,
          }),
        ),
      );
    } else if (activeId) {
      // Versioned update (HU59 #3023)
      this.bankService.updateItem(Number(activeId), dto).subscribe({
        next: response => {
          this.activeItem.set(response);
          const updated = this.i18n.t('theoryBankUi.editor.updated', {
            number: response.versionNumber,
          });
          if (this.categoriesChanged()) {
            this.saveCategories(Number(activeId), () => this.successMessage.set(updated));
          } else {
            this.isSaving.set(false);
            this.successMessage.set(updated);
          }
        },
        error: err => this.showSaveError(err),
      });
    } else {
      // Creation (HU59 #3021), only in the bank of a course (HU111): the route exists only there.
      const cohortId = this.cohortId();
      if (!cohortId) {
        this.isSaving.set(false);
        return;
      }
      const categoryIds = this.selectedCategoryIds();
      const request = categoryIds.length ? { ...dto, categoryIds } : dto;
      this.bankService.createItem(request, cohortId).subscribe({
        next: response => {
          this.isSaving.set(false);
          this.categoryService.reload();
          // Saved: the professor leaves with nothing to lose, so the guard does not ask.
          void this.leave.runUnguarded(() =>
            this.router.navigate(this.bankLink(), {
              queryParams: { created: response.itemId },
            }),
          );
        },
        error: err => this.showSaveError(err),
      });
    }
  }

  /**
   * HU110: saves the categories of an existing question. It does not create a version.
   * @param itemId the question
   * @param done what to show once they are saved
   */
  private saveCategories(itemId: number, done: () => void): void {
    this.categoryService.assign(itemId, this.selectedCategoryIds()).subscribe({
      next: saved => {
        this.isSaving.set(false);
        this.resetCategories(saved.map(category => category.id));
        this.bankService.reload();
        done();
      },
      error: err => {
        this.isSaving.set(false);
        const parsed = parseBackendError(this.i18n, err);
        this.generalError.set(
          parsed.fieldErrors['category_ids'] ??
            parsed.generalError ??
            this.i18n.t('theoryBankUi.categories.assignFailed'),
        );
      },
    });
  }

  /**
   * Takes a set of categories as the saved one.
   * @param ids the categories of the question
   */
  private resetCategories(ids: number[]): void {
    this.savedCategoryIds.set(ids);
    this.selectedCategoryIds.set(ids);
  }

  /**
   * Shows why a save failed. A 400 marks each field next to its input. A 409
   * is an edit the service refuses as a whole (HU48: an option id reused with
   * another meaning, or teacher review in an immediate content); it names a
   * field the form has no place for (`type`, `payload.option_ids`), so it goes
   * to the general message instead of being silently dropped.
   * @param err the failed create or update
   */
  private showSaveError(err: unknown): void {
    this.isSaving.set(false);
    const parsed = parseBackendError(this.i18n, err);
    if (err instanceof HttpErrorResponse && err.status === 409) {
      const messages = [...Object.values(parsed.fieldErrors), parsed.generalError];
      this.generalError.set(messages.filter(Boolean).join('; '));
      return;
    }
    this.fieldErrors.set(parsed.fieldErrors);
    if (parsed.generalError) {
      this.generalError.set(parsed.generalError);
    }
  }

  // --- Logical deletion (HU59 #3023) ---

  /** Asks before the logical deletion; never while one is already running. */
  openDeleteModal(): void {
    if (this.isDeleting()) return;
    this.isDeleteModalOpen.set(true);
  }

  /** The professor confirmed: the question is retired and the page goes back to the bank. */
  confirmDelete(): void {
    const id = this.itemId();
    if (!id || this.isDeleting()) return;

    this.isDeleting.set(true);
    this.bankService.deleteItem(Number(id)).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.categoryService.reload();
        // The question is gone: pending edits have nothing left to be saved into.
        void this.leave.runUnguarded(() => this.router.navigate(this.bankLink()));
      },

      error: err => {
        this.isDeleting.set(false);
        const parsed = parseBackendError(this.i18n, err);
        this.generalError.set(
          parsed.generalError ?? this.i18n.t('theoryBankUi.editor.discardFailed'),
        );
      },
    });
  }

  // --- Unsaved changes ---

  /**
   * Asked by the route guard before any navigation leaves the page (the sidebar, the back link,
   * the browser's Back button). With unsaved edits it holds the navigation and asks first.
   * @param targetUrl the URL the router was heading to
   * @returns whether the page can be left right away
   */
  canLeave(targetUrl: string): boolean {
    if (this.leave.isBypassed() || !this.hasUnsavedChanges()) {
      return true;
    }
    this.leave.hold(targetUrl);
    return false;
  }

  /** Leaves through the held navigation; the edits are dropped with the page. */
  confirmLeave(): void {
    this.leave.confirm();
  }

  /** Stays on the page with the edits untouched. */
  cancelLeave(): void {
    this.leave.cancel();
  }
}
