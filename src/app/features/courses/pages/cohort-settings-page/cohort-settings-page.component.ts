import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericModal,
  GenericSpinner,
  GenericSwitch,
} from '@2026-p4-fe/ui';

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
import { CoursesService } from '../../data-access/courses.service';
import { CohortArchiveCardComponent } from '../../ui/cohort-archive-card/cohort-archive-card.component';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { CohortSettingsFormComponent } from '../../ui/cohort-settings-form/cohort-settings-form.component';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

import { TPipe } from '../../../../core/i18n';
const ACTIVATION_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'Only a DRAFT Course Cohort can be activated':
    'Solo se puede activar una cohorte que se encuentre en estado Borrador.',
  'Course Cohort requires at least one active roster entry':
    'El padrón debe tener al menos un estudiante activo antes de activar la cohorte.',
  'Course Cohort calibration must be APPROVED':
    'La calibración de la cohorte debe estar aprobada antes de activarla.',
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
    return 'No tenés permisos para activar esta cohorte. La operación está reservada al Gestor y a los profesores con permiso de edición.';
  }
  if (error.status === 409) {
    return 'La cohorte todavía no cumple todos los requisitos para activarse.';
  }
  return 'No se pudo activar la cohorte. Intentá nuevamente en unos minutos.';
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
      return 'No tenés permiso para modificar esta cohorte.';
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

