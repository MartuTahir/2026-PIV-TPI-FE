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

import { catchError, finalize, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CourseBaseResponse } from '../../data-access/course-base.models';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import { CloneCourseCohortRequest, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  InviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import {
  CreateSectionRequest,
  SECTIONS_PAGE_SIZE,
  SectionDisplayStyle,
  SectionResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortStaffListComponent } from '../../ui/cohort-staff-list/cohort-staff-list.component';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';
import { SectionDeleteConfirmModalComponent } from '../../ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';
import {
  SectionReorderEvent,
  SectionReorderListComponent,
} from '../../ui/section-reorder-list/section-reorder-list.component';

function requestErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null) {
    if ('message' in body && typeof body.message === 'string') return body.message;
    if ('detail' in body && typeof body.detail === 'string') return body.detail;
  }
  if (error.status === 403) return 'No tenés permisos para modificar esta sección.';
  if (error.status === 404) return 'La sección ya no existe o no está activa.';
  if (error.status === 409) {
    return 'La sección fue modificada por otra persona. Cerrá el editor, recargá e intentá nuevamente.';
  }
  if (error.status === 428) return 'Falta la versión de la sección. Recargá e intentá nuevamente.';
  return fallback;
}

function professorAssignmentErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const code =
    typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
      ? body.code
      : '';
  if (code === 'CONFLICT') return 'El usuario ya está asignado como profesor de esta cohorte.';
  if (code === 'NOT_FOUND') return 'La cohorte no existe o no está activa.';
  if (code === 'FORBIDDEN') return 'No tenés permisos de gestor para realizar esta asignación.';
  return requestErrorMessage(error, 'Revisá que el backend esté activo.');
}

