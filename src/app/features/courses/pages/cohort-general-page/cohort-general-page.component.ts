import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { catchError, finalize, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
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
import { CohortStaffListComponent } from '../../ui/cohort-staff-list/cohort-staff-list.component';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';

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

/**
 * Default "General" page displayed when entering the course cohort layout.
 * Acts as the structural host container where Moodle-style course sections
 * and pedagogical activities are created and managed by their respective feature team.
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
    CohortStaffListComponent,
    CourseCohortFormModalComponent,
    ProfessorAssignmentModalComponent,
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
          <p class="banner-subtitle">
            Espacio principal de la cursada. Aquí se organiza la estructura de contenidos, unidades
            temáticas y actividades evaluativas.
          </p>
        </div>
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
          <span class="host-hint">Vista principal de la cursada</span>
        </div>

        <div class="host-body">
          <generic-empty-state
            title="Estructura del Curso (Secciones y Actividades)"
            description="Contenedor preparado para la gestión de unidades temáticas, recursos y actividades pedagógicas al estilo Moodle."
          />
        </div>
      </div>
    </section>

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

    .banner-title-row h2 + * {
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

    .host-hint {
      font-size: 0.8rem;
      color: var(--text-muted, #9ca3af);
    }

    .host-body {
      padding: 2.5rem 1.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);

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
  readonly isSubmitting = signal(false);
  readonly assignmentError = signal('');
  readonly assignedName = signal('');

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
    if (!this.isSubmitting()) {
      this.isAssignModalOpen.set(false);
    }
  }

  assignProfessor(payload: InviteProfessorRequest): void {
    const cohortId = this.cohortId();
    if (!this.isGestor() || !cohortId) {
      return;
    }
    this.isSubmitting.set(true);
    this.assignmentError.set('');
    this.service
      .inviteProfessor(cohortId, payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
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
