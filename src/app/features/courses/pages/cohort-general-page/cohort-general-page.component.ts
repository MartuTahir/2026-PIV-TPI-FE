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
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  InviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import {
  CreateSectionRequest,
  SECTIONS_PAGE_SIZE,
  SectionResponse,
  UpdateSectionRequest,
  toSectionPaginatedResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortStaffListComponent } from '../../ui/cohort-staff-list/cohort-staff-list.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';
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

/** Maps the wire error `{ status, code, message }` to a user-facing message. */
function professorAssignmentErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const message =
    typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
      ? body.code
      : '';
  switch (message) {
    case 'CONFLICT':
      return 'El usuario ya está asignado como profesor de esta cohorte.';
    case 'NOT_FOUND':
      return 'La cohorte no existe o no está activa.';
    case 'FORBIDDEN':
      return 'No tenés permisos de gestor para realizar esta asignación.';
    default:
      return typeof body === 'object' && body !== null && 'message' in body
        ? String(body.message)
        : 'Revisá que el backend esté activo.';
  }
}

function backendErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('message' in body)) return fallback;
  return typeof body.message === 'string' ? body.message : fallback;
}

/**
 * Default "General" page displayed when entering the course cohort layout.
 * Acts as the structural host container where Moodle-style course sections
 * and pedagogical activities are created and managed.
 * For gestor users it also exposes the professor assignment modal.
 */
