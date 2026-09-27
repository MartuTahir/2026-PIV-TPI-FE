import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';

const ACTIVATION_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'Only a DRAFT Course Cohort can be activated':
    'Solo se puede activar una cohorte que se encuentre en estado Borrador.',
  'Course Cohort requires at least one active roster entry':
    'El padrón debe tener al menos un estudiante activo antes de activar la cohorte.',
  'Course Cohort calibration must be APPROVED':
    'La calibración de la cohorte debe estar aprobada antes de activarla.',
  'Only a GESTOR can activate a Course Cohort':
    'Solo un usuario con rol Gestor puede activar la cohorte.',
};

function activationErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  let backendMessage = '';
  if (typeof body === 'object' && body !== null) {
    if ('message' in body && typeof body.message === 'string') {
      backendMessage = body.message;
    } else if ('detail' in body && typeof body.detail === 'string') {
      backendMessage = body.detail;
    }
  }

  if (backendMessage in ACTIVATION_ERROR_MESSAGES) {
    return ACTIVATION_ERROR_MESSAGES[backendMessage];
  }
  if (error.status === 403) {
    return 'No tenés permisos para activar esta cohorte. La operación está reservada al Gestor.';
  }
  if (error.status === 409) {
    return 'La cohorte todavía no cumple todos los requisitos para activarse.';
  }
  return 'No se pudo activar la cohorte. Intentá nuevamente en unos minutos.';
}

