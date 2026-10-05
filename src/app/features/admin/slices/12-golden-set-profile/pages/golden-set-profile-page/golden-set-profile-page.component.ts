import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import {
  ProfileEntry,
  profileLabelOf,
  toProfileEntries,
} from '../../data-access/calibration-profile.models';
import { CalibrationProfileService } from '../../data-access/calibration-profile.service';

/**
 * Institutional calibration profile page (S12, HU06): the ADMIN reads the golden set
 * and the rubric T07 calibrates the models with. It is read only: T07 owns the
 * profile and the Backoffice only forwards its answer, so the fields shown may vary
 * while the T07 schema is open.
 */
@Component({
  selector: 'app-golden-set-profile-page',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericEmptyState, GenericSpinner, RouterLink],
  templateUrl: './golden-set-profile-page.component.html',
  styleUrl: './golden-set-profile-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetProfilePageComponent {
  private readonly service = inject(CalibrationProfileService);

  /** Reactive query of the profile (raw free object; undefined while loading or with no profile). */
  readonly profile = this.service.profileResource();

  /** Lines of the profile to show; empty when T07 has no profile. */
  readonly entries = computed<ProfileEntry[]>(() => toProfileEntries(this.profile.value()));

  /** Readable message of the profile query, when it failed. */
  readonly loadError = computed<string | null>(() => {
    const error = this.profile.error();
    return error ? this.messageOf(error) : null;
  });

  /**
   * Reloads the profile after a transient failure.
   */
  reload(): void {
    this.profile.reload();
  }

  /**
   * Spanish name of a profile field.
   *
   * @param key the field as T07 sends it.
   * @returns the name to show.
   */
  labelOf(key: string): string {
    return profileLabelOf(key);
  }

  /**
   * Extracts a readable message from an unknown error, mapping the facade's upstream
   * states (503 T07 down, 502 T07 rejected the credentials) to clear Spanish messages.
   *
   * @param error the thrown value.
   * @returns the message.
   */
  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 503) {
        return 'El servicio de evaluación (T07) no está disponible. Reintentá en unos minutos.';
      }
      if (error.status === 502) {
        return 'T07 rechazó las credenciales del Backoffice; avisá al equipo.';
      }
      const body = error.error as { message?: string; detail?: string } | null;
      return body?.detail ?? body?.message ?? `La solicitud falló (${error.status}).`;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'La solicitud falló.';
  }
}