/** Settings container for lifecycle operations on the current Course Cohort. */
@Component({
  selector: 'app-cohort-settings-page',
  standalone: true,
  imports: [
    TPipe,
    CohortArchiveCardComponent,
    ExternalGroupsPanelComponent,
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
          <h2 id="settings-title">{{ 'courses.settingsPage.configuracionDeLaCohorte' | t }}</h2>
          <p class="intro">
            {{ 'courses.settingsPage.personalizaComoSeIdentificaEsta' | t }}
          </p>
        </div>
        <generic-badge [tone]="statusTone()" appearance="solid" size="sm">
          {{ statusLabel() }}
        </generic-badge>
      </header>

      @if (readOnlyReason()) {
        <generic-callout tone="neutral" [title]="'courses.settingsPage.soloLectura' | t">
          <p>{{ readOnlyReason() }}</p>
        </generic-callout>
      }

      @if (saveSuccess()) {
        <generic-callout tone="green" [title]="'courses.settingsPage.configuracionGuardada' | t">
          <p>{{ 'courses.settingsPage.losCambiosSeGuardaronCorrectamente' | t }}</p>
        </generic-callout>
      }

      @if (saveError()) {
        <generic-callout tone="red" [title]="'courses.settingsPage.noSePudoGuardar' | t">
          <p>{{ saveError() }}</p>
        </generic-callout>
      }

      @if (successMessage()) {
        <generic-callout tone="green" [title]="'courses.settingsPage.cohorteActivada' | t">
          <p>{{ successMessage() }}</p>
        </generic-callout>
      }

      @if (errorMessage()) {
        <generic-callout tone="red" [title]="'courses.settingsPage.noSePudoActivarLa' | t">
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

      <article class="activation-card">
        <div class="card-copy">
          <div class="card-title">
            <generic-icon name="check" [size]="20" />
            <h3>{{ 'courses.settingsPage.activacion' | t }}</h3>
          </div>
          <p class="activation-copy">
            {{ 'courses.settingsPage.alActivarLaCohorteSe' | t }}
            {{ aiEnabled() ? 'con el uso de IA habilitado' : 'sin uso de IA' }}.
          </p>

          <ul
            class="requirements"
            [attr.aria-label]="'courses.settingsPage.requisitosParaActivarLaCohorte' | t"
          >
            <li>{{ 'courses.settingsPage.laCohorteDebeEstarEn' | t }}</li>
            <li>{{ 'courses.settingsPage.elPadronDebeTenerAl' | t }}</li>
            @if (aiEnabled()) {
              <li>{{ 'courses.settingsPage.laCalibracionDeLaIa' | t }}</li>
            }
          </ul>
        </div>

        <div class="card-action">
          <generic-button
            variant="green"
            [disabled]="activationDisabled()"
            [attr.aria-label]="'courses.settingsPage.activarCohorte' | t"
            (click)="openConfirmation()"
          >
            {{ 'courses.settingsPage.activarCohorte' | t }}
          </generic-button>

          @if (!canActivate()) {
            <span class="action-hint">
              {{ 'courses.settingsPage.soloElGestorOUn' | t }}
            </span>
          } @else if (!isDraft()) {
            <span class="action-hint">{{ 'courses.settingsPage.laCohorteYaNoEsta' | t }}</span>
          }
        </div>
      </article>

      @if (aiMessage()) {
        <generic-callout tone="green" [title]="aiMessage()">
          <p>{{ 'courses.settingsPage.elCambioSeGuardoCorrectamente' | t }}</p>
        </generic-callout>
      }

      @if (aiError()) {
        <generic-callout tone="red" [title]="'courses.settingsPage.noSePudoCambiarEl' | t">
          <p>{{ aiError() }}</p>
        </generic-callout>
      }

      <article class="ai-card">
        <div class="card-copy">
          <div class="card-title">
            <generic-icon
              name="star"
              [size]="20"
              [label]="'courses.settingsPage.inteligenciaArtificial' | t"
            />
            <h3>{{ 'courses.settingsPage.inteligenciaArtificial' | t }}</h3>
          </div>
          <p>{{ 'courses.settingsPage.habilitaODeshabilitaElUso' | t }}</p>
        </div>

        <div class="card-action">
          <generic-switch
            [label]="'courses.settingsPage.usarIa' | t"
            [(checked)]="aiSwitch"
            [disabled]="readOnlyReason() !== '' || isSavingAi() || aiBlockedReason() !== ''"
            (checkedChange)="toggleAi($event)"
          />

          @if (aiBlockedReason()) {
            <span class="action-hint ai-blocked-hint">{{ aiBlockedReason() }}</span>
          }
        </div>
      </article>

      @if (archiveSuccess()) {
        <generic-callout tone="green" [title]="'courses.settingsPage.cohorteArchivada' | t">
          <p>{{ 'courses.settingsPage.laCohorteQuedoArchivadaY' | t }}</p>
        </generic-callout>
      }

      @if (archiveError()) {
        <generic-callout tone="red" [title]="'courses.settingsPage.noSePudoArchivarLa' | t">
          <p>{{ archiveError() }}</p>
        </generic-callout>
      }

      @if (cohort(); as current) {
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

        <app-cohort-settings-form
          [settings]="settings()"
          [initialStartDate]="current.startDate"
          [initialEndDate]="current.endDate"
          [courseBaseName]="current.courseBaseName"
          [readOnly]="readOnlyReason() !== ''"
          [submitting]="isSaving()"
          (saved)="save($event)"
        />
        <app-external-groups-panel
          [courseId]="current.courseBaseId"
          [canConfigure]="readOnlyReason() === ''"
        />
      }

      <generic-modal
        [(open)]="isConfirmationOpen"
        [title]="'courses.settingsPage.activarCohorte' | t"
        [subtitle]="'courses.settingsPage.estaAccionHabilitaraLaCohorte' | t"
        size="md"
        [dismissable]="!isActivating()"
        [closeLabel]="'courses.settingsPage.cerrarConfirmacion' | t"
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
            {{ 'courses.settingsPage.cancelar' | t }}
          </generic-button>
          <generic-button variant="green" [disabled]="isActivating()" (click)="activateCohort()">
            @if (isActivating()) {
              <span class="loading-label">
                <generic-spinner size="sm" [label]="'courses.settingsPage.activandoCohorte' | t" />
                {{ 'courses.settingsPage.activando' | t }}
              </span>
            } @else {
              {{ 'courses.settingsPage.confirmarActivacion' | t }}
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
      display: grid;
      gap: 1.25rem;
    }

    h2,
    h3,
    p {
      margin: 0;
    }

    h2 {
      margin-bottom: 0.25rem;
      font-size: 1.25rem;
      color: var(--text-primary);
    }

    .intro {
      color: var(--text-muted);
    }

    .page-header,
    .activation-card,
    .ai-card,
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

    .activation-card,
    .ai-card {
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

    .action-hint,
    .error-help {
      color: var(--text-muted, #9ca3af);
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
      .activation-card,
      .ai-card {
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
  protected readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly cohortList = inject(CohortFacade);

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
  /** Why AI cannot be turned on, or an empty string when it can. Turning it off is never blocked. */
  readonly aiBlockedReason = computed(() => {
    const current = this.cohort();
    const blocked =
      current?.status === 'ACTIVE' && !this.aiEnabled() && current.calibrationStatus !== 'APPROVED';
    return blocked
      ? 'Para habilitar la IA en una cohorte activa, la calibración de la IA debe estar aprobada.'
      : '';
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
  readonly cohortName = computed(() => {
    const current = this.cohort();
    return current ? cohortDisplayName(current) : '';
  });
  readonly endsInFuture = computed(() =>
    endsAfter(this.cohort()?.endDate, toLocalIsoDate(new Date())),
  );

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
  /** The Gestor and professors with write access on the cohort can activate it. */
  readonly canActivate = computed(() => this.facade.canWrite());
  readonly activationDisabled = computed(
    () => !this.isDraft() || !this.canActivate() || this.isActivating(),
  );

  /** Why the form cannot be edited, or an empty string when it can. */
  readonly readOnlyReason = computed(() => {
    if (this.cohort()?.status === 'ARCHIVED') {
      return 'La cohorte está archivada: su configuración ya no se puede modificar.';
    }
    if (!this.facade.canWrite()) {
      return 'Tenés acceso de solo lectura en esta cohorte: podés ver su configuración, pero no modificarla.';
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
            'La cohorte quedó activa y su código de invitación fue generado correctamente.',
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
