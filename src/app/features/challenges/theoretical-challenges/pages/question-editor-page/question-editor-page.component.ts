import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericSelect,
  GenericSelectOption,
  GenericPageLoading,
} from '@2026-p4-fe/ui';

import {
  FieldErrors,
  ImpactSummary,
  needsConfirmation,
  parseBackendError,
  requestLevelErrors,
  summarizeImpacts,
  theoryItemTypeLabel,
  TheoryItem,
  TheoryItemRequest,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { bankUrl, routeCohortId } from '../../data-access/course-bank';
import { windowFitHeight } from '../../ui/window-fit';
import { THEORY_TYPE_HELP_TOPICS, TypeWithHelp } from '../../help-topics';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import { TheoryBankService } from '../../data-access/theory-bank.service';
import { challengeErrorStatus } from '../../../data-access/challenge-error-message';
import { ItemCategoryPickerComponent } from '../../ui/item-category-picker/item-category-picker.component';
import {
  EDITABLE_THEORY_ITEM_TYPES,
  TheoryItemFormComponent,
} from '../../ui/theory-item-form/theory-item-form.component';
import { RecalculationConfirmComponent } from '../../ui/recalculation-confirm/recalculation-confirm.component';
import { injectHeldNavigation } from '../../../data-access/held-navigation';
import { LeaveConfirmable } from '../../../data-access/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';

/**
 * Whether two category choices hold the same categories, in any order.
 * @param a one choice
 * @param b the other
 * @returns true when they are the same set
 */
function sameIds(a: readonly number[], b: readonly number[]): boolean {
  const set = new Set(a);
  return a.length === b.length && b.every(id => set.has(id));
}

/**
 * Question Editor Page component for creating, editing, and logically deleting
 * theoretical questions across the supported types (HU59, Tasks #3021, #3022, #3023; HU70, Task #3472;
 * HU13, Task #4904 for the open answer).
 *
 * Saving goes back to the bank, where a toast confirms it and the question is marked. A new
 * question can also be created while staying here, to load several in a row, and it can start
 * from a copy of another one (`?from=<itemId>`).
 */
@Component({
  selector: 'app-question-editor-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericSelect,
    GenericConfirmModal,
    GenericBadge,
    GenericCallout,
    GenericPageLoading,
    TheoryItemFormComponent,
    RecalculationConfirmComponent,
    ItemCategoryPickerComponent,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './question-editor-page.component.html',
  styleUrl: './question-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-fit-viewport': '' },
})
export class QuestionEditorPageComponent implements OnInit, LeaveConfirmable {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly bankService = inject(TheoryBankService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly categoryService = inject(ItemCategoryService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);

  /**
   * Optional itemId input from route param (e.g. /questions/:itemId/edit).
   */
  readonly itemId = input<string | undefined>();

  /** Query parameter of a new question that starts as a copy of this question of the bank. */
  readonly from = input<string | undefined>();

  /** The question a new one was copied from, which fills the form; null otherwise. */
  readonly sourceItem = signal<TheoryItem | null>(null);

  /**
   * Counts the questions created in a row with "Crear y cargar otra". Each new value builds
   * the form again, blank.
   */
  readonly formRound = signal(0);

  /** The last question created with "Crear y cargar otra", announced beside the buttons. */
  readonly createdNote = signal<string | null>(null);

  /** HU111: the course whose bank the question belongs to; the editor goes back there. */
  private readonly cohortId = routeCohortId();

  /** The bank to go back to: the tab of the course. */
  readonly bankLink = computed(() => bankUrl(this.cohortId()));

  // State signals
  readonly isEditMode = computed(() => !!this.itemId());
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleteModalOpen = signal(false);
  readonly isDeleting = signal(false);

  /** HU51: the impact of the edit waiting for the professor's confirmation. */
  readonly impact = signal<ImpactSummary | null>(null);
  readonly isConfirmOpen = signal(false);
  /** HU48/HU51: optional reason typed in the confirmation. */
  readonly reason = signal('');
  /** The edit the confirmation is about; saved as is once confirmed. */
  private pendingEdit: TheoryItemRequest | null = null;

  // Existing item details in edit mode (HU59 #3023)
  readonly activeItem = signal<TheoryItem | null>(null);

  /** Version an edit creates when saved, named on the save button instead of explained. */
  readonly nextVersion = computed(() => (this.activeItem()?.versionNumber ?? 0) + 1);

  // Question type; the fields of each type live in the shared form
  readonly selectedType = signal<TheoryItemType>('MULTIPLE_CHOICE');

  /** The statement and type-specific fields (HU59 #3021, HU70 #3472); absent while loading. */
  private readonly form = viewChild(TheoryItemFormComponent);

  /** The form element, whose first field gets the focus when a new question starts. */
  private readonly formElement = viewChild<ElementRef<HTMLElement>>('editorForm');

  /** Where a problem with the question is shown; it takes the focus so it is never missed. */
  private readonly errorBox = viewChild<ElementRef<HTMLElement>>('errorBox');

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

  // Type dropdown options
  readonly typeOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return EDITABLE_THEORY_ITEM_TYPES.map(type => ({
      value: type,
      label: theoryItemTypeLabel(this.i18n, type),
    }));
  });

  /** What the chosen type is, beside its select; none for a type without an approved help. */
  readonly typeHelp = computed(
    () => THEORY_TYPE_HELP_TOPICS[this.selectedType() as TypeWithHelp] ?? null,
  );

  /** The editor takes what the window leaves below the course header: the page never scrolls. */
  readonly frameHeight = windowFitHeight();

  ngOnInit(): void {
    const id = this.itemId();
    const from = Number(this.from());
    if (id) {
      this.loadItem(Number(id));
    } else if (from) {
      this.loadSource(from);
    }
  }

  /**
   * Fills a new question with a copy of another one: same type, content and categories.
   * The copy is the starting point, so it is not an unsaved change until it is edited.
   * @param id the question to copy
   */
  private loadSource(id: number): void {
    this.isLoading.set(true);
    this.bankService.getItem(id).subscribe({
      next: item => {
        this.sourceItem.set(item);
        this.selectedType.set(item.type);
        this.resetCategories((item.categories ?? []).map(category => category.id));
        this.isLoading.set(false);
      },
      error: () => {
        this.generalError.set(this.i18n.t('theoryBankUi.editor.copyFailed'));
        this.isLoading.set(false);
      },
    });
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
        // Read through `challengeErrorStatus`: in production the auth interceptor wraps the problem in an ApiError.
        const status = challengeErrorStatus(err);
        if (status === 403 || status === 404) {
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

  /**
   * Saves the question. An edit goes back to the bank; a new question too, unless the
   * professor asked to load another one right away.
   * @param another true to stay with a blank form after creating the question
   */
  saveQuestion(another = false): void {
    this.fieldErrors.set({});
    this.generalError.set(null);

    const form = this.form();
    if (!form || this.isDeleting()) return;
    const validationError = form.validationError();
    if (validationError) {
      this.showError(validationError);
      return;
    }

    const dto = form.buildRequest();
    this.isSaving.set(true);

    const activeId = this.itemId();
    if (activeId && !form.dirty() && this.categoriesChanged()) {
      // HU110 (CA2): only the categories changed, so no new version is created.
      this.saveCategories(Number(activeId), () =>
        this.backToBank(
          this.i18n.t('theoryBankUi.categories.savedNoVersion', {
            number: this.activeItem()?.versionNumber ?? 1,
          }),
        ),
      );
    } else if (activeId) {
      // HU51 (CI-66): before a versioned update (HU59 #3023), see what it would recalculate. An
      // erratum saves right away; a recalculation waits for the professor's confirmation.
      // Tied to the page: leaving while the preview is pending must not save the abandoned edit.
      this.bankService
        .previewImpact(Number(activeId), dto)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: impact => {
            if (this.previewIsStale(dto)) {
              this.isSaving.set(false);
              return;
            }
            if (!needsConfirmation(impact)) {
              this.update(Number(activeId), dto);
              return;
            }
            this.pendingEdit = dto;
            this.impact.set(summarizeImpacts([impact]));
            this.reason.set('');
            this.isConfirmOpen.set(true);
          },
          error: err => {
            // A late failure of an abandoned save is not shown over the dialog the professor moved to.
            if (this.previewIsStale(dto)) {
              this.isSaving.set(false);
              return;
            }
            this.showSaveError(err);
          },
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
          const created = this.i18n.t('theoryBankUi.created');
          if (another) {
            // Said next to the buttons, not in a toast: a toast would cover them while the
            // professor goes on loading questions.
            this.createdNote.set(created);
            this.startAnother();
            return;
          }
          this.toast.success(created);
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
   * HU51: whether the impact (or its failure) arrived for an abandoned save. The impact answers for the edit
   * as it was when saving: if the professor changed the question, opened another dialog (the deletion or the
   * leave one) or confirmed a deletion that is still running, the save is dropped. Nothing was written, the
   * newer edit stays in the form, and saving again asks with it.
   * @param dto the edit the impact was asked for
   * @returns true when the save must be dropped
   */
  private previewIsStale(dto: TheoryItemRequest): boolean {
    const changed = JSON.stringify(this.form()?.buildRequest()) !== JSON.stringify(dto);
    return (
      changed || this.isDeleteModalOpen() || this.isDeleting() || this.pendingNavigation() !== null
    );
  }

  /** HU51: the professor confirmed the recalculation; the edit is saved with the confirmation. */
  confirmRecalculation(): void {
    const id = this.itemId();
    const edit = this.pendingEdit;
    this.pendingEdit = null;
    if (!id || !edit) return;
    const reason = this.reason().trim();
    this.update(Number(id), {
      ...edit,
      recalculationConfirmed: true,
      ...(reason ? { reason } : {}),
    });
  }

  /** HU51: the professor cancelled (button or Esc): nothing is saved and the form stays as it was. */
  cancelRecalculation(): void {
    this.pendingEdit = null;
    this.isSaving.set(false);
  }

  /**
   * Saves a versioned update (HU59 #3023).
   * @param id the question being edited
   * @param dto the edit, with the confirmation when it recalculates (HU51)
   */
  private update(id: number, dto: TheoryItemRequest): void {
    this.bankService
      .updateItem(id, dto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.activeItem.set(response);
          const updated = this.i18n.t('theoryBankUi.editor.updated', {
            number: response.versionNumber,
          });
          // HU110: categories chosen along with the edit are saved after the new version.
          if (this.categoriesChanged()) {
            this.saveCategories(id, () => this.backToBank(updated), updated);
          } else {
            this.isSaving.set(false);
            this.backToBank(updated);
          }
        },
        error: err => this.showSaveError(err),
      });
  }

  /**
   * HU110: saves the categories of an existing question. It does not create a version.
   * @param itemId the question
   * @param done what to show once they are saved
   * @param versionSaved the note of the version just saved with them, if any: when only the
   * categories fail, the professor learns that the version did save
   */
  private saveCategories(itemId: number, done: () => void, versionSaved?: string): void {
    const submitted = this.selectedCategoryIds();
    this.categoryService.assign(itemId, submitted).subscribe({
      next: saved => {
        this.isSaving.set(false);
        const savedIds = saved.map(category => category.id);
        this.savedCategoryIds.set(savedIds);
        // A choice the professor changed while saving is kept: it is still pending, not the saved one.
        if (sameIds(this.selectedCategoryIds(), submitted)) {
          this.selectedCategoryIds.set(savedIds);
        }
        this.bankService.reload();
        done();
      },
      error: err => {
        this.isSaving.set(false);
        const parsed = parseBackendError(this.i18n, err);
        // ERR-060: the drawer's own copy explains what to check, never the server wording.
        const reason =
          parsed.fieldErrors['category_ids'] ??
          parsed.generalError ??
          this.i18n.t('theoryBankUi.categories.assignFailedDetail');
        this.generalError.set(
          versionSaved
            ? this.i18n.t('theoryBankUi.editor.versionSavedCategoriesFailed', {
                saved: versionSaved,
                reason,
              })
            : reason,
        );
      },
    });
  }

  /**
   * Confirms a saved edit and goes back to the bank, where the question is marked. Saved, the
   * professor leaves with nothing to lose, so the guard does not ask.
   * @param message what was saved
   */
  private backToBank(message: string): void {
    this.toast.success(message);
    void this.leave.runUnguarded(() =>
      this.router.navigate(this.bankLink(), { queryParams: { highlight: this.itemId() } }),
    );
  }

  /**
   * After "Crear y cargar otra": a blank form of the same type and categories, with the focus on
   * its first field. A copy leaves the URL, so a reload does not copy it again.
   */
  private startAnother(): void {
    this.sourceItem.set(null);
    this.fieldErrors.set({});
    this.resetCategories(this.selectedCategoryIds());
    this.formRound.update(round => round + 1);
    if (this.from()) {
      void this.leave.runUnguarded(() =>
        this.router.navigate([], {
          queryParams: { from: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );
    }
    afterNextRender(
      () =>
        this.formElement()
          ?.nativeElement.querySelector<HTMLElement>('textarea, input:not([type="hidden"])')
          ?.focus(),
      { injector: this.injector },
    );
  }

  /**
   * Shows a problem with the question and takes the focus to it.
   * @param message what to fix
   */
  private showError(message: string): void {
    this.generalError.set(message);
    afterNextRender(() => this.errorBox()?.nativeElement.focus(), { injector: this.injector });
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
   * to the general message instead of being silently dropped. HU51 adds two of those: the 409 of an
   * archived course (`course_cohort_id`) and the 428 of a recalculation saved without confirmation
   * (`recalculation_confirmed`), which only happens if the edit changed between the impact and the
   * save; the 428 always means that, so it gets its own message (ERR-058).
   * With the global toast off (HU51), a 400 on a field the form has no input for (`reason`,
   * `recalculation_confirmed`, `course_cohort_id`) also goes to the general message.
   * @param err the failed impact, create or update
   */
  private showSaveError(err: unknown): void {
    this.isSaving.set(false);
    const parsed = parseBackendError(this.i18n, err);
    // Read through `challengeErrorStatus`: in production the auth interceptor wraps the problem in an ApiError.
    const status = challengeErrorStatus(err);
    // ERR-058: a 428 is the one answer that always means the same thing (HU51: the edit changed
    // between the impact and the save, so it lost its confirmation). It gets its own message
    // instead of the parsed parts, which only repeat it less clearly.
    if (status === 428) {
      this.showError(this.i18n.t('theoryBankUi.editor.recalculationLost'));
      return;
    }
    // A 409 is an edit the service refuses as a whole (HU48: an option id reused with another
    // meaning, teacher review in an immediate content, HU51: an archived course). Each conflict
    // arrives as its own `field: key` problem, which `parseBackendError` already turned into
    // dictionary text, so what is shown is that wording and never the server's.
    if (status === 409) {
      const messages = [...Object.values(parsed.fieldErrors), parsed.generalError];
      this.showError(messages.filter(Boolean).join('; '));
      return;
    }
    this.fieldErrors.set(parsed.fieldErrors);
    const general = [parsed.generalError, ...requestLevelErrors(parsed.fieldErrors)].filter(
      Boolean,
    );
    if (general.length > 0) {
      this.showError(general.join('; '));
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
    // HU51: only one dialog at a time: leaving drops an open impact confirmation (nothing was written).
    if (this.pendingEdit) {
      this.pendingEdit = null;
      this.isConfirmOpen.set(false);
      this.isSaving.set(false);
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
