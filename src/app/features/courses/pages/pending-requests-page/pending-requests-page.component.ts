import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { catchError, finalize, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import { EnrollmentResponse } from '../../data-access/enrollment.models';
import {
  EnrollmentDecisionMode,
  EnrollmentDecisionModalComponent,
} from '../../ui/enrollment-decision-modal/enrollment-decision-modal.component';

function backendErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('message' in body)) return fallback;
  return typeof body.message === 'string' ? body.message : fallback;
}

/** Name and email resolved for a student, when the Users directory has them. */
interface StudentDirectoryEntry {
  name: string;
  email?: string;
}

/**
 * "Solicitudes Pendientes" submodule: lists enrollment requests waiting for a
 * professor decision (students who joined with an invitation code but are not
 * listed in the cohort roster) and lets an authorized user approve them by
 * exception or reject them, both with a mandatory reason.
 */
@Component({
  selector: 'app-pending-requests-page',
  standalone: true,
  imports: [
    DatePipe,
    EnrollmentDecisionModalComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
  ],
  template: `
    <section class="requests-container" aria-label="Solicitudes de matricula pendientes">
      <header class="page-header">
        <h2>Solicitudes Pendientes</h2>
        <p class="subtitle">
          Alumnos que se matricularon con el codigo de invitacion pero no figuran en el padron.
          Requieren una decision manual.
        </p>
      </header>

      @if (decisionSuccessMessage()) {
        <generic-callout tone="green" title="Decision registrada">
          <p>{{ decisionSuccessMessage() }}</p>
        </generic-callout>
      }

      @if (isLoading()) {
        <div class="state-container" aria-busy="true" aria-label="Cargando solicitudes">
          <generic-spinner label="Cargando solicitudes pendientes..." />
        </div>
      } @else if (loadError()) {
        <generic-callout tone="red" title="No se pudieron cargar las solicitudes">
          <p>Revisa que el backend este activo e intenta de nuevo.</p>
          <div class="retry-action">
            <generic-button variant="ghost" size="sm" (click)="reload()">Reintentar</generic-button>
          </div>
        </generic-callout>
      } @else if (requests().length === 0) {
        <generic-empty-state
          title="No hay solicitudes pendientes"
          description="Todas las matriculas de esta cohorte fueron resueltas o llegaron validadas por padron."
        />
      } @else {
        <div class="requests-list">
          @for (request of requests(); track request.id) {
            <generic-card tone="gold" padding="md">
              <div class="request-row">
                <div class="request-info">
                  <div class="request-title-row">
                    <span class="student-id">
                      {{
                        studentInfo(request)?.name ??
                          (request.studentNumber
                            ? 'Legajo ' + request.studentNumber
                            : 'Sin legajo declarado')
                      }}
                    </span>
                    @if (studentInfo(request) && request.studentNumber) {
                      <span class="student-legajo">Legajo {{ request.studentNumber }}</span>
                    }
                    <generic-badge tone="gold" appearance="outline" size="sm">
                      Pendiente
                    </generic-badge>
                  </div>
                  <span class="request-meta">
                    Solicitado el {{ request.createdAt | date: 'short' }} ·
                    @if (studentInfo(request); as info) {
                      {{ info.email ?? 'sin email registrado' }}
                    } @else {
                      ID de alumno: {{ request.studentId }}
                    }
                  </span>
                </div>

                @if (canWrite()) {
                  <div class="request-actions">
                    <generic-button
                      variant="magenta"
                      size="sm"
                      (click)="openDecision(request, 'reject')"
                    >
                      Rechazar
                    </generic-button>
                    <generic-button
                      variant="green"
                      size="sm"
                      (click)="openDecision(request, 'approve')"
                    >
                      Aprobar
                    </generic-button>
                  </div>
                }
              </div>
            </generic-card>
          }
        </div>
      }
    </section>

    @if (activeRequest(); as request) {
      <app-enrollment-decision-modal
        [mode]="decisionMode()!"
        [submitting]="isSubmittingDecision()"
        [requestError]="decisionRequestError()"
        (confirmed)="confirmDecision(request, $event)"
        (cancelled)="closeDecision()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem 0;
    }

    .requests-container {
      display: grid;
      gap: 1.25rem;
    }

    .page-header h2 {
      margin: 0 0 0.35rem;
    }

    .subtitle {
      margin: 0;
      color: var(--text-muted, #3a342c);
      font-size: 0.9rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      padding: 3rem 1rem;
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .requests-list {
      display: grid;
      gap: 0.75rem;
    }

    .request-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .request-info {
      display: grid;
      gap: 0.25rem;
    }

    .request-title-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .student-id {
      font-weight: 600;
    }

    .student-legajo {
      font-size: 0.8rem;
      color: var(--text-muted, #3a342c);
    }

    .request-meta {
      font-size: 0.8rem;
      color: var(--text-muted, #3a342c);
    }

    .request-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingRequestsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);

  private readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = this.facade.canWrite;

  private readonly resource = this.service.getCohortEnrollmentsResource(
    () => this.cohortId(),
    () => 'PENDING',
  );

  readonly requests = computed<EnrollmentResponse[]>(() => this.resource.value()?.content ?? []);
  readonly isLoading = this.resource.isLoading;
  readonly loadError = this.resource.error;

  readonly activeRequest = signal<EnrollmentResponse | null>(null);
  readonly decisionMode = signal<EnrollmentDecisionMode | null>(null);
  readonly isSubmittingDecision = signal(false);
  readonly decisionRequestError = signal('');
  readonly decisionSuccessMessage = signal('');

  /**
   * Lookup of student id -> name/email, resolved from the Users directory
   * (same `GET /users` endpoint `getProfessors()` already uses through the
   * real gateway). Best-effort: this microservice never persists names or
   * emails itself, so a failed or empty lookup just falls back to the legajo
   * already shown, it never blocks the pending-requests list.
   */
  private readonly studentDirectory = signal<Map<string, StudentDirectoryEntry>>(new Map());

  constructor() {
    this.service
      .getProfessors()
      .pipe(catchError(() => of([])))
      .subscribe(users => {
        const directory = new Map<string, StudentDirectoryEntry>();
        for (const user of users) {
          directory.set(user.id, { name: user.name, email: user.email });
        }
        this.studentDirectory.set(directory);
      });
  }

  /** Resolves the display name/email for a request's student, when known. */
  studentInfo(request: EnrollmentResponse): StudentDirectoryEntry | undefined {
    return this.studentDirectory().get(request.studentId);
  }

  reload(): void {
    this.resource.reload();
  }

  openDecision(request: EnrollmentResponse, mode: EnrollmentDecisionMode): void {
    if (!this.canWrite()) return;
    this.decisionSuccessMessage.set('');
    this.decisionRequestError.set('');
    this.activeRequest.set(request);
    this.decisionMode.set(mode);
  }

  closeDecision(): void {
    if (this.isSubmittingDecision()) return;
    this.activeRequest.set(null);
    this.decisionMode.set(null);
  }

  confirmDecision(request: EnrollmentResponse, reason: string): void {
    const mode = this.decisionMode();
    if (!mode) return;

    this.isSubmittingDecision.set(true);
    this.decisionRequestError.set('');
    const decision$ =
      mode === 'approve'
        ? this.service.approveEnrollmentException(request.id, reason)
        : this.service.rejectEnrollment(request.id, reason);

    decision$.pipe(finalize(() => this.isSubmittingDecision.set(false))).subscribe({
      next: () => {
        this.decisionSuccessMessage.set(
          mode === 'approve'
            ? 'La matricula fue aprobada por excepcion.'
            : 'La matricula fue rechazada.',
        );
        this.activeRequest.set(null);
        this.decisionMode.set(null);
        this.reload();
      },
      error: (error: HttpErrorResponse) => {
        this.decisionRequestError.set(
          backendErrorMessage(error, 'No se pudo registrar la decision. Intenta de nuevo.'),
        );
      },
    });
  }
}
