import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';

import { GenericCallout } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortFacade } from '../../data-access/cohort.facade';
import {
  UpdateCohortConfigurationRequest,
  readCohortSettings,
} from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortSettingsFormComponent } from '../../ui/cohort-settings-form/cohort-settings-form.component';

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
      return detail.includes('maxStudents')
        ? 'El cupo no puede ser menor que la cantidad de alumnos que ya están inscriptos o esperando aprobación.'
        : 'La cohorte está archivada y ya no se puede modificar.';
    default:
      return 'No se pudo guardar la configuración. Revisá que el backend esté activo.';
  }
}

/**
 * "Configuración" section of the cohort layout. Lets the gestor and professors
 * with write access edit the cohort data, and shows it read-only to everyone
 * else, explaining why. The backend enforces the same rules on its own.
 */
@Component({
  selector: 'app-cohort-settings-page',
  standalone: true,
  imports: [CohortSettingsFormComponent, GenericCallout],
  template: `
    <section class="settings-page" aria-labelledby="settings-title">
      <header>
        <h2 id="settings-title">Configuración de la cohorte</h2>
        <p class="intro">
          Personalizá cómo se identifica esta cohorte y cómo se cursa: nombre, descripción, color,
          modalidad, fechas de cursada, período de inscripción y cupo de alumnos.
        </p>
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

      @if (cohort(); as current) {
        <app-cohort-settings-form
          [settings]="settings()"
          [initialStartDate]="current.startDate"
          [initialEndDate]="current.endDate"
          [courseBaseName]="current.courseBaseName"
          [readOnly]="readOnlyReason() !== ''"
          [submitting]="isSaving()"
          (saved)="save($event)"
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
    }

    h2 {
      margin: 0 0 0.25rem;
      font-size: 1.25rem;
      color: var(--text-primary);
    }

    .intro {
      margin: 0;
      color: var(--text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CoursesService);
  private readonly cohortList = inject(CohortFacade);

  readonly cohort = this.facade.cohort;
  readonly settings = computed(() => readCohortSettings(this.cohort()?.settings));

  readonly isSaving = signal(false);
  readonly saveSuccess = signal(false);
  readonly saveError = signal('');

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
