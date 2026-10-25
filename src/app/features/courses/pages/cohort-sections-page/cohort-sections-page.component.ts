import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { finalize, Observable } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CreateSectionRequest,
  SECTIONS_PAGE_SIZE,
  SectionResponse,
  UpdateSectionRequest,
  toSectionPaginatedResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionCardComponent } from '../../ui/section-card/section-card.component';
import { SectionDeleteConfirmModalComponent } from '../../ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import {
  SectionFormModalComponent,
  SectionFormMode,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';
import {
  SectionReorderEvent,
  SectionReorderListComponent,
} from '../../ui/section-reorder-list/section-reorder-list.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Known section failures by HTTP status; any other status uses the action's own fallback. */
const SECTION_ERROR_KEYS: Readonly<Record<number, string>> = {
  403: 'courses.sectionErrors.forbidden',
  404: 'courses.sectionErrors.notFound',
  409: 'courses.sectionErrors.conflict',
  428: 'courses.sectionErrors.missingVersion',
};

/** Picks a translated message by status; never reads the server's response body. */
function sectionErrorMessage(
  error: HttpErrorResponse,
  i18n: I18nPort,
  fallbackKey: string,
): string {
  return i18n.t(SECTION_ERROR_KEYS[error.status] ?? fallbackKey);
}

/**
 * Container page listing the sections of the active cohort (US #2197 — T1/T2).
 *
 * Consumes the real API, renders loading/empty/error/success states, paginates
 * server-side (up to 50 per page) while preserving the cohort context, and hides
 * every write action from PROFESOR_LECTURA users. Coordinates the create/edit
 * form modal (T2), keeping entered data on server errors and preventing double
 * submits.
 */
