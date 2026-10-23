import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';

/** Prefix of the verdict labels in the dictionaries. */
const VERDICT_KEYS = 'admin.calibration.runs.verdicts';

/**
 * Dictionary key of the label of each known verdict. Both the Backoffice facade vocabulary
 * (`APPROVED` / `DISAPPROVE`) and T07's calibration vocabulary (`PASSED` / `FAILED`, plus the
 * run states `QUEUED`, `RUNNING`, `CANCELLED` and `EXPIRED`) are mapped, plus `ERROR`, the page's
 * name for a FAILED run that did not get judged. A verdict the badge does not know still renders
 * its raw value with a neutral tone.
 */
const VERDICT_LABEL_KEY: Readonly<Record<string, string>> = {
  APPROVED: `${VERDICT_KEYS}.approved`,
  PASSED: `${VERDICT_KEYS}.approved`,
  DISAPPROVE: `${VERDICT_KEYS}.disapproved`,
  FAILED: `${VERDICT_KEYS}.disapproved`,
  ERROR: `${VERDICT_KEYS}.error`,
  PENDING: `${VERDICT_KEYS}.inProgress`,
  RUNNING: `${VERDICT_KEYS}.inProgress`,
  QUEUED: `${VERDICT_KEYS}.queued`,
  CANCELLED: `${VERDICT_KEYS}.cancelled`,
  EXPIRED: `${VERDICT_KEYS}.expired`,
};

/**
 * @param verdict a verdict or run state as the backend sends it
 * @returns the dictionary key of its label, or null when the badge does not know it (an own
 *   key only, so a name such as `toString` is not taken for a verdict)
 */
export function verdictLabelKey(verdict: string): string | null {
  return Object.hasOwn(VERDICT_LABEL_KEY, verdict) ? VERDICT_LABEL_KEY[verdict] : null;
}

/**
 * Presentational badge that renders a calibration verdict with a tone and a
 * translated label, mirroring the LLM status badge of the models slice.
 */
@Component({
  selector: 'app-calibration-verdict-badge',
  imports: [GenericBadge],
  template: `
    <generic-badge [tone]="tone()">{{ label() }}</generic-badge>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationVerdictBadgeComponent {
  /** Verdict to render; any string so an unmapped backend value still shows. */
  readonly verdict = input.required<string>();

  private readonly i18n = inject(I18nPort);

  /** Label of the verdict in the active language, falling back to the raw value. */
  readonly label = computed(() => {
    this.i18n.lang();
    const key = verdictLabelKey(this.verdict());
    return key ? this.i18n.t(key) : this.verdict();
  });

  /** Badge tone for the verdict, neutral when the value is unknown. */
  readonly tone = computed<'gold' | 'danger' | 'success' | 'neutral'>(() => {
    switch (this.verdict()) {
      case 'APPROVED':
      case 'PASSED':
        return 'success';
      case 'DISAPPROVE':
      case 'FAILED':
      case 'ERROR':
        return 'danger';
      case 'PENDING':
      case 'RUNNING':
      case 'QUEUED':
        return 'gold';
      default:
        return 'neutral';
    }
  });
}
