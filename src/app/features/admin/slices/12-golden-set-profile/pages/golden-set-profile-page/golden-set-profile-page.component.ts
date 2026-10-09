import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import {
  CalibrationNotice,
  describeCalibrationError,
} from '../../../../data-access/calibration-facade';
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
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    RouterLink,
  ],
  templateUrl: './golden-set-profile-page.component.html',
  styleUrl: './golden-set-profile-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetProfilePageComponent {
  private readonly service = inject(CalibrationProfileService);

  /** Reactive query of the profile (raw free object; null when T07 has none, undefined while loading). */
  readonly profile = this.service.profileResource();

  /** Lines of the profile to show; empty when T07 has no profile. */
  readonly entries = computed<ProfileEntry[]>(() => toProfileEntries(this.profile.value()));

  /** What to tell the ADMIN when the profile query failed; null while it did not. */
  readonly failure = computed<CalibrationNotice | null>(() => {
    const error = this.profile.error();
    return error ? describeCalibrationError(error) : null;
  });

  /**
   * Reloads the profile after a failure.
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
}
