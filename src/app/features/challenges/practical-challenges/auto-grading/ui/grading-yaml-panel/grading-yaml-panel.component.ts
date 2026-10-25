import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { MonacoDiffEditorComponent } from '../../../ui/monaco/monaco-diff-editor.component';
import { summarizeGradingYamlDiff } from '../../data-access/grading-diff.util';

/**
 * Counter behind the unique ids of the section headings, so several panels never
 * share an id and each `aria-labelledby` points at its own title.
 */
let nextPanelId = 0;

export interface CardErrorSummary {
  readonly name: string;
  readonly error: string;
}

export interface TargetChangeSummary {
  readonly from: string;
  readonly to: string;
}

/**
 * Presentational content of the "Ver YAML y cambios" side panel (HU-9.3-T3 & E6).
 *
 * Shows:
 * 1. State banner with callout according to validation and save readiness.
 * 2. Visual diff of `tests/grading.yml` against the committed version, line summary,
 *    and execution target changes notice.
 * 3. Compiled YAML of this version (`tests/grading.yml` and `tests/grading.retired.json`).
 */
@Component({
  selector: 'app-grading-yaml-panel',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericSpinner,
    GenericText,
    GenericTitle,
    MonacoDiffEditorComponent,
    TPipe,
  ],
  templateUrl: './grading-yaml-panel.component.html',
  styleUrl: './grading-yaml-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingYamlPanelComponent {
  /** Compiled YAML of the working copy, as it would be sent to the Sandbox. */
  readonly compiledYaml = input.required<string>();

  /**
   * `tests/grading.yml` already committed in the branch, or null when the file does not
   * exist yet. The comparison is only offered when it is present.
   */
  readonly publishedYaml = input<string | null>(null);

  /** Number of test cards currently configured. */
  readonly cardsCount = input<number>(0);

  /** Total points assigned across all cards. Must equal 100 to save. */
  readonly pointsTotal = input<number>(100);

  /** Card validation errors to show in the blocked banner. */
  readonly cardErrors = input<readonly CardErrorSummary[]>([]);

  /** Execution target change, if modified compared to the saved target. */
  readonly targetChange = input<TargetChangeSummary | null>(null);

  /** Logical deleted card ids reserved and never reused. */
  readonly retiredIds = input<readonly string[]>([]);

  /** Previously published retired json string, if any. */
  readonly publishedRetiredJson = input<string | null>(null);

  /** Emitted when the user clicks "Revisar" in the error banner. */
  readonly review = output<void>();

  /** Id of the "compiled YAML" heading, unique per panel instance. */
  readonly yamlTitleId = `grading-yaml-panel-${nextPanelId}-yaml-title`;

  /** Id of the "changes" heading, unique per panel instance. */
  readonly diffTitleId = `grading-yaml-panel-${nextPanelId++}-diff-title`;

  /** Formatted JSON representation of retired test identifiers. */
  readonly retiredJson = computed(() =>
    JSON.stringify(
      {
        retired: this.retiredIds().map(id => ({ id })),
      },
      null,
      2,
    ),
  );

  /** Whether a published version exists, so the panel explains the difference. */
  readonly hasPublishedVersion = computed(() => this.publishedYaml() !== null);

  /** Added and removed line counts shown as text next to the comparison. */
  readonly lineSummary = computed(() =>
    summarizeGradingYamlDiff(this.publishedYaml(), this.compiledYaml()),
  );

  /** Whether there are differences between working copy and published version. */
  readonly hasYamlChanges = computed(() => {
    if (!this.hasPublishedVersion()) {
      return true;
    }
    return !this.lineSummary().identical;
  });

  /** Whether the execution target has changed. */
  readonly targetChanged = computed(() => this.targetChange() !== null);

  /** Whether retired tests have changed compared to the published state. */
  readonly retiredChanged = computed(() => {
    if (this.retiredIds().length === 0 && !this.publishedRetiredJson()) {
      return false;
    }
    const defaultJson = JSON.stringify({ retired: [] }, null, 2);
    return this.retiredJson() !== (this.publishedRetiredJson() ?? defaultJson);
  });

  /** Whether any change exists across YAML, target, or retired files. */
  readonly hasAnyChange = computed(
    () => this.hasYamlChanges() || this.targetChanged() || this.retiredChanged(),
  );

  /** State banner category driving tone and message. */
  readonly bannerState = computed<
    'danger' | 'warning-no-tests' | 'warning-points' | 'info' | 'success'
  >(() => {
    if (this.cardErrors().length > 0) {
      return 'danger';
    }
    if (this.cardsCount() === 0) {
      return 'warning-no-tests';
    }
    if (this.pointsTotal() !== 100) {
      return 'warning-points';
    }
    if (!this.hasAnyChange()) {
      return 'info';
    }
    return 'success';
  });

  /** Up to 5 card errors displayed directly in the banner. */
  readonly displayedErrors = computed(() => this.cardErrors().slice(0, 5));

  /** Remaining error count if more than 5 cards have errors. */
  readonly remainingErrorsCount = computed(() => Math.max(0, this.cardErrors().length - 5));
}
