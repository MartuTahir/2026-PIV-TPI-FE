import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { finalize } from 'rxjs';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import {
  InviteProfessorRequest,
  ProfessorCandidate,
  toCourseCohortProfessorsPaginatedResponse,
} from '../../data-access/professor-assignment.models';
import { CohortProfessorHeaderComponent } from '../../ui/cohort-professor-header/cohort-professor-header.component';
import { CohortProfessorNavComponent } from '../../ui/cohort-professor-nav/cohort-professor-nav.component';
import { ProfessorAssignmentModalComponent } from '../../ui/professor-assignment-modal/professor-assignment-modal.component';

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
  return 'No se pudo asignar el profesor. Revisá que el backend esté activo.';
}

/**
 * Container layout page acting as the shell wrapper for a course cohort (professor view).
 * Integrates persistent header metadata, internal navigation, and the router outlet.
 */
@Component({
  selector: 'app-cohort-layout-page',
  standalone: true,
  imports: [
    RouterOutlet,
    CohortProfessorHeaderComponent,
    CohortProfessorNavComponent,
    ProfessorAssignmentModalComponent,
    GenericButton,
    GenericCallout,
    GenericSpinner,
  ],
  template: `
    <section class="cohort-layout-wrapper">
      @if (isLoading() && !cohort()) {
        <div class="state-container" aria-busy="true" aria-label="Cargando cohorte">
          <generic-spinner label="Cargando datos de la cohorte..." />
        </div>
      } @else if (error()) {
        <div class="state-container">
          <generic-callout tone="red" title="Error al cargar la cohorte">
            <p>{{ error() }}</p>
            <div class="error-actions">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                Reintentar
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="goBack()">
                Volver a Mis Cursos
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (cohort(); as currentCohort) {
        <app-cohort-professor-header
          [cohort]="currentCohort"
          [currentUser]="currentUser()"
          [studentStats]="studentStats()"
          [canWrite]="canWrite()"
          [isStudent]="isStudent()"
          [isGestor]="isGestor()"
          [isArchived]="isArchived()"
          [roleLabel]="roleLabel()"
          [regenerating]="isRegeneratingCode()"
          [regenerateError]="regenerateCodeError()"
          (back)="goBack()"
          (regenerate)="regenerateInvitationCode()"
          (openRoadmap)="openRoadmap(currentCohort.id)"
          (assignProfessors)="openAssignModal()"
          (manageVitrina)="openMarketplace(currentCohort.id)"
        />

        <app-cohort-professor-nav
          [cohortId]="currentCohort.id"
          [canWrite]="canWrite()"
          [isStudent]="isStudent()"
        />

        <main class="cohort-main-body" id="cohort-main-content" tabindex="-1">
          <div class="cohort-inner-content">
            @if (isArchived()) {
              <generic-callout tone="neutral" title="Cohorte archivada">
                <p>
                  Esta cohorte está archivada: podés consultar su información, pero ya no se puede
                  modificar.
                </p>
              </generic-callout>
            } @else if (isReadOnly() && !isStudent()) {
              <generic-callout tone="neutral" title="Acceso de solo lectura">
                <p>
                  Tenés acceso de solo lectura en esta cohorte: podés consultar su información, pero
                  no modificarla.
                </p>
              </generic-callout>
            }
            <router-outlet />
          </div>
        </main>

        @if (isAssignModalOpen()) {
          <app-professor-assignment-modal
            [candidates]="candidates()"
            [assignedIds]="assignedIds()"
            [submitting]="isSubmittingAssignment()"
            [requestError]="assignmentError()"
            (cancelled)="closeAssignModal()"
            (submitted)="assignProfessor($event)"
          />
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--tpi-bg);
      color: var(--tpi-text);
    }

    .cohort-layout-wrapper {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 5rem 1.5rem;
      max-width: 40rem;
      margin: 0 auto;
      width: 100%;
    }

    .error-actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 1rem;
    }

    .cohort-main-body {
      flex-grow: 1;
      padding: 1.5rem 2rem;
    }

    .cohort-inner-content {
      width: 100%;
      max-width: 100%;
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortLayoutPageComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(AccountingService);
  private readonly coursesService = inject(CoursesService);
  readonly facade = inject(CohortContextFacade);

  /** Cohort ID input bound from route parameter `:cohortId` or `:courseId`. */
  readonly cohortId = input<string>();
  readonly courseId = input<string>();

  readonly cohort = this.facade.cohort;
  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;
  readonly canWrite = this.facade.canWrite;
  readonly isStudent = this.facade.isStudent;
  readonly roleLabel = this.facade.roleLabel;
  readonly isReadOnly = this.facade.isReadOnly;
  readonly isArchived = this.facade.isArchived;
  readonly isRegeneratingCode = this.facade.isRegeneratingCode;
  readonly regenerateCodeError = this.facade.regenerateCodeError;

  readonly isGestor = computed(() => {
    const membershipRole = this.facade.membership()?.role;
    if (membershipRole === 'GESTOR') {
      return true;
    }
    return this.cohort()?.professorRole === 'GESTOR';
  });

  readonly rosterResource = this.coursesService.listCourseCohortProfessors(() =>
    this.isGestor() ? this.cohort()?.id : undefined,
  );

  readonly assignedIds = computed(() =>
    toCourseCohortProfessorsPaginatedResponse(this.rosterResource.value()).data.map(
      professor => professor.professorId,
    ),
  );

  readonly candidates = signal<ProfessorCandidate[]>([]);
  readonly isAssignModalOpen = signal(false);
  readonly isSubmittingAssignment = signal(false);
  readonly assignmentError = signal('');

  readonly currentUser = computed(() => this.auth.currentUser());

  readonly studentStats = computed(() => {
    if (!this.isStudent()) return null;
    const id = this.cohort()?.id;
    if (!id) return null;
    const balance = this.accounting.userAccounting.value()?.courses.find(c => c.courseId === id);
    if (!balance) {
      return null;
    }
    return {
      lives: balance.lives,
      maxLives: balance.maxLives,
      coins: balance.coins,
      xp: null,
    };
  });

  constructor() {
    effect(() => {
      const id = this.cohortId() ?? this.courseId();
      if (id) {
        this.facade.loadCohort(id);
      }
    });
  }

  reload(): void {
    this.facade.reload();
  }

  regenerateInvitationCode(): void {
    this.facade.regenerateInvitationCode();
  }

  goBack(): void {
    void this.router.navigate(['/courses']);
  }

  openRoadmap(cohortId: string): void {
    void this.router.navigate(['/roadmap/play', cohortId]);
  }

  openMarketplace(cohortId: string): void {
    if (cohortId && !this.isArchived()) {
      void this.router.navigate(['/marketplace/manage', cohortId]);
    }
  }

  openAssignModal(): void {
    if (!this.isGestor() || this.isArchived() || !this.cohort()?.id) return;
    this.assignmentError.set('');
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
    if (!this.isSubmittingAssignment()) {
      this.isAssignModalOpen.set(false);
    }
  }

  assignProfessor(payload: InviteProfessorRequest): void {
    const cohortId = this.cohort()?.id;
    if (!this.isGestor() || this.isArchived() || !cohortId) return;
    this.isSubmittingAssignment.set(true);
    this.assignmentError.set('');
    this.coursesService
      .inviteProfessor(cohortId, payload)
      .pipe(finalize(() => this.isSubmittingAssignment.set(false)))
      .subscribe({
        next: () => {
          this.isAssignModalOpen.set(false);
          this.rosterResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.assignmentError.set(professorAssignmentErrorMessage(error)),
      });
  }
}
