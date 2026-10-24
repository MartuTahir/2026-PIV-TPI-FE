import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericDataItem,
  GenericDataList,
  GenericEmptyState,
  GenericPageLoading,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  CalibrationNotice,
  describeCalibrationError,
  isMissingProfile,
} from '../../../../data-access/calibration-facade';
import {
  ProfileEntry,
  profileLabelKeyOf,
  toProfileEntries,
} from '../../data-access/calibration-profile.models';
import { CalibrationProfileService } from '../../data-access/calibration-profile.service';
import { GOLDEN_SET_PROFILE_HELP_TOPICS } from '../../help-topics';

/**
 * Institutional calibration profile page (S12, HU06): the ADMIN reads the golden set
 * and the rubric of the base calibration, the one every platform model passes before
 * it can evaluate (ADR-018). Read only; llm-service owns the profile.
 */
@Component({
  selector: 'app-golden-set-profile-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericDataList,
    GenericEmptyState,
    GenericPageLoading,
    GenericTitle,
    HelpHintComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './golden-set-profile-page.component.html',
  styleUrl: './golden-set-profile-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetProfilePageComponent {
  private readonly service = inject(CalibrationProfileService);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);

  /** Governance and templates ask the ADMIN role in llm-service, not the calibration read code. */
  readonly canGovern = computed(() => this.permissions.can('governAiCalibration'));
  readonly canManageTemplates = computed(() => this.permissions.can('viewAiRubricTemplates'));

  /** Help of the heading of the page. */
  protected readonly help = GOLDEN_SET_PROFILE_HELP_TOPICS;

  /** Reactive query of the profile (raw free object; undefined while loading). */
  readonly profile = this.service.profileResource();

  /** Lines of the profile to show; empty while there is no profile. */
  readonly entries = computed<ProfileEntry[]>(() =>
    this.profile.error() ? [] : toProfileEntries(this.profile.value()),
  );

  /** The profile lines as label–value pairs, with each field named in the active language. */
  readonly profileItems = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    return this.entries().map(entry => ({ label: this.labelOf(entry.key), value: entry.value }));
  });

  /** What to tell the ADMIN when the profile query failed; null while it did not. */
  readonly failure = computed<CalibrationNotice | null>(() => {
    const error = this.profile.error();
    return error && !isMissingProfile(error)
      ? describeCalibrationError(error, this.i18n, 'load')
      : null;
  });

  /**
   * Reloads the profile after a failure.
   */
  reload(): void {
    this.profile.reload();
  }

  /**
   * Name of a profile field in the active language.
   *
   * @param key the field as T07 sends it.
   * @returns the name to show, or the field itself when it is not known.
   */
  labelOf(key: string): string {
    const labelKey = profileLabelKeyOf(key);
    return labelKey ? this.i18n.t(labelKey) : key;
  }
}