/** Professor overview with a temporary section UI and real restriction persistence. */
@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDropdown,
    GenericIcon,
    GenericSpinner,
    CohortStaffListComponent,
    CourseCohortFormModalComponent,
    ProfessorAssignmentModalComponent,
    SectionDeleteConfirmModalComponent,
    SectionFormModalComponent,
    SectionReorderListComponent,
  ],
  template: `
    <section class="general-page-container" aria-label="Sección General del Curso">
      <div class="course-banner">
        <div class="banner-title-row">
          <div>
            <span class="eyebrow">Aula virtual</span>
            <h2>{{ courseBaseName() }}</h2>
            <generic-badge [tone]="canWrite() ? 'green' : 'neutral'" appearance="solid" size="sm">
              {{ roleLabel() }}
            </generic-badge>
            @if (canWrite() && cohortId()) {
              <generic-button variant="ghost" size="sm" (click)="openCloneModal()">
                Clonar cohorte
              </generic-button>
            }
            @if (isGestor() && cohortId()) {
              <generic-button
                variant="cyan"
                size="sm"
                [disabled]="isSubmitting()"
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
          <generic-badge [tone]="canWrite() ? 'green' : 'neutral'" appearance="solid" size="sm">
            {{ roleLabel() }}
          </generic-badge>
          @if (isGestor() && cohortId()) {
            <generic-button
              variant="cyan"
              size="sm"
              [disabled]="isSubmitting()"
              (click)="openAssignModal()"
            >
              Asignar profesores
            </generic-button>
          }
        </div>
        <p class="banner-subtitle">
          Organizá los bloques del curso y definí quién puede acceder y en qué momento.
        </p>
      </div>

      @if (clonedSuccessMessage()) {
        <generic-callout tone="green" title="Cohorte clonada exitosamente">
          <p>{{ clonedSuccessMessage() }}</p>
        </generic-callout>
      }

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
      @if (sectionSuccess()) {
        <generic-callout tone="green" title="Cambios guardados">
          <p>{{ sectionSuccess() }}</p>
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

      <section class="sections-workspace" aria-labelledby="sections-title">
        <header class="workspace-header">
          <div class="workspace-title">
            <span class="title-icon">
              <generic-icon name="folder" [size]="20" label="Secciones" />
            </span>
            <div>
              <h3 id="sections-title">Contenido del curso</h3>
              <p>Secciones ordenadas como las verá el equipo docente.</p>
            </div>
          </div>
          @if (canWrite()) {
            <div class="workspace-actions">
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
                  [disabled]="sections().length === 0"
                  (click)="enterReorder()"
                >
                  Ordenar
                </generic-button>
                <generic-button variant="cyan" size="sm" (click)="openCreateSection()">
                  Nueva sección
                </generic-button>
              }
            </div>
          }
        </header>

        @if (sectionActionError()) {
          <div class="workspace-message">
            <generic-callout tone="red" title="No se pudo completar la acción">
              <p>{{ sectionActionError() }}</p>
            </generic-callout>
          </div>
        }
        <p class="sr-only" role="status" aria-live="polite">{{ sectionStatus() }}</p>

        @if (sectionsResource.isLoading()) {
          <div class="loading-state">
            <generic-spinner label="Cargando secciones del curso..." />
          </div>
        } @else if (sectionsResource.error()) {
          <div class="workspace-message">
            <generic-callout tone="red" title="No se pudieron cargar las secciones">
              <p>Verificá que el backend esté disponible y volvé a intentar.</p>
              <generic-button variant="ghost" size="sm" (click)="sectionsResource.reload()">
                Reintentar
              </generic-button>
            </generic-callout>
          </div>
        } @else if (isReorderMode()) {
          <div class="reorder-panel">
            <p>Reordená con los botones o arrastrando. Cada movimiento se guarda en el backend.</p>
            @if (reorderError()) {
              <generic-callout tone="red" title="No se pudo reordenar">
                <p>{{ reorderError() }}</p>
              </generic-callout>
            }
            @if (isLoadingOrder()) {
              <div class="loading-state"><generic-spinner label="Cargando el orden..." /></div>
            } @else {
              <app-section-reorder-list
                [sections]="orderedSections()"
                [busy]="isReordering()"
                (reorder)="onReorder($event)"
              />
            }
          </div>
        } @else if (sections().length === 0) {
          <div class="empty-sections">
            <h4>Todavía no hay secciones</h4>
            <p>Creá la primera sección para organizar el contenido de esta cohorte.</p>
            @if (canWrite()) {
              <generic-button variant="cyan" size="sm" (click)="openCreateSection()">
                Nueva sección
              </generic-button>
            }
          </div>
        } @else {
          <div class="section-list">
            @for (section of sections(); track section.id; let position = $index) {
              <article
                class="section-card"
                [class.compact]="section.settings.presentation.displayStyle === 'COMPACT'"
                [class.banner]="section.settings.presentation.displayStyle === 'BANNER'"
                [style.--section-accent]="section.settings.presentation.accentColor"
              >
                <details class="section-disclosure">
                  <summary class="section-summary">
                    <span class="section-index" aria-hidden="true">
                      {{ (position + 1).toString().padStart(2, '0') }}
                    </span>
                    <span class="section-summary-copy">
                      <span class="section-heading">
                        <span class="section-title">{{ section.title }}</span>
                        <generic-badge [tone]="section.isVisible ? 'green' : 'neutral'" size="sm">
                          {{ section.isVisible ? 'Visible' : 'Oculta' }}
                        </generic-badge>
                        @if (!section.settings.navigation.displayInCourseIndex) {
                          <generic-badge tone="gold" appearance="outline" size="sm">
                            Fuera del índice
                          </generic-badge>
                        }
                      </span>
                      <span class="section-description">
                        {{ section.description || 'Sin resumen.' }}
                      </span>
                    </span>
                    <span class="section-chevron" aria-hidden="true">⌄</span>
                  </summary>

                  <div class="section-expanded">
                    <div class="section-body">
                      @if (section.settings.content.html) {
                        @if (section.settings.content.format === 'HTML') {
                          <div
                            class="section-content rich-content"
                            [innerHTML]="section.settings.content.html"
                          ></div>
                        } @else {
                          <p class="section-content plain-text">
                            {{ section.settings.content.html }}
                          </p>
                        }
                      }
                      <div class="section-meta">
                        @if (section.settings.presentation.showActivityCount) {
                          <span>{{ section.activeActivityCount }} actividades</span>
                        }
                        <span>
                          Formato
                          {{ displayStyleLabel(section.settings.presentation.displayStyle) }}
                        </span>
                        <span>
                          {{
                            section.settings.navigation.openMode === 'INLINE'
                              ? 'En el curso'
                              : 'Página separada'
                          }}
                        </span>
                        @if (section.settings.studentExperience.showProgress) {
                          <span>Progreso visible</span>
                        }
                        @if (section.settings.studentExperience.showCompletion) {
                          <span>Finalización visible</span>
                        }
                      </div>
                    </div>
                  </div>
                </details>
                @if (canWrite()) {
                  <div class="section-menu-slot">
                    <generic-dropdown
                      label="•••"
                      align="right"
                      [items]="sectionActionItems(section)"
                      (itemSelect)="handleSectionAction(section, $event)"
                    >
                      <span class="sr-only">Acciones de la sección {{ section.title }}</span>
                    </generic-dropdown>
                  </div>
                }
              </article>
            }
          </div>
        }
      </section>
    </section>

    @if (isCreateSectionOpen()) {
      <app-section-form-modal
        mode="create"
        [submitting]="isCreatingSection()"
        [requestError]="sectionCreateError()"
        (submitted)="createSection($event)"
        (cancelled)="closeCreateSection()"
      />
    }
    @if (deleteSectionTarget(); as section) {
      <app-section-delete-confirm-modal
        [section]="section"
        [submitting]="isDeletingSection()"
        [error]="sectionDeleteError()"
        (confirmed)="confirmSectionDelete()"
        (cancelled)="cancelSectionDelete()"
      />
    }
    @if (isAssignModalOpen()) {
      <app-professor-assignment-modal
        [candidates]="candidates()"
        [assignedIds]="assignedIds()"
        [submitting]="isSubmitting()"
        [requestError]="assignmentError()"
        (submitted)="assignProfessor($event)"
        (cancelled)="closeAssignModal()"
      />
    }

    @if (isCloneModalOpen() && currentCohortAsItem()) {
      <app-course-cohort-form-modal
        [courseBases]="availableCourseBases()"
        [professors]="availableProfessors()"
        [existingCohorts]="[currentCohortAsItem()!]"
        [cloneOriginCohort]="currentCohortAsItem()"
        [submitting]="isSubmittingClone()"
        [requestError]="cloneRequestError()"
        (submitted)="closeCloneModal()"
        (cloneSubmitted)="cloneCohort($event)"
        (cancelled)="closeCloneModal()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .course-banner,
    .sections-workspace {
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
    }
    .course-banner {
      position: relative;
      overflow: hidden;
      padding: 1.5rem;
    }
    .course-banner::before {
      content: '';
      position: absolute;
      inset: 0 auto 0 0;
      width: 5px;
      background: linear-gradient(
        var(--accent-secondary-fill),
        var(--accent-primary-fill, #f14bc0)
      );
    }
    .banner-title-row,
    .workspace-header,
    .workspace-title,
    .section-heading,
    .section-meta {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .banner-title-row h2 {
      margin: 0.2rem 0 0;
      color: var(--text-primary);
      font-size: clamp(1.35rem, 3vw, 1.8rem);
    }
    .banner-title-row > generic-badge {
      margin-left: auto;
    }
    .eyebrow {
      color: var(--accent-secondary);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .banner-subtitle {
      margin: 0.75rem 0 0;
      color: var(--text-muted);
    }
    .sections-workspace {
      overflow: visible;
    }
    .workspace-header {
      justify-content: space-between;
      padding: 1.15rem 1.25rem;
      border-bottom: 1px solid var(--border-subtle);
      background: var(--bg-surface-alt);
    }
    .workspace-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .workspace-message,
    .reorder-panel,
    .empty-sections {
      padding: 1rem 1.25rem;
    }
    .workspace-message p,
    .reorder-panel p,
    .empty-sections p {
      margin: 0;
    }
    .reorder-panel {
      display: grid;
      gap: 1rem;
    }
    .reorder-panel > p,
    .empty-sections p {
      color: var(--text-muted);
      font-size: 0.85rem;
    }
    .empty-sections {
      display: grid;
      justify-items: start;
      gap: 0.65rem;
    }
    .empty-sections h4 {
      margin: 0;
      color: var(--text-primary);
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
    .workspace-title h3 {
      margin: 0;
      color: var(--text-primary);
      font-size: 1.05rem;
    }
    .workspace-title p {
      margin: 0.2rem 0 0;
      color: var(--text-muted);
      font-size: 0.82rem;
    }
    .title-icon {
      display: grid;
      place-items: center;
      width: 2.35rem;
      height: 2.35rem;
      border-radius: 8px;
      color: var(--accent-secondary);
      background: color-mix(in srgb, var(--accent-secondary) 14%, transparent);
    }
    .loading-state {
      display: grid;
      place-items: center;
      padding: 3rem;
    }
    .section-list {
      display: flex;
      flex-direction: column;
      padding: 0.75rem;
      gap: 0.65rem;
    }
    .section-card {
      --section-accent: #00e5ff;
      position: relative;
      border: 1px solid var(--border-subtle);
      border-left: 5px solid var(--section-accent);
      border-radius: 9px;
      background: var(--bg-app);
      overflow: visible;
      transition:
        border-color 150ms ease,
        transform 150ms ease;
    }
    .section-card:hover {
      z-index: 1;
      border-color: color-mix(in srgb, var(--section-accent) 65%, var(--border-subtle));
      transform: translateY(-1px);
    }
    .section-card:focus-within {
      z-index: 10;
    }
    .section-card.banner {
      background: linear-gradient(
        100deg,
        color-mix(in srgb, var(--section-accent) 10%, var(--bg-app)),
        var(--bg-app)
      );
    }
    .section-card.compact .section-summary,
    .section-card.compact .section-expanded {
      padding-block: 0.8rem;
    }
    .section-disclosure {
      display: block;
      min-width: 0;
    }
    .section-summary {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: start;
      gap: 1rem;
      padding: 1.1rem 5.75rem 1.1rem 1.1rem;
      cursor: pointer;
      list-style: none;
    }
    .section-summary::-webkit-details-marker {
      display: none;
    }
    .section-summary:focus-visible {
      outline: 2px solid var(--section-accent);
      outline-offset: -3px;
    }
    .section-summary-copy,
    .section-body {
      min-width: 0;
    }
    .section-summary-copy {
      display: block;
    }
    .section-chevron {
      color: var(--text-muted);
      font-size: 1.25rem;
      line-height: 1;
      transition: transform 150ms ease;
    }
    .section-disclosure[open] .section-chevron {
      transform: rotate(180deg);
    }
    .section-expanded {
      padding: 1rem 1.1rem 1.1rem;
      border-top: 1px solid var(--border-subtle);
    }
    .section-index {
      color: var(--section-accent);
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      padding-top: 0.2rem;
    }
    .section-heading {
      flex-wrap: wrap;
    }
    .section-title {
      color: var(--text-primary);
      font-size: 1rem;
      font-weight: 700;
    }
    .section-description,
    .section-content {
      color: var(--text-muted);
      line-height: 1.45;
    }
    .section-description {
      display: block;
      margin-top: 0.45rem;
    }
    .section-content {
      margin: 0;
    }
    .rich-content :first-child {
      margin-top: 0;
    }
    .rich-content :last-child {
      margin-bottom: 0;
    }
    .section-content {
      color: var(--text-primary);
    }
    .section-content.plain-text {
      white-space: pre-wrap;
    }
    .section-meta {
      margin-top: 0.75rem;
      color: var(--text-muted);
      font-size: 0.73rem;
    }
    .section-meta span + span::before {
      content: '•';
      margin-right: 0.75rem;
    }
    .section-menu-slot {
      position: absolute;
      top: 0.7rem;
      right: 0.7rem;
      z-index: 5;
    }
    @media (max-width: 560px) {
      .banner-title-row,
      .workspace-header {
        align-items: flex-start;
        flex-direction: column;
      }
      .banner-title-row > generic-badge {
        margin-left: 0;
      }
      .section-summary {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .section-index {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly coursesService = inject(CoursesService);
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
   * Reactive roster of professors already assigned to the cohort, fetched
   * declaratively through httpResource (query) keyed by the active cohort id.
   * Only requested for gestors, the only role the backend allows to list it.
   */
  readonly rosterResource = this.coursesService.listCourseCohortProfessors(() =>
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
  readonly assignedIds = computed(() => this.roster().data.map(professor => professor.professorId));
  /** Candidate users to assign as professors, fetched from User microservice. */
  readonly candidates = signal<ProfessorCandidate[]>([]);
  readonly isAssignModalOpen = signal(false);
  readonly isSubmitting = signal(false);
  readonly assignmentError = signal('');
  readonly assignedName = signal('');
  private readonly sectionPageSize = SECTIONS_PAGE_SIZE;
  readonly sectionsResource = this.sectionsService.listCohortSections(
    () => this.cohortId(),
    () => 0,
    () => this.sectionPageSize,
  );
  readonly sections = computed<SectionResponse[]>(
    () => this.sectionsResource.value()?.content ?? [],
  );
  readonly sectionSuccess = signal('');
  readonly sectionActionError = signal('');
  readonly sectionStatus = signal('');
  readonly isCreateSectionOpen = signal(false);
  readonly isCreatingSection = signal(false);
  readonly sectionCreateError = signal('');
  readonly mutatingSectionId = signal<string | null>(null);
  readonly deleteSectionTarget = signal<SectionResponse | null>(null);
  readonly isDeletingSection = signal(false);
  readonly sectionDeleteError = signal('');
  readonly isReorderMode = signal(false);
  readonly isLoadingOrder = signal(false);
  readonly orderedSections = signal<SectionResponse[]>([]);
  readonly isReordering = signal(false);
  readonly reorderError = signal('');

  constructor() {
    effect(() => {
      this.cohortId();
      this.isReorderMode.set(false);
      this.orderedSections.set([]);
    });
  }

  displayStyleLabel(style: SectionDisplayStyle): string {
    return style === 'BANNER' ? 'banner' : style === 'COMPACT' ? 'compacto' : 'tarjeta';
  }

  sectionActionItems(section: SectionResponse): GenericMenuItem[] {
    const disabled = this.mutatingSectionId() === section.id;
    return [
      { id: 'settings', label: '⚙\u00a0Configuración', disabled },
      { id: 'visibility', label: section.isVisible ? 'Ocultar' : 'Mostrar', disabled },
      { id: 'delete', label: 'Dar de baja', disabled, danger: true },
    ];
  }

  handleSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'settings') {
      this.openSectionSettings(section);
      return;
    }
    if (item.id === 'visibility') {
      this.toggleSectionVisibility(section);
      return;
    }
    if (item.id === 'delete') {
      this.requestSectionDelete(section);
    }
  }

  openCreateSection(): void {
    this.sectionCreateError.set('');
    this.isCreateSectionOpen.set(true);
  }

  closeCreateSection(): void {
    if (!this.isCreatingSection()) this.isCreateSectionOpen.set(false);
  }

  createSection(value: SectionFormValue): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.isCreatingSection()) return;
    const payload: CreateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
    };
    this.isCreatingSection.set(true);
    this.sectionCreateError.set('');
    this.sectionsService
      .createSection(cohortId, payload)
      .pipe(finalize(() => this.isCreatingSection.set(false)))
      .subscribe({
        next: section => {
          this.isCreateSectionOpen.set(false);
          this.sectionSuccess.set(`La sección “${section.title}” se creó correctamente.`);
          this.sectionStatus.set(`Se creó la sección ${section.title}.`);
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionCreateError.set(
            requestErrorMessage(error, 'No se pudo crear la sección. Intentá nuevamente.'),
          ),
      });
  }

  openSectionSettings(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate([
      '/courses',
      cohortId,
      'general',
      'sections',
      section.id,
      'settings',
    ]);
  }

  toggleSectionVisibility(section: SectionResponse): void {
    if (this.mutatingSectionId()) return;
    const isVisible = !section.isVisible;
    const payload: UpdateSectionRequest = {
      title: section.title,
      description: section.description,
      isVisible,
    };
    this.mutatingSectionId.set(section.id);
    this.sectionActionError.set('');
    this.sectionsService
      .updateSection(section.id, payload)
      .pipe(finalize(() => this.mutatingSectionId.set(null)))
      .subscribe({
        next: () => {
          this.sectionStatus.set(
            `Sección ${section.title} ${isVisible ? 'visible' : 'oculta'} para estudiantes.`,
          );
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionActionError.set(
            requestErrorMessage(error, 'No se pudo cambiar la visibilidad de la sección.'),
          ),
      });
  }

  requestSectionDelete(section: SectionResponse): void {
    this.sectionDeleteError.set('');
    this.deleteSectionTarget.set(section);
  }

  cancelSectionDelete(): void {
    if (!this.isDeletingSection()) this.deleteSectionTarget.set(null);
  }

  confirmSectionDelete(): void {
    const section = this.deleteSectionTarget();
    if (!section || this.isDeletingSection()) return;
    this.isDeletingSection.set(true);
    this.sectionDeleteError.set('');
    this.sectionsService
      .deleteSection(section.id)
      .pipe(finalize(() => this.isDeletingSection.set(false)))
      .subscribe({
        next: () => {
          this.deleteSectionTarget.set(null);
          this.sectionSuccess.set(`La sección “${section.title}” fue dada de baja.`);
          this.sectionStatus.set(`Se dio de baja la sección ${section.title}.`);
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionDeleteError.set(
            requestErrorMessage(error, 'No se pudo dar de baja la sección.'),
          ),
      });
  }

  enterReorder(): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    this.isReorderMode.set(true);
    this.isLoadingOrder.set(true);
    this.reorderError.set('');
    this.sectionsService
      .getAllActiveSections(cohortId)
      .pipe(finalize(() => this.isLoadingOrder.set(false)))
      .subscribe({
        next: sections => this.orderedSections.set(sections),
        error: (error: HttpErrorResponse) =>
          this.reorderError.set(
            requestErrorMessage(error, 'No se pudieron cargar las secciones para ordenar.'),
          ),
      });
  }

  exitReorder(): void {
    if (this.isReordering()) return;
    this.isReorderMode.set(false);
    this.orderedSections.set([]);
    this.reorderError.set('');
    this.sectionsResource.reload();
  }

  onReorder(event: SectionReorderEvent): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.isReordering()) return;
    const previous = this.orderedSections();
    const byId = new Map(previous.map(section => [section.id, section]));
    this.orderedSections.set(
      event.orderedIds
        .map(id => byId.get(id))
        .filter((section): section is SectionResponse => section !== undefined),
    );
    this.isReordering.set(true);
    this.reorderError.set('');
    this.sectionsService
      .reorderSections(cohortId, event.orderedIds)
      .pipe(finalize(() => this.isReordering.set(false)))
      .subscribe({
        next: () => this.sectionStatus.set(event.message),
        error: (error: HttpErrorResponse) => {
          this.orderedSections.set(previous);
          this.reorderError.set(
            requestErrorMessage(error, 'No se pudo guardar el orden. Se restauró el anterior.'),
          );
        },
      });
  }

  // Clone cohort modal state
  readonly isCloneModalOpen = signal(false);
  readonly isSubmittingClone = signal(false);
  readonly cloneRequestError = signal('');
  readonly clonedSuccessMessage = signal('');
  readonly availableCourseBases = signal<CourseBaseResponse[]>([]);
  readonly availableProfessors = signal<ProfessorOption[]>([]);

  readonly currentCohortAsItem = computed<CourseCohortItem | null>(() => {
    const c = this.cohort();
    if (!c) return null;
    return {
      id: c.id,
      courseBaseName: c.courseBaseName,
      status: c.status,
      startDate: c.startDate,
      endDate: c.endDate,
      professorRole: c.professorRole ?? 'PROFESSOR',
      invitationCode: c.invitationCode,
      settings: c.settings,
    };
  });

  openMarketplace(): void {
    const currentCohortId = this.cohortId();
    if (currentCohortId) {
      void this.router.navigate(['/marketplace/manage', currentCohortId]);
    }
  }

  openCloneModal(): void {
    this.cloneRequestError.set('');
    this.clonedSuccessMessage.set('');
    const c = this.cohort();
    if (!c) return;

    // Pre-populate available base with current cohort's course base
    this.availableCourseBases.set([
      {
        id: c.courseBaseId,
        name: c.courseBaseName,
        institutionId: '',
        createdAt: new Date().toISOString(),
      },
    ]);

    this.service
      .getProfessors()
      .pipe(catchError(() => of([])))
      .subscribe(profs => {
        this.availableProfessors.set(
          profs.map(p => ({
            id: p.id,
            name: p.name,
            email: p.email,
          })),
        );
      });

    this.isCloneModalOpen.set(true);
  }

  closeCloneModal(): void {
    if (!this.isSubmittingClone()) {
      this.isCloneModalOpen.set(false);
    }
  }

  cloneCohort(event: { originCohortId: string; payload: CloneCourseCohortRequest }): void {
    this.isSubmittingClone.set(true);
    this.cloneRequestError.set('');
    this.service
      .cloneCourseCohort(event.originCohortId, event.payload)
      .pipe(finalize(() => this.isSubmittingClone.set(false)))
      .subscribe({
        next: cloned => {
          this.clonedSuccessMessage.set(
            `Cohorte "${cloned.courseBaseName ?? 'Clonada'}" creada como borrador exitosamente.`,
          );
          this.isCloneModalOpen.set(false);
        },
        error: (error: HttpErrorResponse) => {
          const body: unknown = error.error;
          const msg =
            typeof body === 'object' &&
            body !== null &&
            'message' in body &&
            typeof body.message === 'string'
              ? body.message
              : 'No se pudo clonar la cohorte. Revisá que el backend esté activo y los datos sean válidos.';
          this.cloneRequestError.set(msg);
        },
      });
  }

  openAssignModal(): void {
    if (!this.isGestor() || !this.cohortId()) return;
    this.assignmentError.set('');
    this.assignedName.set('');
    this.coursesService.getProfessors().subscribe({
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
    if (!this.isSubmitting()) this.isAssignModalOpen.set(false);
  }
  assignProfessor(payload: InviteProfessorRequest): void {
    const cohortId = this.cohortId();
    if (!this.isGestor() || !cohortId) return;
    this.isSubmitting.set(true);
    this.assignmentError.set('');
    this.coursesService
      .inviteProfessor(cohortId, payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          const candidate = this.candidates().find(user => user.id === payload.professorId);
          this.assignedName.set(candidate?.fullName ?? 'El usuario');
          this.isAssignModalOpen.set(false);
          this.rosterResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.assignmentError.set(professorAssignmentErrorMessage(error)),
      });
  }
}
