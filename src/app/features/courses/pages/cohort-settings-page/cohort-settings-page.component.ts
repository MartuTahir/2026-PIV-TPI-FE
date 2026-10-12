import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { catchError, finalize, forkJoin, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericModal,
  GenericSpinner,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import {
  archiveErrorMessage,
  endsAfter,
  toLocalIsoDate,
} from '../../data-access/cohort-archive.models';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortFacade } from '../../data-access/cohort.facade';
import {
  UpdateCohortConfigurationRequest,
  cohortDisplayName,
  readCohortSettings,
} from '../../data-access/cohort-settings.models';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import { CloneCourseCohortRequest, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortArchiveCardComponent } from '../../ui/cohort-archive-card/cohort-archive-card.component';
import { CohortSettingsFormComponent } from '../../ui/cohort-settings-form/cohort-settings-form.component';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from '../../ui/course-cohort-form-modal/course-cohort-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

const ACTIVATION_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'Only a DRAFT Course Cohort can be activated':
    'Solo se puede activar un curso que se encuentre en estado Borrador.',
  'Course Cohort requires at least one active roster entry':
    'El padrón debe tener al menos un estudiante activo antes de activar el curso.',
  'Course Cohort calibration must be APPROVED':
    'La calibración del curso debe estar aprobada antes de activarlo.',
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
    return 'No tenés permisos para activar este curso. La operación está reservada al Gestor y a los profesores con permiso de edición.';
  }
  if (error.status === 409) {
    return 'El curso todavía no cumple todos los requisitos para activarse.';
  }
  return 'No se pudo activar el curso. Intentá nuevamente en unos minutos.';
}

/** Maps a failed configuration update to a message the user can act on. */
function configurationErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const detail =
    typeof body === 'object' && body !== null && 'message' in body ? String(body.message) : '';
  switch (error.status) {
    case 400:
      return detail.includes('enrollmentDeadline')
        ? 'Revisá el período de inscripción: tiene que cerrar después de abrir y antes del fin de la cursada.'
        : 'Revisá los datos ingresados: alguno tiene un formato inválido.';
    case 403:
      return 'No tenés permiso para modificar este curso.';
    case 409:
      if (detail.includes('calibration')) {
        return 'La calibración de la IA debe estar aprobada para habilitarla en una cohorte activa.';
      }
      return detail.includes('maxStudents')
        ? 'El cupo no puede ser menor que la cantidad de alumnos que ya están inscriptos o esperando aprobación.'
        : 'La cohorte está archivada y ya no se puede modificar.';
    default:
      return 'No se pudo guardar la configuración. Revisá que el backend esté activo.';
  }
}

function deleteCohortErrorMessage(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  if (
    typeof body === 'object' &&
    body !== null &&
    'message' in body &&
    typeof body.message === 'string'
  ) {
    return body.message;
  }
  if (error.status === 403) {
    return 'No tenés permisos para dar de baja este curso.';
  }
  if (error.status === 409) {
    return 'No se puede dar de baja el curso en su estado actual.';
  }
  return 'No se pudo dar de baja el curso. Intentá nuevamente en unos minutos.';
}

