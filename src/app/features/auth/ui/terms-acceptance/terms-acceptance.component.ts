import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import { GenericCallout, GenericCheckbox, GenericDisclosure, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { Role } from '../../../../core/models/auth.model';
import { TermsService } from '../../data-access/terms.service';

/**
 * Shared terms-of-service widget: change summary first, the full per-role text
 * behind a disclosure, and an optional acceptance checkbox (DEC-T02/T09/T16).
 *
 * Replaces the checkbox+expandable-text block duplicated in the three
 * registration forms and the profile's current-terms row; also used, without
 * its checkbox, as the read-only display inside the mandatory gate (F3).
 */
@Component({
  selector: 'app-terms-acceptance',
  standalone: true,
  imports: [GenericCallout, GenericCheckbox, GenericDisclosure, GenericSpinner, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './terms-acceptance.component.html',
  styleUrl: './terms-acceptance.component.css',
})
export class TermsAcceptanceComponent {
  private readonly i18n = inject(I18nPort);
  private readonly termsService = inject(TermsService);

  /** Which role's section to show (own role on re-acceptance, chosen tab on registration). */
  readonly role = input.required<Role>();
  /** Hidden for the read-only display inside the mandatory gate (F3), which has its own actions. */
  readonly showCheckbox = input(true);
  readonly checked = model(false);
  readonly error = input('');
  /** Emits the loaded version's `versionCode`, or null while it is unknown/unavailable. */
  readonly versionResolved = output<string | null>();
  /**
   * Focus left the checkbox - lets the host form mark its control as touched, so the
   * "required" error shows on blur instead of only after submit. Scoped to the checkbox
   * rather than the whole widget: tabbing through the full-text disclosure isn't a visit.
   */
  readonly checkboxBlur = output<void>();

  protected readonly expanded = signal(false);
  protected readonly termsResource = this.termsService.currentTermsResource();

  protected readonly sectionText = computed(
    () => this.termsResource.value()?.sections[this.role()],
  );

  protected readonly disclosureTitle = computed(() => {
    this.i18n.lang();
    const versionCode = this.termsResource.value()?.versionCode;
    return versionCode
      ? this.i18n.t('termsAcceptance.viewFullWithVersion', { version: versionCode })
      : this.i18n.t('termsAcceptance.viewFull');
  });

  constructor() {
    effect(() => this.versionResolved.emit(this.termsResource.value()?.versionCode ?? null));
  }
}
