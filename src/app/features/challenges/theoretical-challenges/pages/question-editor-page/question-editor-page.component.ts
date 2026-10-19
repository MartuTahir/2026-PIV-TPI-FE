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
  GenericModal,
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
import { TheoryBankService } from '../../data-access/theory-bank.service';
import {
  EDITABLE_THEORY_ITEM_TYPES,
  TheoryItemFormComponent,
} from '../../ui/theory-item-form/theory-item-form.component';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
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
    OverlayFocusDirective,
    RouterLink,
    GenericButton,
    GenericSelect,
    GenericModal,
    GenericBadge,
    GenericCallout,
    GenericPageLoading,
    TheoryItemFormComponent,
    TPipe,
  ],
  templateUrl: './question-editor-page.component.html',
  styleUrl: './question-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionEditorPageComponent implements OnInit {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly bankService = inject(TheoryBankService);

  /**
   * Optional itemId input from route param (e.g. /questions/:itemId/edit).
   */
  readonly itemId = input<string | undefined>();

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

  /** The statement and type-specific fields (HU59 #3021, HU70 #3472). */
  private readonly form = viewChild.required(TheoryItemFormComponent);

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

    const validationError = this.form().validationError();
    if (validationError) {
      this.generalError.set(validationError);
      return;
    }

    const dto = this.form().buildRequest();
    this.isSaving.set(true);

    const activeId = this.itemId();
    if (activeId) {
      // Versioned update (HU59 #3023)
      this.bankService.updateItem(Number(activeId), dto).subscribe({
        next: response => {
          this.isSaving.set(false);
          this.activeItem.set(response);
          this.successMessage.set(
            this.i18n.t('theoryBankUi.editor.updated', { number: response.versionNumber }),
          );
        },
        error: err => this.showSaveError(err),
      });
    } else {
      // Creation (HU59 #3021)
      this.bankService.createItem(dto).subscribe({
        next: response => {
          this.isSaving.set(false);
          void this.router.navigate(['/challenges/theoretical/bank'], {
            queryParams: { created: response.itemId },
          });
        },
        error: err => this.showSaveError(err),
      });
    }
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

  // --- Deletion Modal (HU59 #3023) ---
  openDeleteModal(): void {
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    if (this.isDeleting()) return;
    this.isDeleteModalOpen.set(false);
  }

  confirmDelete(): void {
    const id = this.itemId();
    if (!id) return;

    this.isDeleting.set(true);
    this.bankService.deleteItem(Number(id)).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.isDeleteModalOpen.set(false);
        void this.router.navigate(['/challenges/theoretical/bank']);
      },

      error: err => {
        this.isDeleting.set(false);
        const parsed = parseBackendError(this.i18n, err);
        this.generalError.set(
          parsed.generalError ?? this.i18n.t('theoryBankUi.editor.discardFailed'),
        );
        this.isDeleteModalOpen.set(false);
      },
    });
  }
}