/** Settings container for lifecycle operations on the current Course Cohort. */
@Component({
  selector: 'app-cohort-settings-page',
  standalone: true,
  imports: [
    CohortArchiveCardComponent,
    CourseCohortFormModalComponent,
    OverlayFocusDirective,
    CohortSettingsFormComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericModal,
    GenericSpinner,
    GenericSwitch,
  ],
  template: `
    <section class="settings-page" aria-labelledby="settings-title">
      <header class="page-header">
        <div>
          <h2 id="settings-title">Configuración del curso</h2>
          <p class="intro">
            Personalizá cómo se identifica este curso y cómo se cursa: nombre, descripciones, color,
            modalidad, fechas de cursada, período de inscripción y cupo de alumnos.
          </p>
        </div>
        <generic-badge [tone]="statusTone()" appearance="solid" size="sm">
          {{ statusLabel() }}
        </generic-badge>
      </header>

      @if (readOnlyReason()) {
        <generic-callout tone="neutral" title="Solo lectura">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }

      @if (saveSuccess()) {
        <generic-callout tone="green" title="Configuración guardada">
          <p>Los cambios se guardaron correctamente.</p>
        </generic-callout>
      }

      @if (saveError()) {
        <generic-callout tone="red" title="No se pudo guardar">
          <p>{{ saveError() }}</p>
        </generic-callout>
      }

      @if (cloneSuccess()) {
        <generic-callout tone="green" title="Curso clonado">
          <p>{{ cloneSuccess() }}</p>
        </generic-callout>
      }

      @if (cloneError()) {
        <generic-callout tone="red" title="No se pudo clonar el curso">
          <p>{{ cloneError() }}</p>
        </generic-callout>
      }

      @if (successMessage()) {
        <generic-callout tone="green" title="Cohorte activada">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }

      @if (errorMessage()) {
        <generic-callout tone="red" title="No se pudo activar el curso">
          <p>{{ errorMessage() }}</p>
          <p class="error-help">
            {{
              aiEnabled()
                ? 'Revisá el padrón y la calibración antes de volver a intentar.'
                : 'Revisá el padrón antes de volver a intentar.'
            }}
          </p>
        </generic-callout>
      }

      @if (aiMessage()) {
        <generic-callout tone="green" [title]="aiMessage()">
          <p>El cambio se guardó correctamente.</p>
        </generic-callout>
      }

      @if (aiError()) {
        <generic-callout tone="red" title="No se pudo cambiar el uso de IA">
          <p>{{ aiError() }}</p>
        </generic-callout>
      }

      @if (archiveSuccess()) {
        <generic-callout tone="green" title="Curso archivado">
          <p>El curso quedó archivado y en solo lectura.</p>
        </generic-callout>
      }

      @if (archiveError()) {
        <generic-callout tone="red" title="No se pudo archivar el curso">
          <p>{{ archiveError() }}</p>
        </generic-callout>
      }

      @if (deleteError()) {
        <generic-callout tone="red" title="No se pudo dar de baja el curso">
          <p>{{ deleteError() }}</p>
        </generic-callout>
      }

      @if (cohort(); as current) {
        <div class="settings-content-grid">
          <!-- Columna principal (izquierda): Formulario de ajustes -->
          <div class="settings-form-column">
            <app-cohort-settings-form
              [settings]="settings()"
              [initialStartDate]="current.startDate"
              [initialEndDate]="current.endDate"
              [courseBaseName]="current.courseBaseName"
              [readOnly]="readOnlyReason() !== ''"
              [submitting]="isSaving()"
              (saved)="save($event)"
            />
          </div>

          <!-- Columna lateral (derecha): Acciones, IA, Activación, Archivo -->
          <div class="settings-side-column">
            <!-- Acciones rápidas (Clonar curso y Dar de baja borrador) -->
            <article class="side-card actions-card">
              <div class="card-title">
                <generic-icon name="sliders" [size]="20" />
                <h3>Acciones del curso</h3>
              </div>
              <p class="card-desc">Operaciones sobre el ciclo de vida y clonación de este curso.</p>

              <div class="actions-group">
                <generic-button
                  variant="secondary"
                  size="sm"
                  [disabled]="isCloning()"
                  (click)="openCloneModal()"
                >
                  Clonar este curso
                </generic-button>

                @if (cohort()?.status !== 'ARCHIVED' && facade.canWrite()) {
                  <generic-button
                    variant="danger"
                    size="sm"
                    [disabled]="isDeleting()"
                    (click)="openDeleteModal()"
                  >
                    Dar de baja este curso
                  </generic-button>
                }
              </div>
            </article>

            <!-- Tarjeta Activación -->
            <article class="side-card activation-card">
              <div class="card-title">
                <generic-icon name="check" [size]="20" />
                <h3>Activación</h3>
              </div>
              <p class="card-desc activation-copy">
                Al activar la cohorte se generará el código de invitación y quedará disponible para
                el inicio de la cursada,
                {{ aiEnabled() ? 'con el uso de IA habilitado' : 'sin uso de IA' }}.
              </p>

              <ul class="requirements" aria-label="Requisitos para activar la cohorte">
                <li>La cohorte debe estar en estado Borrador.</li>
                <li>El padrón debe tener al menos un estudiante activo.</li>
                @if (aiEnabled()) {
                  <li>La calibración de la IA debe estar aprobada.</li>
                }
              </ul>

              <div class="card-footer-action">
                <generic-button
                  variant="green"
                  size="sm"
                  [disabled]="activationDisabled()"
                  aria-label="Activar cohorte"
                  (click)="openConfirmation()"
                >
                  Activar cohorte
                </generic-button>

                @if (!canActivate()) {
                  <span class="action-hint">
                    Solo el Gestor o un profesor con permiso de edición pueden realizar esta acción.
                  </span>
                } @else if (!isDraft()) {
                  <span class="action-hint">La cohorte ya no está en estado Borrador.</span>
                }
              </div>
            </article>

            <!-- Tarjeta Inteligencia Artificial -->
            <article class="side-card ai-card">
              <div class="card-title">
                <generic-icon name="star" [size]="20" label="Inteligencia artificial" />
                <h3>Inteligencia artificial</h3>
              </div>
              <p class="card-desc">Habilitá o deshabilitá el uso de IA en este curso.</p>

              <div class="card-footer-action">
                <generic-switch
                  label="Usar IA"
                  [(checked)]="aiSwitch"
                  [disabled]="
                    readOnlyReason() !== '' ||
                    isSavingAi() ||
                    (aiBlockedReason() !== '' && !aiSwitch())
                  "
                  (checkedChange)="toggleAi($event)"
                />

                @if (aiBlockedReason()) {
                  <span class="action-hint ai-blocked-hint">{{ aiBlockedReason() }}</span>
                }
              </div>
            </article>

            <!-- Tarjeta Archivo -->
            <app-cohort-archive-card
              [status]="current.status"
              [cohortName]="cohortName()"
              [endDate]="current.endDate"
              [endsInFuture]="endsInFuture()"
              [canWrite]="facade.canWrite()"
              [archiving]="isArchiving()"
              [(confirmationOpen)]="isArchiveConfirmationOpen"
              (archive)="archiveCohort()"
            />
          </div>
        </div>
      }

      <generic-modal
        [(open)]="isConfirmationOpen"
        title="Activar curso"
        subtitle="Esta acción habilitará el curso y generará su código de invitación."
        size="md"
        [dismissable]="!isActivating()"
        closeLabel="Cerrar confirmación"
      >
        <p class="modal-message">
          {{
            aiEnabled()
              ? '¿Confirmás que el padrón y la calibración están listos para activar'
              : '¿Confirmás que el padrón está listo para activar'
          }}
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
                <generic-spinner size="sm" label="Activando curso" />
                Activando...
              </span>
            } @else {
              Confirmar activación
            }
          </generic-button>
        </div>
      </generic-modal>

      <!-- Modal de Confirmación para Dar de Baja Curso -->
      <generic-modal
        [(open)]="isDeleteModalOpen"
        title="Dar de baja curso"
        subtitle="Esta acción desactivará el curso y no estará disponible para cursar."
        size="sm"
        [dismissable]="!isDeleting()"
      >
        <p class="modal-message">
          ¿Confirmás que querés dar de baja el curso
          <strong>{{ cohortName() }}</strong>
          ?
        </p>
        <div footer class="modal-actions">
          <generic-button variant="ghost" [disabled]="isDeleting()" (click)="closeDeleteModal()">
            Cancelar
          </generic-button>
          <generic-button
            variant="danger"
            [disabled]="isDeleting()"
            (click)="confirmDeactivateDraft()"
          >
            {{ isDeleting() ? 'Dando de baja...' : 'Dar de baja curso' }}
          </generic-button>
        </div>
      </generic-modal>

      <!-- Modal de Clonación -->
      @if (isCloneModalOpen()) {
        <app-course-cohort-form-modal
          [courseBases]="availableCourseBases()"
          [professors]="availableProfessors()"
          [existingCohorts]="cohortAsItem() ? [cohortAsItem()!] : []"
          [cloneOriginCohort]="cohortAsItem()"
          [submitting]="isCloning()"
          [requestError]="cloneError()"
          (cloneSubmitted)="onCloneSubmitted($event)"
          (cancelled)="closeCloneModal()"
        />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .settings-page {
      display: grid;
      gap: 1.25rem;
      width: 100%;
      max-width: 100%;
    }

    h2,
    h3,
    p {
      margin: 0;
    }

    h2 {
      margin-bottom: 0.25rem;
      font-size: 1.25rem;
      color: var(--tpi-text);
    }

    .intro {
      color: var(--tpi-text-secondary);
      font-size: 0.9rem;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
    }

    .settings-content-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 350px;
      gap: 1.5rem;
      align-items: start;
    }

    @media (max-width: 960px) {
      .settings-content-grid {
        grid-template-columns: 1fr;
      }
    }

    .settings-form-column {
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      padding: 1.25rem 1.5rem;
    }

    .settings-side-column {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .side-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      background: var(--tpi-surface);
    }

    .card-title {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .card-title h3 {
      font-size: 1.05rem;
      color: var(--tpi-text);
      margin: 0;
    }

    .card-desc {
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
      margin: 0;
    }

    .actions-group {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-top: 0.25rem;
    }

    .card-footer-action {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .requirements {
      display: grid;
      gap: 0.35rem;
      margin: 0.5rem 0 0;
      padding-left: 1.25rem;
      font-size: 0.85rem;
      color: var(--tpi-text);
    }

    .action-hint {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .ai-blocked-hint {
      color: var(--tpi-danger);
    }

    .modal-message {
      line-height: 1.5;
      margin: 0;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .loading-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .error-help {
      margin-top: 0.4rem;
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
    }

    @media (max-width: 64rem) {
      .settings-content-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsPageComponent {
  protected readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly cohortList = inject(CohortFacade);
  private readonly router = inject(Router);

  readonly cohort = this.facade.cohort;
  readonly settings = computed(() => readCohortSettings(this.cohort()?.settings));

  readonly isSaving = signal(false);
  readonly saveSuccess = signal(false);
  readonly saveError = signal('');

  readonly isConfirmationOpen = signal(false);
  readonly isActivating = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  readonly aiEnabled = computed(() => this.cohort()?.aiEnabled ?? true);
  /** Why AI cannot be turned on, or an empty string when it can. */
  readonly aiBlockedReason = computed(() => {
    const current = this.cohort();
    if (!current || this.aiEnabled()) return '';
    if (current.calibrationStatus && current.calibrationStatus !== 'APPROVED') {
      return 'Para habilitar la IA, la calibración de la IA debe estar aprobada en la materia.';
    }
    return '';
  });
  /** Value shown by the AI switch; follows the cohort and is reset when a change fails. */
  readonly aiSwitch = linkedSignal(() => this.aiEnabled());
  readonly isSavingAi = signal(false);
  readonly aiMessage = signal('');
  readonly aiError = signal('');

  readonly isArchiveConfirmationOpen = signal(false);
  readonly isArchiving = signal(false);
  readonly archiveError = signal('');
  readonly archiveSuccess = signal(false);

  // Clone modal state
  readonly isCloneModalOpen = signal(false);
  readonly isCloning = signal(false);
  readonly cloneError = signal('');
  readonly cloneSuccess = signal('');
  readonly availableCourseBases = signal<CourseBaseResponse[]>([]);
  readonly availableProfessors = signal<ProfessorOption[]>([]);

  // Deactivate Draft state
  readonly isDeleteModalOpen = signal(false);
  readonly isDeleting = signal(false);
  readonly deleteError = signal('');

  readonly cohortName = computed(() => {
    const current = this.cohort();
    return current ? cohortDisplayName(current) : '';
  });

  readonly cohortAsItem = computed<CourseCohortItem | null>(() => {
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
      shortDescription: c.shortDescription,
      longDescription: c.longDescription,
      calibrationStatus: c.calibrationStatus,
      aiEnabled: c.aiEnabled,
    };
  });

  readonly endsInFuture = computed(() =>
    endsAfter(this.cohort()?.endDate, toLocalIsoDate(new Date())),
  );

  readonly isDraft = computed(() => this.cohort()?.status === 'DRAFT');
  readonly statusLabel = computed(() => {
    const status = this.cohort()?.status;
    if (status === 'ACTIVE') return 'Activo';
    if (status === 'ARCHIVED') return 'Archivado';
    return 'Borrador';
  });
  readonly statusTone = computed<'gold' | 'green' | 'neutral'>(() => {
    const status = this.cohort()?.status;
    if (status === 'ACTIVE') return 'green';
    if (status === 'ARCHIVED') return 'neutral';
    return 'gold';
  });
  /** The Gestor and professors with write access on the cohort can activate it. */
  readonly canActivate = computed(() => this.facade.canWrite());
  readonly activationDisabled = computed(
    () => !this.isDraft() || !this.canActivate() || this.isActivating(),
  );

  /** Why the form cannot be edited, or an empty string when it can. */
  readonly readOnlyReason = computed(() => {
    if (this.cohort()?.status === 'ARCHIVED') {
      return 'El curso está archivado: su configuración ya no se puede modificar.';
    }
    if (!this.facade.canWrite()) {
      return 'Tenés acceso de solo lectura en este curso: podés ver su configuración, pero no modificarla.';
    }
    return '';
  });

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

    this.service
      .activateCourseCohort(currentCohort.id, this.aiEnabled())
      .pipe(finalize(() => this.isActivating.set(false)))
      .subscribe({
        next: activatedCohort => {
          this.isConfirmationOpen.set(false);
          this.successMessage.set(
            'El curso quedó activo y su código de invitación fue generado correctamente.',
          );
          this.facade.setCohort({
            ...currentCohort,
            ...activatedCohort,
            courseBaseName: activatedCohort.courseBaseName ?? currentCohort.courseBaseName,
            professorRole: currentCohort.professorRole,
          });
          this.cohortList.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.isConfirmationOpen.set(false);
          this.errorMessage.set(activationErrorMessage(error));
        },
      });
  }

  /** Turns the AI usage of the cohort on or off. */
  toggleAi(enabled: boolean): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || this.readOnlyReason() || enabled === this.aiEnabled()) return;
    if (enabled && this.aiBlockedReason()) {
      this.aiSwitch.set(false);
      return;
    }

    this.isSavingAi.set(true);
    this.aiMessage.set('');
    this.aiError.set('');
    this.service
      .updateCohortConfiguration(cohortId, { aiEnabled: enabled })
      .pipe(finalize(() => this.isSavingAi.set(false)))
      .subscribe({
        next: updated => {
          this.facade.applyConfiguration(updated);
          this.aiMessage.set(updated.aiEnabled ? 'IA habilitada' : 'IA deshabilitada');
        },
        error: (error: HttpErrorResponse) => {
          this.aiSwitch.set(this.aiEnabled());
          this.aiError.set(configurationErrorMessage(error));
        },
      });
  }

  archiveCohort(): void {
    const currentCohort = this.cohort();
    if (!currentCohort || this.isArchiving()) return;

    this.isArchiving.set(true);
    this.archiveError.set('');
    this.archiveSuccess.set(false);

    this.service
      .archiveCourseCohort(currentCohort.id)
      .pipe(finalize(() => this.isArchiving.set(false)))
      .subscribe({
        next: archivedCohort => {
          this.isArchiveConfirmationOpen.set(false);
          this.archiveSuccess.set(true);
          this.facade.setCohort({
            ...currentCohort,
            ...archivedCohort,
            courseBaseName: archivedCohort.courseBaseName ?? currentCohort.courseBaseName,
            professorRole: currentCohort.professorRole,
          });
          this.cohortList.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.isArchiveConfirmationOpen.set(false);
          this.archiveError.set(archiveErrorMessage(error));
        },
      });
  }

  openCloneModal(): void {
    const current = this.cohort();
    if (!current) return;
    this.cloneError.set('');

    const bases$ = this.service.getInstitutionByName(DEFAULT_INSTITUTION_NAME).pipe(
      switchMap((institution: { id: string }) =>
        this.service.getCourseBasesByInstitution(institution.id),
      ),
      catchError(() => of([] as CourseBaseResponse[])),
    );

    const profs$ = this.service.getProfessors().pipe(catchError(() => of([] as ProfessorOption[])));

    forkJoin({ bases: bases$, profs: profs$ }).subscribe(({ bases, profs }) => {
      this.availableCourseBases.set(bases);
      this.availableProfessors.set(profs);
      this.isCloneModalOpen.set(true);
    });
  }

  closeCloneModal(): void {
    if (!this.isCloning()) {
      this.isCloneModalOpen.set(false);
    }
  }

  onCloneSubmitted(event: { originCohortId: string; payload: CloneCourseCohortRequest }): void {
    this.isCloning.set(true);
    this.cloneError.set('');
    this.service
      .cloneCourseCohort(event.originCohortId, event.payload)
      .pipe(finalize(() => this.isCloning.set(false)))
      .subscribe({
        next: cloned => {
          this.isCloneModalOpen.set(false);
          this.cloneSuccess.set('Curso clonado exitosamente.');
          this.cohortList.reload();
          void this.router.navigate(['/courses', cloned.id, 'general']);
        },
        error: (error: HttpErrorResponse) => {
          this.cloneError.set(configurationErrorMessage(error) || 'No se pudo clonar el curso.');
        },
      });
  }

  openDeleteModal(): void {
    if (this.cohort()?.status === 'ARCHIVED' || !this.facade.canWrite()) return;
    this.deleteError.set('');
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    if (!this.isDeleting()) {
      this.isDeleteModalOpen.set(false);
    }
  }

  confirmDeactivateDraft(): void {
    const current = this.cohort();
    if (!current || current.status === 'ARCHIVED' || !this.facade.canWrite()) return;
    this.isDeleting.set(true);
    this.deleteError.set('');
    this.service
      .deactivateCourseCohort(current.id)
      .pipe(finalize(() => this.isDeleting.set(false)))
      .subscribe({
        next: () => {
          this.isDeleteModalOpen.set(false);
          this.cohortList.reload();
          void this.router.navigate(['/courses']);
        },
        error: (error: HttpErrorResponse) => {
          this.deleteError.set(deleteCohortErrorMessage(error));
        },
      });
  }

  save(changes: UpdateCohortConfigurationRequest): void {
    const cohortId = this.cohort()?.id;
    if (!cohortId || this.readOnlyReason()) return;

    this.isSaving.set(true);
    this.saveSuccess.set(false);
    this.saveError.set('');
    this.service
      .updateCohortConfiguration(cohortId, changes)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: updated => {
          this.facade.applyConfiguration(updated);
          // The "Mis Cursos" list is cached app-wide; refresh it so the card shows the new data.
          this.cohortList.reload();
          this.saveSuccess.set(true);
        },
        error: (error: HttpErrorResponse) => {
          this.saveError.set(configurationErrorMessage(error));
        },
      });
  }
}