@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    CohortStaffListComponent,
    ProfessorAssignmentModalComponent,
    SectionCardComponent,
    SectionFormModalComponent,
    SectionDeleteConfirmModalComponent,
    SectionReorderListComponent,
  ],
  template: `
    <section class="general-page-container" aria-label="Sección General del Curso">
      <!-- Course Welcome & Context Banner -->
      <div class="course-banner">
        <div class="banner-info">
          <div class="banner-title-row">
            <h2>{{ courseBaseName() }}</h2>
            <generic-badge [tone]="canWrite() ? 'green' : 'neutral'" appearance="solid" size="sm">
              {{ roleLabel() }}
            </generic-badge>
            <div class="banner-actions">
              @if (isGestor() && cohortId()) {
                <generic-button
                  variant="cyan"
                  size="sm"
                  [disabled]="isSubmittingStaff()"
                  (click)="openAssignModal()"
                >
                  Asignar profesores
                </generic-button>
              }
              @if (cohortId()) {
                <generic-button variant="gold" size="sm" (click)="openMarketplace()">
                  Gestionar vitrina
                </generic-button>
              }
            </div>
          </div>
          <p class="banner-subtitle">
            Espacio principal de la cursada. Aquí se organiza la estructura de contenidos, unidades
            temáticas y actividades evaluativas.
          </p>
        </div>
      </div>

      @if (assignmentError()) {
        <generic-callout tone="red" title="No se pudo asignar el profesor">
          <p>{{ assignmentError() }}</p>
        </generic-callout>
      }

      @if (assignedName()) {
        <generic-callout tone="green" title="Profesor asignado">
          <p>{{ assignedName() }} se asignó correctamente a la cohorte.</p>
        </generic-callout>
      }

      @if (isGestor()) {
        <app-cohort-staff-list
          [members]="roster().data"
          [candidates]="candidates()"
          [loading]="rosterResource.isLoading()"
          [error]="rosterError()"
        />
      }

      <!-- Moodle-style Sections & Activities Host Slot -->
      <div
        class="moodle-sections-host"
        role="region"
        aria-label="Contenedor de Secciones y Actividades del Curso"
      >
        <div class="host-header">
          <div class="host-header-title">
            <generic-icon name="folder" [size]="18" label="Secciones" />
            <h3>Contenidos y Actividades</h3>
          </div>
          <div class="header-actions">
            @if (canWrite()) {
              @if (isReorderMode()) {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="isReordering()"
                  (click)="exitReorder()"
                >
                  Salir de ordenar
                </generic-button>
              } @else {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="totalElements() === 0"
                  (click)="enterReorder()"
                >
                  Ordenar
                </generic-button>
                <generic-button variant="cyan" size="sm" (click)="openCreateSection()">
                  Nueva sección
                </generic-button>
              }
            }
          </div>
        </div>

        @if (sectionActionError()) {
          <div class="section-alert-wrapper">
            <generic-callout tone="red" title="No se pudo completar la acción">
              <p>{{ sectionActionError() }}</p>
            </generic-callout>
          </div>
        }

        <p class="sr-only" role="status" aria-live="polite">{{ statusMessage() }}</p>

        <div class="host-body" aria-live="polite">
          @if (isReorderMode()) {
            <div class="reorder-panel">
              <p class="reorder-hint">
                Reordená con los botones subir/bajar o arrastrando. Cada cambio se guarda
                automáticamente.
              </p>
              @if (reorderError()) {
                <generic-callout tone="red" title="No se pudo reordenar">
                  <p>{{ reorderError() }}</p>
                </generic-callout>
              }
              @if (isLoadingOrder()) {
                <div class="state-container" aria-label="Cargando secciones" aria-busy="true">
                  <generic-spinner label="Cargando todas las secciones..." />
                </div>
              } @else if (orderLoadError()) {
                <generic-callout tone="red" title="Error al cargar las secciones">
                  <p>{{ orderLoadError() }}</p>
                  <div class="retry-action">
                    <generic-button variant="ghost" size="sm" (click)="enterReorder()">
                      Reintentar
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
          } @else if (isSectionsLoading()) {
            <div class="state-container" aria-label="Cargando secciones" aria-busy="true">
              <generic-spinner label="Cargando secciones de la cohorte..." />
            </div>
          } @else if (sectionsError()) {
            <generic-callout tone="red" title="Error al cargar las secciones">
              <p>No se pudieron obtener las secciones. Verificá que el backend esté activo.</p>
              <div class="retry-action">
                <generic-button variant="ghost" size="sm" (click)="reloadSections()">
                  Reintentar
                </generic-button>
              </div>
            </generic-callout>
          } @else if (sections().length === 0) {
            <generic-empty-state
              title="No hay secciones todavía"
              description="Esta cohorte aún no tiene secciones activas."
            />
          } @else {
            <div
              class="sections-grid"
              role="region"
              aria-label="Listado de secciones de la cohorte"
            >
              @for (section of sections(); track section.id) {
                <app-section-card
                  [section]="section"
                  [canWrite]="canWrite()"
                  [busy]="mutatingId() === section.id"
                  (viewSection)="onViewSection($event)"
                  (editSection)="openEditSection($event)"
                  (toggleVisibility)="onToggleVisibility($event)"
                  (deleteSection)="requestDeleteSection($event)"
                />
              }
            </div>

            @if (totalPages() > 1) {
              <nav class="pagination-bar" aria-label="Paginación de secciones">
                <span class="pagination-info">
                  Página {{ page() + 1 }} de {{ totalPages() }} ({{ totalElements() }} secciones)
                </span>
                <div class="pagination-buttons">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="page() === 0"
                    aria-label="Página anterior"
                    (click)="prevPage()"
                  >
                    Anterior
                  </generic-button>
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="page() >= totalPages() - 1"
                    aria-label="Página siguiente"
                    (click)="nextPage()"
                  >
                    Siguiente
                  </generic-button>
                </div>
              </nav>
            }
          }
        </div>
      </div>
    </section>

    @if (isAssignModalOpen()) {
      <app-professor-assignment-modal
        [candidates]="candidates()"
        [assignedIds]="assignedIds()"
        [submitting]="isSubmittingStaff()"
        [requestError]="assignmentError()"
        (submitted)="assignProfessor($event)"
        (cancelled)="closeAssignModal()"
      />
    }

    @if (isSectionFormOpen()) {
      <app-section-form-modal
        [mode]="sectionFormMode()"
        [section]="editingSection()"
        [submitting]="isSubmittingSection()"
        [requestError]="sectionFormRequestError()"
        (submitted)="onSectionFormSubmitted($event)"
        (cancelled)="closeSectionForm()"
      />
    }

    @if (deleteTarget(); as target) {
      <app-section-delete-confirm-modal
        [section]="target"
        [submitting]="isDeletingSection()"
        [error]="deleteSectionError()"
        (confirmed)="confirmDeleteSection()"
        (cancelled)="cancelDeleteSection()"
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

    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .course-banner {
      background: var(--bg-surface, #1e2024);
      padding: 1.5rem;
      border-radius: 10px;
      border: 1px solid var(--border-subtle, #333);
    }

    .banner-title-row {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }

    .banner-title-row h2 {
      margin: 0;
      font-size: 1.35rem;
      color: var(--text-primary, #fff);
      font-weight: 700;
    }

    .banner-actions {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      margin-left: auto;
    }

    .banner-subtitle {
      margin: 0;
      font-size: 0.95rem;
      color: var(--text-muted, #9ca3af);
      line-height: 1.5;
    }

    .moodle-sections-host {
      display: flex;
      flex-direction: column;
      background: var(--bg-surface, #1e2024);
      border: 1px solid var(--border-subtle, #333);
      border-radius: 10px;
      overflow: hidden;
    }

    .host-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.25rem;
      background: var(--bg-surface-alt, #16181b);
      border-bottom: 1px solid var(--border-subtle, #333);
      gap: 1rem;
      flex-wrap: wrap;
    }

    .host-header-title {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .host-header-title h3 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      color: var(--text-primary, #fff);
    }

    .header-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }

    .section-alert-wrapper {
      padding: 1rem 1.25rem 0;
    }

    .host-body {
      padding: 1.5rem;
    }

    .reorder-panel {
      display: grid;
      gap: 1rem;
    }

    .reorder-hint {
      margin: 0;
      color: var(--text-muted, #9ca3af);
      font-size: 0.9rem;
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

    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 1.5rem;
      margin-top: 1.5rem;
      border-top: 1px solid var(--border-subtle, #333);
      font-size: 0.875rem;
      color: var(--text-muted, #9ca3af);
      gap: 1rem;
      flex-wrap: wrap;
    }

    .pagination-buttons {
      display: flex;
      gap: 0.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly sectionsService = inject(SectionsService);

  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly roleLabel = this.facade.roleLabel;

  readonly courseBaseName = computed(() => {
    const cohort = this.cohort();
    return cohort ? cohortDisplayName(cohort) : 'Curso';
  });

  /** Whether the authenticated professor is a gestor and can assign professors. */
  readonly isGestor = computed(() => {
    const membershipRole = this.facade.membership()?.role;
    if (membershipRole === 'GESTOR') {
      return true;
    }
    return this.cohort()?.professorRole === 'GESTOR';
  });

  /** Identifier of the active cohort, derived from the shared cohort context. */
  readonly cohortId = computed(() => this.cohort()?.id);

  /**
   * Reactive roster of professors already assigned to the cohort.
   */
  readonly rosterResource = this.service.listCourseCohortProfessors(() =>
    this.isGestor() ? this.cohortId() : undefined,
  );

  readonly rosterError = computed(() =>
    this.rosterResource.error()
      ? 'Revisá que el backend esté activo y volvé a intentar en unos minutos.'
      : '',
  );

  /** Roster adapted to the repository standard PaginatedResponse contract. */
  readonly roster = computed(() =>
    toCourseCohortProfessorsPaginatedResponse(this.rosterResource.value()),
  );

  /** Users that are already professors of the cohort and must be blocked from re-assignment. */
  readonly assignedIds = computed(() => this.roster().data.map(professor => professor.professorId));

  /** Candidate users to assign as professors, fetched from User microservice. */
  readonly candidates = signal<ProfessorCandidate[]>([]);
  readonly isAssignModalOpen = signal(false);
  readonly isSubmittingStaff = signal(false);
  readonly assignmentError = signal('');
  readonly assignedName = signal('');

  // ------------------ SECTIONS MANAGEMENT ------------------
  readonly page = signal(0);
  private readonly pageSize = SECTIONS_PAGE_SIZE;

  readonly isSectionFormOpen = signal(false);
  readonly sectionFormMode = signal<SectionFormMode>('create');
  readonly editingSection = signal<SectionResponse | null>(null);
  readonly isSubmittingSection = signal(false);
  readonly sectionFormRequestError = signal('');

  readonly mutatingId = signal<string | null>(null);
  readonly sectionActionError = signal('');
  readonly statusMessage = signal('');
  readonly deleteTarget = signal<SectionResponse | null>(null);
  readonly isDeletingSection = signal(false);
  readonly deleteSectionError = signal('');

  readonly isReorderMode = signal(false);
  readonly isLoadingOrder = signal(false);
  readonly orderLoadError = signal('');
  readonly orderedSections = signal<SectionResponse[]>([]);
  readonly isReordering = signal(false);
  readonly reorderError = signal('');

  private readonly sectionsResource = this.sectionsService.listCohortSections(
    () => this.cohortId(),
    () => this.page(),
    () => this.pageSize,
  );

  private readonly paginatedSections = computed(() =>
    toSectionPaginatedResponse(this.sectionsResource.value()),
  );

  readonly sections = computed<SectionResponse[]>(() => this.paginatedSections().data);
  readonly totalPages = computed<number>(() => this.paginatedSections().pagination.totalPages);
  readonly totalElements = computed<number>(() => this.paginatedSections().pagination.totalItems);
  readonly isSectionsLoading = this.sectionsResource.isLoading;
  readonly sectionsError = this.sectionsResource.error;

  constructor() {
    effect(() => {
      this.cohortId();
      this.page.set(0);
      this.isReorderMode.set(false);
      this.orderedSections.set([]);
    });
  }

  nextPage(): void {
    if (this.page() < this.totalPages() - 1) {
      this.page.update(current => current + 1);
    }
  }

  prevPage(): void {
    if (this.page() > 0) {
      this.page.update(current => current - 1);
    }
  }

  reloadSections(): void {
    this.sectionsResource.reload();
  }

  onViewSection(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'sections', section.id]);
    }
  }

  openCreateSection(): void {
    this.sectionFormMode.set('create');
    this.editingSection.set(null);
    this.sectionFormRequestError.set('');
    this.isSectionFormOpen.set(true);
  }

  openEditSection(section: SectionResponse): void {
    this.sectionFormMode.set('edit');
    this.editingSection.set(section);
    this.sectionFormRequestError.set('');
    this.isSectionFormOpen.set(true);
  }

  closeSectionForm(): void {
    if (!this.isSubmittingSection()) {
      this.isSectionFormOpen.set(false);
      this.editingSection.set(null);
    }
  }

  onSectionFormSubmitted(value: SectionFormValue): void {
    const cohortId = this.cohortId();
    if (this.isSubmittingSection() || !cohortId) return;

    this.isSubmittingSection.set(true);
    this.sectionFormRequestError.set('');

    const request$ =
      this.sectionFormMode() === 'edit'
        ? this.editSection(value)
        : this.sectionsService.createSection(cohortId, this.toCreatePayload(value));

    if (!request$) {
      this.isSubmittingSection.set(false);
      return;
    }

    request$.pipe(finalize(() => this.isSubmittingSection.set(false))).subscribe({
      next: () => {
        this.isSectionFormOpen.set(false);
        this.editingSection.set(null);
        this.sectionsResource.reload();
      },
      error: (error: HttpErrorResponse) => {
        this.sectionFormRequestError.set(
          backendErrorMessage(error, 'No se pudo guardar la sección. Intentá nuevamente.'),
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
    return this.sectionsService.updateSection(section.id, payload);
  }

  private toCreatePayload(value: SectionFormValue): CreateSectionRequest {
    return {
      title: value.title,
      isVisible: value.isVisible,
      ...(value.description ? { description: value.description } : {}),
    };
  }

  onToggleVisibility(section: SectionResponse): void {
    if (this.mutatingId()) return;

    const nextVisible = !section.isVisible;
    this.mutatingId.set(section.id);
    this.sectionActionError.set('');

    const payload: UpdateSectionRequest = {
      title: section.title,
      description: section.description,
      isVisible: nextVisible,
    };

    this.sectionsService
      .updateSection(section.id, payload)
      .pipe(finalize(() => this.mutatingId.set(null)))
      .subscribe({
        next: () => {
          this.statusMessage.set(
            `Sección "${section.title}" ${nextVisible ? 'visible para estudiantes' : 'oculta'}.`,
          );
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.sectionActionError.set(
            backendErrorMessage(error, 'No se pudo cambiar la visibilidad de la sección.'),
          );
        },
      });
  }

  requestDeleteSection(section: SectionResponse): void {
    this.deleteSectionError.set('');
    this.deleteTarget.set(section);
  }

  cancelDeleteSection(): void {
    if (!this.isDeletingSection()) {
      this.deleteTarget.set(null);
    }
  }

  confirmDeleteSection(): void {
    const target = this.deleteTarget();
    if (this.isDeletingSection() || !target) return;

    this.isDeletingSection.set(true);
    this.deleteSectionError.set('');

    this.sectionsService
      .deleteSection(target.id)
      .pipe(finalize(() => this.isDeletingSection.set(false)))
      .subscribe({
        next: () => {
          this.statusMessage.set(`Sección "${target.title}" dada de baja.`);
          this.deleteTarget.set(null);
          if (this.sections().length <= 1 && this.page() > 0) {
            this.page.update(current => current - 1);
          } else {
            this.sectionsResource.reload();
          }
        },
        error: (error: HttpErrorResponse) => {
          this.deleteSectionError.set(
            backendErrorMessage(error, 'No se pudo dar de baja la sección. Intentá nuevamente.'),
          );
        },
      });
  }

  enterReorder(): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;

    this.isReorderMode.set(true);
    this.reorderError.set('');
    this.orderLoadError.set('');
    this.isLoadingOrder.set(true);

    this.sectionsService
      .getAllActiveSections(cohortId)
      .pipe(finalize(() => this.isLoadingOrder.set(false)))
      .subscribe({
        next: sections => this.orderedSections.set(sections),
        error: (error: HttpErrorResponse) => {
          this.orderLoadError.set(
            backendErrorMessage(error, 'No se pudieron cargar las secciones para ordenar.'),
          );
        },
      });
  }

  exitReorder(): void {
    if (this.isReordering()) return;
    this.isReorderMode.set(false);
    this.orderedSections.set([]);
    this.reorderError.set('');
    this.orderLoadError.set('');
    this.sectionsResource.reload();
  }

  onReorder(event: SectionReorderEvent): void {
    const cohortId = this.cohortId();
    if (this.isReordering() || !cohortId) return;

    const previous = this.orderedSections();
    this.orderedSections.set(this.applyOrder(event.orderedIds, previous));
    this.isReordering.set(true);
    this.reorderError.set('');

    this.sectionsService
      .reorderSections(cohortId, event.orderedIds)
      .pipe(finalize(() => this.isReordering.set(false)))
      .subscribe({
        next: () => {
          this.statusMessage.set(event.message);
        },
        error: (error: HttpErrorResponse) => {
          this.orderedSections.set(previous);
          this.reorderError.set(
            backendErrorMessage(
              error,
              'No se pudo guardar el nuevo orden. Se restauró el anterior.',
            ),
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

  // ------------------ PROFESSOR ASSIGNMENT & MARKETPLACE ------------------
  openMarketplace(): void {
    const currentCohortId = this.cohortId();
    if (currentCohortId) {
      void this.router.navigate(['/marketplace/manage', currentCohortId]);
    }
  }

  openAssignModal(): void {
    if (!this.isGestor() || !this.cohortId()) {
      return;
    }
    this.assignmentError.set('');
    this.assignedName.set('');
    this.service.getProfessors().subscribe({
      next: profs => {
        this.candidates.set(
          profs.map(p => ({
            id: p.id,
            fullName: p.name,
            role: p.role === 'student' ? 'student' : 'teacher',
          })),
        );
      },
      error: () => {
        this.candidates.set([]);
        this.assignmentError.set(
          'No se pudo obtener la lista de profesores. Verificá que el servicio de usuarios esté activo.',
        );
      },
    });
    this.isAssignModalOpen.set(true);
  }

  closeAssignModal(): void {
    if (!this.isSubmittingStaff()) {
      this.isAssignModalOpen.set(false);
    }
  }

  assignProfessor(payload: InviteProfessorRequest): void {
    const cohortId = this.cohortId();
    if (!this.isGestor() || !cohortId) {
      return;
    }
    this.isSubmittingStaff.set(true);
    this.assignmentError.set('');
    this.service
      .inviteProfessor(cohortId, payload)
      .pipe(finalize(() => this.isSubmittingStaff.set(false)))
      .subscribe({
        next: () => {
          const candidate = this.candidates().find(user => user.id === payload.professorId);
          this.assignedName.set(candidate ? candidate.fullName : 'El usuario');
          this.isAssignModalOpen.set(false);
          this.rosterResource.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.assignmentError.set(professorAssignmentErrorMessage(error));
        },
      });
  }
}
