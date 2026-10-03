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

import { concatMap, finalize, Observable, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { cohortDisplayName } from '../../data-access/cohort-settings.models';
import {
  EMPTY_SECTION_RESTRICTIONS,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  InviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import {
  CreateSectionRequest,
  SECTIONS_PAGE_SIZE,
  SectionDisplayStyle,
  SectionResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortStaffListComponent } from '../../ui/cohort-staff-list/cohort-staff-list.component';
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
import { SectionRestrictionEditorComponent } from '../../ui/section-restriction-editor/section-restriction-editor.component';
import {
  SectionEditorValue,
  SectionSettingsEditorComponent,
} from '../../ui/section-settings-editor/section-settings-editor.component';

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
    GenericIcon,
    GenericSpinner,
    CohortStaffListComponent,
    ProfessorAssignmentModalComponent,
    SectionDeleteConfirmModalComponent,
    SectionFormModalComponent,
    SectionReorderListComponent,
    SectionRestrictionEditorComponent,
    SectionSettingsEditorComponent,
  ],
  template: `
    <section class="general-page-container" aria-label="Sección General del Curso">
      <div class="course-banner">
        <div class="banner-title-row">
          <div>
            <span class="eyebrow">Aula virtual</span>
            <h2>{{ courseBaseName() }}</h2>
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
                <div class="section-index" aria-hidden="true">
                  {{ (position + 1).toString().padStart(2, '0') }}
                </div>
                <div class="section-copy">
                  <div class="section-heading">
                    <h4>{{ section.title }}</h4>
                    <generic-badge [tone]="section.isVisible ? 'green' : 'neutral'" size="sm">
                      {{ section.isVisible ? 'Visible' : 'Oculta' }}
                    </generic-badge>
                    @if (!section.settings.navigation.displayInCourseIndex) {
                      <generic-badge tone="gold" appearance="outline" size="sm">
                        Fuera del índice
                      </generic-badge>
                    }
                  </div>
                  @if (section.settings.presentation.showDescription) {
                    <p class="section-description">
                      {{ section.description || 'Sin resumen.' }}
                    </p>
                  }
                  @if (section.settings.content.html) {
                    @if (section.settings.content.format === 'HTML') {
                      <div
                        class="section-content rich-content"
                        [innerHTML]="section.settings.content.html"
                      ></div>
                    } @else {
                      <p class="section-content plain-text">{{ section.settings.content.html }}</p>
                    }
                  }
                  <div class="section-meta">
                    @if (section.settings.presentation.showActivityCount) {
                      <span>{{ section.activeActivityCount }} actividades</span>
                    }
                    <span>
                      Formato {{ displayStyleLabel(section.settings.presentation.displayStyle) }}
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
                <div class="section-actions">
                  @if (canWrite()) {
                    <generic-button
                      variant="ghost"
                      size="sm"
                      [disabled]="mutatingSectionId() === section.id"
                      (click)="openSectionEditor(section)"
                    >
                      Editar sección
                    </generic-button>
                    <generic-button
                      variant="ghost"
                      size="sm"
                      [disabled]="mutatingSectionId() === section.id"
                      (click)="toggleSectionVisibility(section)"
                    >
                      {{ section.isVisible ? 'Ocultar' : 'Mostrar' }}
                    </generic-button>
                  }
                  <generic-button variant="cyan" size="sm" (click)="openRestrictionEditor(section)">
                    <generic-icon name="lock" [size]="14" label="Restricciones" />
                    Restricciones
                  </generic-button>
                  @if (canWrite()) {
                    <generic-button
                      variant="magenta"
                      size="sm"
                      [disabled]="mutatingSectionId() === section.id"
                      (click)="requestSectionDelete(section)"
                    >
                      Dar de baja
                    </generic-button>
                  }
                </div>
              </article>
            }
          </div>
        }
      </section>

      @if (selectedRestrictionSection()) {
        @if (restrictionResource.isLoading()) {
          <div class="restriction-loading" aria-live="polite">
            <generic-spinner size="sm" label="Cargando restricciones..." />
          </div>
        } @else if (restrictionResource.error()) {
          <generic-callout tone="red" title="No se pudieron cargar las restricciones">
            <p>{{ restrictionLoadError() }}</p>
            <generic-button variant="ghost" size="sm" (click)="closeRestrictionEditor()">
              Cerrar
            </generic-button>
          </generic-callout>
        } @else {
          <app-section-restriction-editor
            [sectionTitle]="selectedRestrictionSection()!.title"
            [configuration]="restrictionResource.value() ?? emptyRestrictions"
            [readOnly]="!canWrite()"
            [saving]="isSavingRestrictions()"
            [requestError]="restrictionSaveError()"
            (saved)="saveRestrictions($event)"
            (cancelled)="closeRestrictionEditor()"
          />
        }
      }
    </section>

    @if (selectedSettingsSection(); as section) {
      <app-section-settings-editor
        [section]="section"
        [saving]="isSavingSection()"
        [requestError]="sectionSaveError()"
        (saved)="saveSectionSettings($event)"
        (cancelled)="closeSectionEditor()"
      />
    }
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
    .section-actions,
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
      overflow: hidden;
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
    .loading-state,
    .restriction-loading {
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
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 1rem;
      padding: 1.1rem;
      border: 1px solid var(--border-subtle);
      border-left: 5px solid var(--section-accent);
      border-radius: 9px;
      background: var(--bg-app);
      transition:
        border-color 150ms ease,
        transform 150ms ease;
    }
    .section-card:hover {
      border-color: color-mix(in srgb, var(--section-accent) 65%, var(--border-subtle));
      transform: translateY(-1px);
    }
    .section-card.banner {
      background: linear-gradient(
        100deg,
        color-mix(in srgb, var(--section-accent) 10%, var(--bg-app)),
        var(--bg-app)
      );
    }
    .section-card.compact {
      padding-block: 0.8rem;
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
    .section-heading h4 {
      margin: 0;
      color: var(--text-primary);
      font-size: 1rem;
    }
    .section-description,
    .section-content {
      margin: 0.45rem 0 0;
      color: var(--text-muted);
      line-height: 1.45;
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
    .section-actions {
      align-self: center;
      flex-direction: column;
      align-items: stretch;
    }
    @media (max-width: 820px) {
      .section-card {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .section-actions {
        grid-column: 2;
        flex-direction: row;
        flex-wrap: wrap;
      }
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
      .section-card {
        grid-template-columns: 1fr;
      }
      .section-index {
        display: none;
      }
      .section-actions {
        grid-column: 1;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly coursesService = inject(CoursesService);
  private readonly restrictionService = inject(SectionRestrictionsService);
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
  readonly selectedSettingsSection = signal<SectionResponse | null>(null);
  readonly selectedRestrictionSection = signal<SectionResponse | null>(null);
  readonly selectedRestrictionId = computed(() => this.selectedRestrictionSection()?.id);
  readonly restrictionResource = this.restrictionService.restrictions(() =>
    this.selectedRestrictionId(),
  );
  readonly isSavingRestrictions = signal(false);
  readonly restrictionSaveError = signal('');
  readonly sectionSuccess = signal('');
  readonly sectionActionError = signal('');
  readonly sectionStatus = signal('');
  readonly isCreateSectionOpen = signal(false);
  readonly isCreatingSection = signal(false);
  readonly sectionCreateError = signal('');
  readonly isSavingSection = signal(false);
  readonly sectionSaveError = signal('');
  readonly mutatingSectionId = signal<string | null>(null);
  readonly deleteSectionTarget = signal<SectionResponse | null>(null);
  readonly isDeletingSection = signal(false);
  readonly sectionDeleteError = signal('');
  readonly isReorderMode = signal(false);
  readonly isLoadingOrder = signal(false);
  readonly orderedSections = signal<SectionResponse[]>([]);
  readonly isReordering = signal(false);
  readonly reorderError = signal('');
  readonly emptyRestrictions = EMPTY_SECTION_RESTRICTIONS;
  readonly restrictionLoadError = computed(() => {
    const error = this.restrictionResource.error();
    return error instanceof HttpErrorResponse
      ? requestErrorMessage(error, 'No se pudo conectar con el servicio de restricciones.')
      : 'No se pudo conectar con el servicio de restricciones.';
  });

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

  openSectionEditor(section: SectionResponse): void {
    this.sectionSuccess.set('');
    this.sectionSaveError.set('');
    this.selectedSettingsSection.set(section);
  }

  closeSectionEditor(): void {
    if (this.isSavingSection()) return;
    this.selectedSettingsSection.set(null);
    this.sectionSaveError.set('');
  }

  saveSectionSettings(value: SectionEditorValue): void {
    const section = this.selectedSettingsSection();
    if (!section || !this.canWrite() || this.isSavingSection()) return;

    this.isSavingSection.set(true);
    this.sectionSaveError.set('');
    const coreChanged =
      value.title !== section.title ||
      value.description !== (section.description ?? '') ||
      value.isVisible !== section.isVisible;
    const section$: Observable<SectionResponse> = coreChanged
      ? this.sectionsService.updateSection(section.id, {
          title: value.title,
          description: value.description,
          isVisible: value.isVisible,
        })
      : of(section);

    section$
      .pipe(
        concatMap(updatedSection =>
          this.sectionsService.replaceSectionSettings(
            section.id,
            updatedSection.settings.revision,
            value.settings,
          ),
        ),
        finalize(() => this.isSavingSection.set(false)),
      )
      .subscribe({
        next: () => {
          this.selectedSettingsSection.set(null);
          this.sectionSuccess.set(`La configuración de “${value.title}” se guardó en el backend.`);
          this.sectionStatus.set(`Se actualizó la sección ${value.title}.`);
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionSaveError.set(
            requestErrorMessage(error, 'No se pudo guardar la configuración de la sección.'),
          ),
      });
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

  openRestrictionEditor(section: SectionResponse): void {
    this.sectionSuccess.set('');
    this.restrictionSaveError.set('');
    this.selectedRestrictionSection.set(section);
  }
  closeRestrictionEditor(): void {
    if (this.isSavingRestrictions()) return;
    this.selectedRestrictionSection.set(null);
    this.restrictionSaveError.set('');
  }
  saveRestrictions(configuration: SectionRestrictionConfiguration): void {
    const section = this.selectedRestrictionSection();
    if (!section || !this.canWrite()) return;
    this.isSavingRestrictions.set(true);
    this.restrictionSaveError.set('');
    this.restrictionService
      .replaceRestrictions(section.id, configuration)
      .pipe(finalize(() => this.isSavingRestrictions.set(false)))
      .subscribe({
        next: () => {
          this.sectionSuccess.set(
            `Las restricciones de “${section.title}” se guardaron en el backend.`,
          );
          this.selectedRestrictionSection.set(null);
          this.restrictionResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.restrictionSaveError.set(
            requestErrorMessage(
              error,
              'No se pudieron guardar las restricciones. Intentá nuevamente.',
            ),
          ),
      });
  }

  openMarketplace(): void {
    const currentCohortId = this.cohortId();
    if (currentCohortId) {
      void this.router.navigate(['/marketplace/manage', currentCohortId]);
    }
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
