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

import { Observable, catchError, finalize, forkJoin, map, of } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { LoggerService } from '../../../../core/logger/logger.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  RestrictionCondition,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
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
} from '../../data-access/section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { SectionsService } from '../../data-access/sections.service';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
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
import { GeneralSectionCardComponent } from './general-section-card.component';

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
  if (code === 'FORBIDDEN' || code === 'ACCESS_DENIED')
    return 'No tenés permisos de gestor para realizar esta asignación.';
  return requestErrorMessage(error, 'Revisá que el backend esté activo.');
}

/** Professor & Student overview with rich course details, gamification HUD, tutors, and section contents. */
@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    CohortStaffListComponent,
    ProfessorAssignmentModalComponent,
    ExternalGroupsPanelComponent,
    SectionDeleteConfirmModalComponent,
    SectionFormModalComponent,
    GeneralSectionCardComponent,
    SectionReorderListComponent,
  ],
  template: `
    <section class="general-page-container" aria-label="Sección General del Curso">
      @if (canWrite() || isGestor()) {
        <div class="staff-actions-bar" aria-label="Acciones de gestión">
          @if (isGestor() && cohortId() && !isArchived()) {
            <generic-button
              variant="primary"
              size="sm"
              [disabled]="isSubmitting()"
              (click)="openAssignModal()"
            >
              Asignar profesores
            </generic-button>
          }
          @if (canWrite() && cohortId() && !isArchived()) {
            <generic-button variant="gold" size="sm" (click)="openMarketplace()">
              Gestionar vitrina
            </generic-button>
          }
        </div>
      }

      <app-external-groups-panel [courseId]="courseBaseId() ?? ''" [canConfigure]="canWrite()" />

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
          [currentUserId]="currentUserId()"
        />
      }

      <section class="sections-workspace" aria-labelledby="sections-title">
        <header class="workspace-header">
          <div class="workspace-title">
            <span class="title-icon">
              <generic-icon name="folder" [size]="20" />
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
                  [disabled]="sections().length === 0 || hasSubsections()"
                  (click)="enterReorder()"
                >
                  Ordenar
                </generic-button>
                <generic-button variant="primary" size="sm" (click)="openCreateSection()">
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
          <generic-empty-state
            title="Todavía no hay secciones"
            description="Creá la primera sección para organizar el contenido de esta cohorte."
          >
            @if (canWrite()) {
              <generic-button action variant="primary" size="sm" (click)="openCreateSection()">
                Nueva sección
              </generic-button>
            }
          </generic-empty-state>
        } @else {
          <div class="section-list">
            @for (section of sections(); track section.id; let position = $index) {
              <app-general-section-card
                [section]="section"
                [position]="position"
                [subsections]="subsectionsFor(section.id)"
                [canWrite]="canWrite()"
                [studentView]="isStudent()"
                [completingSectionId]="completingSectionId()"
                [completionRefreshVersion]="completionRefreshVersion()"
                [completionEligibleSectionIds]="completionEligibleSectionIds()"
                [restrictions]="restrictionSummariesById()"
                [mutatingId]="mutatingSectionId()"
                (action)="handleSectionAction($event.section, $event.item)"
                (completionRequested)="toggleSectionCompletion($event)"
              />
            }
          </div>
        }
      </section>
    </section>

    @if (isCreateSectionOpen()) {
      <app-section-form-modal
        mode="create"
        [entityKind]="subsectionParent() ? 'subsection' : 'section'"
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
    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .staff-actions-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .sections-workspace {
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
    }
    .workspace-header,
    .workspace-title {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .workspace-header {
      justify-content: space-between;
      padding: 1.15rem 1.25rem;
      border-bottom: 1px solid var(--tpi-border);
      background: color-mix(in srgb, var(--tpi-text) 6%, var(--tpi-surface));
    }
    .workspace-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .workspace-message,
    .reorder-panel {
      padding: 1rem 1.25rem;
    }
    .sections-workspace > generic-empty-state {
      display: block;
      padding: 1rem 1.25rem;
    }
    .workspace-message p,
    .reorder-panel p {
      margin: 0;
    }
    .reorder-panel {
      display: grid;
      gap: 1rem;
    }
    .reorder-panel > p {
      color: var(--tpi-text-secondary);
      font-size: 0.85rem;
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
      color: var(--tpi-text);
      font-size: 1.05rem;
    }
    .workspace-title p {
      margin: 0.2rem 0 0;
      color: var(--tpi-text-secondary);
      font-size: 0.82rem;
    }
    .title-icon {
      display: grid;
      place-items: center;
      width: 2.35rem;
      height: 2.35rem;
      border-radius: 8px;
      color: var(--tpi-secondary);
      background: color-mix(in srgb, var(--tpi-secondary) 14%, transparent);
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

    @media (max-width: 560px) {
      .workspace-header {
        align-items: flex-start;
        flex-direction: column;
      }
      .banner-title-row > generic-badge {
        margin-left: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly logger = inject(LoggerService);
  private readonly facade = inject(CohortContextFacade);
  private readonly authService = inject(AuthService);
  private readonly coursesService = inject(CoursesService);
  private readonly cohortGroupsService = inject(CohortGroupsService);
  private readonly restrictionsService = inject(SectionRestrictionsService);
  private readonly sectionsService = inject(SectionsService);
  readonly currentUserId = computed(() => this.authService.currentUser()?.id ?? null);
  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly isStudent = this.facade.isStudent;
  readonly isArchived = this.facade.isArchived;
  readonly roleLabel = this.facade.roleLabel;
  readonly cohortSettings = computed(() => readCohortSettings(this.cohort()?.settings));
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
  readonly courseBaseId = computed(() => this.cohort()?.courseBaseId);

  /** Restriction summaries are visible only to the teaching staff. */
  readonly canViewRestrictions = computed(() => {
    const role = this.facade.membership()?.role ?? this.cohort()?.professorRole;
    return role === 'GESTOR' || role === 'PROFESSOR' || role === 'PROFESSOR_READ_ONLY';
  });

  /**
   * Students read only the completion condition to render the manual completion control and a
   * useful locked-state explanation. `accessState` remains the backend's access decision.
   */
  readonly canLoadCompletionDependencies = computed(
    () => this.canViewRestrictions() || this.isStudent(),
  );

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
  readonly allSections = computed<SectionResponse[]>(() => {
    if (this.sectionsResource.error()) return [];
    return this.sectionsResource.value()?.content ?? [];
  });
  readonly sections = computed<SectionResponse[]>(() =>
    this.allSections()
      .filter(section => !section.parentSectionId)
      .sort((left, right) => left.orderIndex - right.orderIndex),
  );
  private readonly subsectionsByParent = computed(() => {
    const grouped = new Map<string, SectionResponse[]>();
    for (const section of this.allSections()) {
      if (!section.parentSectionId) continue;
      const siblings = grouped.get(section.parentSectionId) ?? [];
      siblings.push(section);
      grouped.set(section.parentSectionId, siblings);
    }
    for (const siblings of grouped.values()) {
      siblings.sort((left, right) => left.orderIndex - right.orderIndex);
    }
    return grouped;
  });
  readonly hasSubsections = computed(() => this.subsectionsByParent().size > 0);
  readonly groupsResource = this.cohortGroupsService.listGroups(() =>
    this.canViewRestrictions() ? this.cohortId() : undefined,
  );
  readonly restrictionConfigurations = signal<Record<string, SectionRestrictionConfiguration>>({});
  private readonly groupNames = computed(
    () => new Map((this.groupsResource.value() ?? []).map(group => [group.id, group.name])),
  );
  readonly sectionSuccess = signal('');
  readonly sectionActionError = signal('');
  readonly sectionStatus = signal('');
  readonly isCreateSectionOpen = signal(false);
  readonly isCreatingSection = signal(false);
  readonly sectionCreateError = signal('');
  readonly subsectionParent = signal<SectionResponse | null>(null);
  readonly mutatingSectionId = signal<string | null>(null);
  /** A student completion mutation currently in flight. */
  readonly completingSectionId = signal<string | null>(null);
  readonly completionRefreshVersion = signal(0);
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

    effect(() => {
      const allSections = this.allSections();
      const rootIds = new Set(
        allSections.filter(section => !section.parentSectionId).map(section => section.id),
      );
      const orphanIds = allSections
        .filter(section => section.parentSectionId && !rootIds.has(section.parentSectionId))
        .map(section => section.id);
      if (orphanIds.length > 0) {
        this.logger.warn('Course subsections were omitted because their parent was not loaded', {
          orphanSectionIds: orphanIds,
          cohortId: this.cohortId(),
        });
      }
    });

    effect(onCleanup => {
      // Restrictions can belong to root sections or to their subsections.
      // The API returns both levels in the flat section collection, so load
      // the configuration for every loaded section instead of roots only.
      const sections = this.allSections();
      const canLoadCompletionDependencies = this.canLoadCompletionDependencies();
      this.restrictionConfigurations.set({});

      if (!canLoadCompletionDependencies || sections.length === 0) return;

      const subscription = forkJoin(
        sections.map(section =>
          this.restrictionsService.getRestrictions(section.id).pipe(
            map(configuration => ({ sectionId: section.id, configuration })),
            // A missing configuration for one section must not hide the course content.
            catchError(() => of({ sectionId: section.id, configuration: null })),
          ),
        ),
      ).subscribe(results => {
        this.restrictionConfigurations.set(
          Object.fromEntries(
            results.flatMap(result =>
              result.configuration ? [[result.sectionId, result.configuration] as const] : [],
            ),
          ),
        );
      });

      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Restriction summaries of every loaded section, keyed by id. */
  readonly restrictionSummariesById = computed<Record<string, readonly string[]>>(() => {
    if (this.canViewRestrictions()) {
      return Object.fromEntries(
        this.allSections().map(section => [section.id, this.restrictionSummaries(section)]),
      );
    }

    if (this.isStudent()) {
      return Object.fromEntries(
        this.allSections().map(section => [
          section.id,
          this.completionRestrictionSummaries(section),
        ]),
      );
    }

    return {};
  });

  /** Sections that a completion condition names as a direct prerequisite. */
  readonly completionEligibleSectionIds = computed<ReadonlySet<string>>(() => {
    if (!this.isStudent()) return new Set<string>();

    return new Set(
      Object.values(this.restrictionConfigurations()).flatMap(configuration =>
        configuration.conditions.flatMap(condition =>
          condition.type === 'SECTION_COMPLETED' && condition.requiredSectionId
            ? [condition.requiredSectionId]
            : [],
        ),
      ),
    );
  });

  /** Human-readable summaries shown in the section card without entering configuration. */
  restrictionSummaries(section: SectionResponse): string[] {
    const configuration = this.restrictionConfigurations()[section.id];
    if (!configuration) return [];

    return configuration.conditions.flatMap(condition => this.restrictionSummary(condition));
  }

  private completionRestrictionSummaries(section: SectionResponse): string[] {
    const configuration = this.restrictionConfigurations()[section.id];
    if (!configuration) return [];

    return configuration.conditions.flatMap(condition =>
      condition.type === 'SECTION_COMPLETED' ? this.restrictionSummary(condition) : [],
    );
  }

  private restrictionSummary(condition: RestrictionCondition): string[] {
    if (condition.type === 'GROUP' && condition.cohortGroupId) {
      const groupName = this.groupNames().get(condition.cohortGroupId) ?? 'grupo eliminado';
      return [`Bloqueada para quienes no pertenezcan al grupo ${groupName}.`];
    }

    if (condition.type === 'SECTION_COMPLETED' && condition.requiredSectionId) {
      const sectionName =
        this.allSections().find(section => section.id === condition.requiredSectionId)?.title ??
        'la sección indicada';
      return [`Bloqueada hasta que el alumno complete ${sectionName}.`];
    }

    if (condition.type === 'DATE') {
      const from = condition.from ? this.formatRestrictionDate(condition.from) : '';
      const until = condition.until ? this.formatRestrictionDate(condition.until) : '';
      if (from && until)
        return [`Bloqueada hasta el ${from} y no disponible después del ${until}.`];
      if (from) return [`Bloqueada hasta el ${from}.`];
      if (until) return [`No disponible después del ${until}.`];
    }

    return [];
  }

  private formatRestrictionDate(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
  }

  /** Returns the direct children of one root section in sibling order. */
  subsectionsFor(sectionId: string): readonly SectionResponse[] {
    return this.subsectionsByParent().get(sectionId) ?? [];
  }

  handleSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'view') {
      this.openSectionView(section);
      return;
    }
    if (item.id === 'add-resource') {
      this.openSectionResources(section);
      return;
    }
    if (item.id === 'add-subsection') {
      this.openCreateSubsection(section);
      return;
    }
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

  /** Persists a student completion toggle, then reloads the entire access tree from the backend. */
  toggleSectionCompletion(section: SectionResponse): void {
    if (
      !this.isStudent() ||
      section.accessState === 'LOCKED' ||
      !this.completionEligibleSectionIds().has(section.id) ||
      this.completingSectionId() !== null
    ) {
      return;
    }

    this.completingSectionId.set(section.id);
    this.sectionActionError.set('');
    const request: Observable<unknown> = section.isCompleted
      ? this.sectionsService.uncompleteSection(section.id)
      : this.sectionsService.completeSection(section.id);

    request.pipe(finalize(() => this.completingSectionId.set(null))).subscribe({
      next: () => {
        this.sectionStatus.set(
          section.isCompleted
            ? `Marcaste “${section.title}” como pendiente.`
            : `Marcaste “${section.title}” como completada.`,
        );
        this.refreshSectionsAfterCompletion();
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          return;
        }
        this.sectionActionError.set(
          error.status === 403 || error.status === 404
            ? 'El contenido cambió o ya no está disponible. Actualizamos las secciones.'
            : 'No pudimos actualizar la completitud. Intentá nuevamente.',
        );
        if (error.status === 403 || error.status === 404) {
          this.refreshSectionsAfterCompletion();
        }
      },
    });
  }

  private refreshSectionsAfterCompletion(): void {
    this.completionRefreshVersion.update(value => value + 1);
    this.sectionsService.invalidateListingCache();
    this.sectionsResource.reload();
  }

  openCreateSection(): void {
    if (!this.canWrite()) return;
    this.sectionCreateError.set('');
    this.subsectionParent.set(null);
    this.isCreateSectionOpen.set(true);
  }

  openCreateSubsection(parent: SectionResponse): void {
    if (!this.canWrite() || parent.parentSectionId) return;
    this.sectionCreateError.set('');
    this.subsectionParent.set(parent);
    this.isCreateSectionOpen.set(true);
  }

  closeCreateSection(): void {
    if (!this.isCreatingSection()) {
      this.isCreateSectionOpen.set(false);
      this.subsectionParent.set(null);
    }
  }

  createSection(value: SectionFormValue): void {
    const cohortId = this.cohortId();
    if (!this.canWrite() || !cohortId || this.isCreatingSection()) return;
    const parentSectionId = this.subsectionParent()?.id;
    const payload: CreateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
      ...(parentSectionId ? { parentSectionId } : {}),
    };
    this.isCreatingSection.set(true);
    this.sectionCreateError.set('');
    this.sectionsService
      .createSection(cohortId, payload)
      .pipe(finalize(() => this.isCreatingSection.set(false)))
      .subscribe({
        next: section => {
          this.isCreateSectionOpen.set(false);
          const entity = section.parentSectionId ? 'subsección' : 'sección';
          this.subsectionParent.set(null);
          this.sectionSuccess.set(`La ${entity} “${section.title}” se creó correctamente.`);
          this.sectionStatus.set(`Se creó la ${entity} ${section.title}.`);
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

  openSectionDetail(section: SectionResponse): void {
    this.openSectionView(section);
  }

  openSectionView(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(['/courses', cohortId, 'sections', section.id]);
  }

  openSectionInRoadmap(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(['/roadmap/play', cohortId, section.id]);
  }

  openSectionResources(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(
      ['/courses', cohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

  toggleSectionVisibility(section: SectionResponse): void {
    if (!this.canWrite() || this.mutatingSectionId()) return;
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
    if (!this.canWrite()) return;
    this.sectionDeleteError.set('');
    this.deleteSectionTarget.set(section);
  }

  cancelSectionDelete(): void {
    if (!this.isDeletingSection()) this.deleteSectionTarget.set(null);
  }

  confirmSectionDelete(): void {
    const section = this.deleteSectionTarget();
    if (!this.canWrite() || !section || this.isDeletingSection()) return;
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
    if (!this.canWrite() || !cohortId || this.hasSubsections()) return;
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
    if (!this.canWrite() || !cohortId || this.isReordering()) return;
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

  openMarketplace(): void {
    const currentCohortId = this.cohortId();
    if (currentCohortId && !this.isArchived()) {
      void this.router.navigate(['/marketplace/manage', currentCohortId]);
    }
  }

  openAssignModal(): void {
    if (!this.isGestor() || this.isArchived() || !this.cohortId()) return;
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
    if (!this.isGestor() || this.isArchived() || !cohortId) return;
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