/** Settings container for lifecycle operations on the current Course Cohort. */
@Component({
  selector: 'app-cohort-settings-page',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCallout, GenericIcon, GenericModal, GenericSpinner],
  template: `
    <section class="settings-page" aria-labelledby="settings-title">
      <header class="page-header">
        <div>
          <h2 id="settings-title">Configuración de la cohorte</h2>
          <p>Administrá el estado y la disponibilidad de la cohorte.</p>
        </div>
        <generic-badge [tone]="statusTone()" appearance="solid" size="sm">
          {{ statusLabel() }}
        </generic-badge>
      </header>

      @if (successMessage()) {
        <generic-callout tone="green" title="Cohorte activada">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }

      @if (errorMessage()) {
        <generic-callout tone="red" title="No se pudo activar la cohorte">
          <p>{{ errorMessage() }}</p>
          <p class="error-help">Revisá el padrón y la calibración antes de volver a intentar.</p>
        </generic-callout>
      }

      <article class="activation-card">
        <div class="card-copy">
          <div class="card-title">
            <generic-icon name="check" [size]="20" label="Activación" />
            <h3>Activación</h3>
          </div>
          <p>
            Al activar la cohorte se generará el código de invitación y quedará disponible para el
            inicio de la cursada.
          </p>

          <ul class="requirements" aria-label="Requisitos para activar la cohorte">
            <li>La cohorte debe estar en estado Borrador.</li>
            <li>El padrón debe tener al menos un estudiante activo.</li>
            <li>La calibración debe estar aprobada.</li>
          </ul>
        </div>

        <div class="card-action">
          <generic-button
            variant="green"
            [disabled]="activationDisabled()"
            aria-label="Activar cohorte"
            (click)="openConfirmation()"
          >
            Activar cohorte
          </generic-button>

          @if (!isManager()) {
            <span class="action-hint">Solo el Gestor puede realizar esta acción.</span>
          } @else if (!isDraft()) {
            <span class="action-hint">La cohorte ya no está en estado Borrador.</span>
          }
        </div>
      </article>

      <generic-modal
        [(open)]="isConfirmationOpen"
        title="Activar cohorte"
        subtitle="Esta acción habilitará la cohorte y generará su código de invitación."
        tone="green"
        size="md"
        [dismissable]="!isActivating()"
        closeLabel="Cerrar confirmación"
      >
        <p class="modal-message">
          ¿Confirmás que el padrón y la calibración están listos para activar
          <strong>{{ cohort()?.courseBaseName }}</strong>
          ?
        </p>

        <div footer class="modal-actions">
          <generic-button variant="ghost" [disabled]="isActivating()" (click)="closeConfirmation()">
            Cancelar
          </generic-button>
          <generic-button variant="green" [disabled]="isActivating()" (click)="activateCohort()">
            @if (isActivating()) {
              <span class="loading-label">
                <generic-spinner size="sm" label="Activando cohorte" />
                Activando...
              </span>
            } @else {
              Confirmar activación
            }
          </generic-button>
        </div>
      </generic-modal>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .settings-page {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .page-header,
    .activation-card,
    .card-title,
    .card-action,
    .modal-actions,
    .loading-label {
      display: flex;
      align-items: center;
    }

    .page-header {
      justify-content: space-between;
      gap: 1rem;
    }

    h2,
    h3,
    p {
      margin: 0;
    }

    .page-header h2 {
      color: var(--text-primary, #fff);
      font-size: 1.5rem;
    }

    .page-header p,
    .card-copy > p,
    .action-hint,
    .error-help {
      color: var(--text-muted, #9ca3af);
    }

    .page-header p {
      margin-top: 0.35rem;
    }

    .activation-card {
      justify-content: space-between;
      gap: 2rem;
      padding: 1.5rem;
      border: 1px solid var(--border-subtle, #333);
      border-radius: 10px;
      background: var(--bg-surface, #1e2024);
    }

    .card-copy {
      max-width: 45rem;
    }

    .card-title {
      gap: 0.6rem;
      margin-bottom: 0.6rem;
    }

    .card-title h3 {
      font-size: 1.1rem;
    }

    .requirements {
      display: grid;
      gap: 0.4rem;
      margin: 1rem 0 0;
      padding-left: 1.25rem;
      color: var(--text-primary, #fff);
    }

    .card-action {
      flex-direction: column;
      align-items: flex-end;
      gap: 0.5rem;
      flex-shrink: 0;
    }

    .action-hint {
      max-width: 16rem;
      font-size: 0.8rem;
      text-align: right;
    }

    .modal-message {
      line-height: 1.5;
    }

    .modal-actions {
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .loading-label {
      gap: 0.5rem;
    }

    .error-help {
      margin-top: 0.4rem;
      font-size: 0.85rem;
    }

    @media (max-width: 46rem) {
      .activation-card {
        align-items: stretch;
        flex-direction: column;
      }

      .card-action {
        align-items: stretch;
      }

      .action-hint {
        max-width: none;
        text-align: left;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly coursesService = inject(CoursesService);

  readonly cohort = this.facade.cohort;
  readonly isConfirmationOpen = signal(false);
  readonly isActivating = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  readonly isDraft = computed(() => this.cohort()?.status === 'DRAFT');
  readonly statusLabel = computed(() => {
    const status = this.cohort()?.status;
    if (status === 'ACTIVE') return 'Activa';
    if (status === 'ARCHIVED') return 'Archivada';
    return 'Borrador';
  });
  readonly statusTone = computed<'gold' | 'green' | 'neutral'>(() => {
    const status = this.cohort()?.status;
    if (status === 'ACTIVE') return 'green';
    if (status === 'ARCHIVED') return 'neutral';
    return 'gold';
  });
  readonly isManager = computed(
    () => this.facade.membership()?.role === 'GESTOR' || this.cohort()?.professorRole === 'GESTOR',
  );
  readonly activationDisabled = computed(
    () => !this.isDraft() || !this.isManager() || this.isActivating(),
  );

  openConfirmation(): void {
    if (this.activationDisabled()) return;
    this.errorMessage.set('');
    this.successMessage.set('');
    this.isConfirmationOpen.set(true);
  }

  closeConfirmation(): void {
    if (!this.isActivating()) {
      this.isConfirmationOpen.set(false);
    }
  }

  activateCohort(): void {
    const currentCohort = this.cohort();
    if (!currentCohort || this.activationDisabled()) return;

    this.isActivating.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.coursesService
      .activateCourseCohort(currentCohort.id)
      .pipe(finalize(() => this.isActivating.set(false)))
      .subscribe({
        next: activatedCohort => {
          this.isConfirmationOpen.set(false);
          this.successMessage.set(
            'La cohorte quedó activa y su código de invitación fue generado correctamente.',
          );
          this.facade.setCohort({
            ...currentCohort,
            ...activatedCohort,
            courseBaseName: activatedCohort.courseBaseName ?? currentCohort.courseBaseName,
            professorRole: currentCohort.professorRole,
          });
        },
        error: (error: HttpErrorResponse) => {
          this.isConfirmationOpen.set(false);
          this.errorMessage.set(activationErrorMessage(error));
        },
      });
  }
}
