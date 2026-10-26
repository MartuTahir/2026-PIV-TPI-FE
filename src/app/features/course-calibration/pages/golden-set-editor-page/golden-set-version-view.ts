import { computed, Directive, inject, Signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import {
  caseDimensionKeys,
  GoldenSetCase,
  GoldenSetDetail,
  MAX_CASES,
  MIN_CASES,
  scoresComplete,
} from '../../data-access/calibration.models';
import { CalibrationResource } from '../../data-access/course-calibration-api';

/** How long a case excerpt is in the list. */
const EXCERPT_LENGTH = 120;

/**
 * The rules of a Golden Set version on screen, shared by the course editor and the institutional
 * one: its cases, whether each one has every reference score, and when the draft can take another
 * case or be published (3 to 5 complete cases). Each page says where the version comes from and
 * who may edit it.
 */
@Directive()
export abstract class GoldenSetVersionView {
  protected readonly i18n = inject(I18nPort);

  /** The version on screen. */
  abstract readonly detail: CalibrationResource<GoldenSetDetail>;
  /** Whether the draft can be changed now. */
  abstract readonly editable: Signal<boolean>;

  readonly minCases = MIN_CASES;
  readonly maxCases = MAX_CASES;

  /** Unknown (null) while loading or after a failed load: nothing is editable until it is known. */
  readonly state = computed(() => this.detail.value()?.state ?? null);
  readonly cases = computed(() => this.detail.value()?.cases ?? []);
  /** The dimensions every case needs a score for: a derived Golden Set uses its pack's keys. */
  readonly dimensionKeys = computed(() => caseDimensionKeys(this.detail.value()));
  readonly canAdd = computed(() => this.editable() && this.cases().length < MAX_CASES);
  readonly incomplete = computed(() => this.cases().filter(item => !this.isComplete(item)).length);
  readonly countOk = computed(
    () => this.cases().length >= MIN_CASES && this.cases().length <= MAX_CASES,
  );
  readonly canPublish = computed(
    () => this.editable() && this.countOk() && this.incomplete() === 0,
  );

  /** @returns the first student message of the case, shortened */
  excerptOf(item: GoldenSetCase): string {
    const message = item.transcript.find(entry => entry.role === 'STUDENT') ?? item.transcript[0];
    const text = message?.content.trim() ?? '';
    return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text;
  }

  isComplete(item: GoldenSetCase): boolean {
    return scoresComplete(item.reference_scores, this.dimensionKeys());
  }

  reload(): void {
    this.detail.reload();
  }

  /** @returns why the draft cannot be published yet, already readable; null when it can */
  protected publishBlocker(): string | null {
    if (this.canPublish()) {
      return null;
    }
    return this.i18n.t(
      this.countOk()
        ? 'courses.calibration.goldenSetEditor.errors.incompleteScores'
        : 'courses.calibration.goldenSetEditor.errors.caseCount',
      { min: MIN_CASES, max: MAX_CASES },
    );
  }
}