@Component({
  selector: 'app-cohort-sections-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    SectionCardComponent,
    SectionFormModalComponent,
    SectionDeleteConfirmModalComponent,
    SectionReorderListComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section class="sections-page">
      <header class="page-header">
        <div class="page-titles">
          <h1>{{ 'courses.sectionsPage.title' | t }}</h1>
          <p class="page-subtitle">{{ 'courses.sectionsPage.subtitle' | t }}</p>
        </div>
        @if (canWrite()) {
          <div class="header-actions">
            @if (isReorderMode()) {
              <generic-button variant="ghost" [disabled]="isReordering()" (click)="exitReorder()">
                {{ 'courses.general.exitReorder' | t }}
              </generic-button>
            } @else {
              <generic-button
                variant="ghost"
                [disabled]="totalElements() === 0"
                (click)="enterReorder()"
              >
                {{ 'courses.general.reorder' | t }}
              </generic-button>
              <generic-button variant="cyan" (click)="openCreate()">
                {{ 'courses.general.newSection' | t }}
              </generic-button>
            }
          </div>
        }
      </header>

      @if (actionError()) {
        <generic-callout tone="danger" [title]="'courses.general.actionErrorTitle' | t">
          <p>{{ actionError() }}</p>
        </generic-callout>
      }

      <p class="sr-only" role="status" aria-live="polite">{{ statusMessage() }}</p>

      <main class="sections-body" aria-live="polite">
        @if (isReorderMode()) {
          <div class="reorder-panel">
            <p class="reorder-hint">{{ 'courses.sectionsPage.reorderHint' | t }}</p>
            @if (reorderError()) {
              <generic-callout tone="danger" [title]="'courses.general.reorderErrorTitle' | t">
                <p>{{ reorderError() }}</p>
              </generic-callout>
            }
            @if (isLoadingOrder()) {
              <div
                class="state-container"
                [attr.aria-label]="'courses.sectionsPage.loadingAria' | t"
                aria-busy="true"
              >
                <generic-spinner [label]="'courses.sectionsPage.loadingAll' | t" />
              </div>
            } @else if (orderLoadError()) {
              <generic-callout tone="danger" [title]="'courses.sectionsPage.loadErrorTitle' | t">
                <p>{{ orderLoadError() }}</p>
                <div class="retry-action">
                  <generic-button variant="ghost" size="sm" (click)="enterReorder()">
                    {{ 'common.actions.retry' | t }}
                  </generic-button>
                </div>
              </generic-callout>
            } @else {
              <app-section-reorder-list
                [sections]="orderedSections()"
                [busy]="isReordering()"
                (reorder)="onReorder($event)"
              />
            }
          </div>
        } @else if (isLoading()) {
          <div
            class="state-container"
            [attr.aria-label]="'courses.sectionsPage.loadingAria' | t"
            aria-busy="true"
          >
            <generic-spinner [label]="'courses.sectionsPage.loading' | t" />
          </div>
        } @else if (error()) {
          <generic-callout tone="danger" [title]="'courses.sectionsPage.loadErrorTitle' | t">
            <p>{{ 'courses.sectionsPage.loadErrorBody' | t }}</p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                {{ 'common.actions.retry' | t }}
              </generic-button>
            </div>
          </generic-callout>
        } @else if (sections().length === 0) {
          <generic-empty-state
            [title]="'courses.sectionsPage.emptyTitle' | t"
            [description]="'courses.sectionsPage.emptyDescription' | t"
          />
        } @else {
          <div
            class="sections-grid"
            role="region"
            [attr.aria-label]="'courses.sectionsPage.listAria' | t"
          >
            @for (section of sections(); track section.id) {
              <app-section-card
                [section]="section"
                [canWrite]="canWrite()"
                [busy]="mutatingId() === section.id"
                (viewSection)="onViewSection($event)"
                (editSection)="openEdit($event)"
                (toggleVisibility)="onToggleVisibility($event)"
                (deleteSection)="requestDelete($event)"
              />
            }
          </div>

          @if (totalPages() > 1) {
            <generic-pagination
              appAnnouncePagination
              class="pagination"
              [page]="page()"
              (pageChange)="goToPage($event)"
              [pageSize]="pageSize"
              [pageSizeOptions]="[]"
              [total]="totalElements()"
              [noun]="'courses.sectionsPage.paginationNoun' | t"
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
      </main>
    </section>

    @if (isFormOpen()) {
      <app-section-form-modal
        [mode]="formMode()"
        [section]="editingSection()"
        [submitting]="isSubmitting()"
        [requestError]="requestError()"
        (submitted)="onFormSubmitted($event)"
        (cancelled)="closeForm()"
      />
    }

    @if (deleteTarget(); as target) {
      <app-section-delete-confirm-modal
        [section]="target"
        [submitting]="isDeleting()"
        [error]="deleteError()"
        (confirmed)="confirmDelete()"
        (cancelled)="cancelDelete()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .sections-page {
      display: grid;
      gap: 1.5rem;
    }

    .page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .page-titles {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: clamp(1.35rem, 3vw, 2rem);
    }

    .page-subtitle {
      margin: 0;
      color: var(--text-muted);
      font-size: 0.95rem;
    }

    .header-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .reorder-panel {
      display: grid;
      gap: 1rem;
    }

    .reorder-hint {
      margin: 0;
      color: var(--text-muted);
      font-size: 0.9rem;
    }

    .sections-body {
      min-height: 14rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 4rem 1rem;
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .sections-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
      gap: 1.25rem;
      align-items: stretch;
    }

    .pagination {
      display: block;
      margin-top: 1.5rem;
    }

    @media (max-width: 40rem) {
      .page-header {
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSectionsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(SectionsService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  /** Active cohort identifier resolved from the layout context. */
  readonly cohortId = computed<string | undefined>(() => this.facade.cohort()?.id);

  /** Whether the authenticated professor can perform write actions. */
  readonly canWrite = this.facade.canWrite;

  /** Zero-based page index for the sections listing. */
  readonly page = signal(0);
  readonly pageSize = SECTIONS_PAGE_SIZE;

  /** Create/edit form modal state. */
  readonly isFormOpen = signal(false);
  readonly formMode = signal<SectionFormMode>('create');
  readonly editingSection = signal<SectionResponse | null>(null);
  readonly isSubmitting = signal(false);
  readonly requestError = signal('');

  /** Show/hide (visibility) and baja state. */
  readonly mutatingId = signal<string | null>(null);
  readonly actionError = signal('');
  readonly statusMessage = signal('');
  readonly deleteTarget = signal<SectionResponse | null>(null);
  readonly isDeleting = signal(false);
  readonly deleteError = signal('');

  /** Reorder mode state. Loads every active section (unpaginated) and persists
   * each move atomically, reverting to the server order on rejection. */
  readonly isReorderMode = signal(false);
  readonly isLoadingOrder = signal(false);
  readonly orderLoadError = signal('');
  readonly orderedSections = signal<SectionResponse[]>([]);
  readonly isReordering = signal(false);
  readonly reorderError = signal('');

  private readonly resource = this.service.listCohortSections(
    () => this.cohortId(),
    () => this.page(),
    () => this.pageSize,
  );

  private readonly paginated = computed(() => toSectionPaginatedResponse(this.resource.value()));

  readonly sections = computed<SectionResponse[]>(() => this.paginated().data);
  readonly totalPages = computed<number>(() => this.paginated().pagination.totalPages);
  readonly totalElements = computed<number>(() => this.paginated().pagination.totalItems);
  readonly isLoading = this.resource.isLoading;
  readonly error = this.resource.error;

  constructor() {
    // Reset pagination and reorder mode whenever the active cohort changes.
    effect(() => {
      this.cohortId();
      this.page.set(0);
      this.isReorderMode.set(false);
      this.orderedSections.set([]);
    });
  }

  /** Moves to a zero-based page, ignoring indexes outside the available pages. */
  goToPage(index: number): void {
    if (index >= 0 && index < this.totalPages()) {
      this.page.set(index);
    }
  }

  reload(): void {
    this.resource.reload();
  }

  onViewSection(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'sections', section.id]);
    }
  }

  /** Opens the modal to create a new section (write-gated by the template). */
  openCreate(): void {
    this.formMode.set('create');
    this.editingSection.set(null);
    this.requestError.set('');
    this.isFormOpen.set(true);
  }

  /** Opens the modal to edit an existing section. */
  openEdit(section: SectionResponse): void {
    this.formMode.set('edit');
    this.editingSection.set(section);
    this.requestError.set('');
    this.isFormOpen.set(true);
  }

  /** Closes the form without side effects; blocked while a request is in flight. */
  closeForm(): void {
    if (!this.isSubmitting()) {
      this.isFormOpen.set(false);
      this.editingSection.set(null);
    }
  }

  /** Persists the form value (create or edit) against the API. */
  onFormSubmitted(value: SectionFormValue): void {
    const cohortId = this.cohortId();
    if (this.isSubmitting() || !cohortId) return;

    this.isSubmitting.set(true);
    this.requestError.set('');

    const request$ =
      this.formMode() === 'edit'
        ? this.editSection(value)
        : this.service.createSection(cohortId, this.toCreatePayload(value));

    if (!request$) {
      this.isSubmitting.set(false);
      return;
    }

    request$.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: () => {
        this.isFormOpen.set(false);
        this.editingSection.set(null);
        this.resource.reload();
      },
      error: (error: HttpErrorResponse) => {
        this.requestError.set(
          sectionErrorMessage(error, this.i18n, 'courses.sectionsPage.saveError'),
        );
      },
    });
  }

  private editSection(value: SectionFormValue): Observable<SectionResponse> | null {
    const section = this.editingSection();
    if (!section) return null;
    const payload: UpdateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
    };
    return this.service.updateSection(section.id, payload);
  }

  private toCreatePayload(value: SectionFormValue): CreateSectionRequest {
    // orderIndex is intentionally omitted so the backend appends at the end.
    return {
      title: value.title,
      isVisible: value.isVisible,
      ...(value.description ? { description: value.description } : {}),
    };
  }

  /** Toggles the visibility of a section (PUT) and refreshes the list in place. */
  onToggleVisibility(section: SectionResponse): void {
    if (this.mutatingId()) return;

    const nextVisible = !section.isVisible;
    this.mutatingId.set(section.id);
    this.actionError.set('');

    const payload: UpdateSectionRequest = {
      title: section.title,
      description: section.description,
      isVisible: nextVisible,
    };

    this.service
      .updateSection(section.id, payload)
      .pipe(finalize(() => this.mutatingId.set(null)))
      .subscribe({
        next: () => {
          this.statusMessage.set(
            this.i18n.t(
              nextVisible
                ? 'courses.sectionsPage.visibleStatus'
                : 'courses.sectionsPage.hiddenStatus',
              { title: section.title },
            ),
          );
          this.resource.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.actionError.set(
            sectionErrorMessage(error, this.i18n, 'courses.general.visibilityError'),
          );
        },
      });
  }

  /** Opens the destructive baja confirmation for a section. */
  requestDelete(section: SectionResponse): void {
    this.deleteError.set('');
    this.deleteTarget.set(section);
  }

  /** Closes the baja confirmation without changes; blocked while in flight. */
  cancelDelete(): void {
    if (!this.isDeleting()) {
      this.deleteTarget.set(null);
    }
  }

  /** Confirms the logical removal (baja) of the targeted section (DELETE). */
  confirmDelete(): void {
    const target = this.deleteTarget();
    if (this.isDeleting() || !target) return;

    this.isDeleting.set(true);
    this.deleteError.set('');

    this.service
      .deleteSection(target.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.statusMessage.set(
            this.i18n.t('courses.sectionsPage.deletedStatus', { title: target.title }),
          );
          this.deleteTarget.set(null);
          // If it was the last section of a non-first page, step back so the
          // user is not left on an empty page without pagination controls.
          // Changing the page signal re-fetches the resource automatically.
          if (this.sections().length <= 1 && this.page() > 0) {
            this.page.update(current => current - 1);
          } else {
            this.resource.reload();
          }
        },
        error: (error: HttpErrorResponse) => {
          this.deleteError.set(
            sectionErrorMessage(error, this.i18n, 'courses.sectionsPage.deleteError'),
          );
        },
      });
  }

  /** Enters reorder mode and loads every active section (unpaginated). */
  enterReorder(): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;

    this.isReorderMode.set(true);
    this.reorderError.set('');
    this.orderLoadError.set('');
    this.isLoadingOrder.set(true);

    this.service
      .getAllActiveSections(cohortId)
      .pipe(finalize(() => this.isLoadingOrder.set(false)))
      .subscribe({
        next: sections => this.orderedSections.set(sections),
        error: (error: HttpErrorResponse) => {
          this.orderLoadError.set(
            sectionErrorMessage(error, this.i18n, 'courses.general.loadOrderError'),
          );
        },
      });
  }

  /** Leaves reorder mode and refreshes the paginated list; blocked while saving. */
  exitReorder(): void {
    if (this.isReordering()) return;
    this.isReorderMode.set(false);
    this.orderedSections.set([]);
    this.reorderError.set('');
    this.orderLoadError.set('');
    this.resource.reload();
  }

  /** Persists a single move atomically, reverting to the server order on rejection. */
  onReorder(event: SectionReorderEvent): void {
    const cohortId = this.cohortId();
    if (this.isReordering() || !cohortId) return;

    const previous = this.orderedSections();
    this.orderedSections.set(this.applyOrder(event.orderedIds, previous));
    this.isReordering.set(true);
    this.reorderError.set('');

    this.service
      .reorderSections(cohortId, event.orderedIds)
      .pipe(finalize(() => this.isReordering.set(false)))
      .subscribe({
        next: () => {
          // The optimistic order (the full active set) is already applied. The
          // reorder endpoint returns a SectionPageResponse that may be truncated
          // by the backend's default page size, so it must NOT replace the list
          // (that would break the next move, which requires all active IDs).
          this.statusMessage.set(event.message);
        },
        error: (error: HttpErrorResponse) => {
          // Revert to the previous (server-consistent) order; no partial writes.
          this.orderedSections.set(previous);
          this.reorderError.set(
            sectionErrorMessage(error, this.i18n, 'courses.sectionsPage.saveOrderError'),
          );
        },
      });
  }

  private applyOrder(ids: string[], source: SectionResponse[]): SectionResponse[] {
    const byId = new Map(source.map(section => [section.id, section]));
    return ids
      .map(id => byId.get(id))
      .filter((section): section is SectionResponse => section !== undefined);
  }
}
