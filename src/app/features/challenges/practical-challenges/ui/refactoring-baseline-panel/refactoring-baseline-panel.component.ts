import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericCallout, GenericDataList, GenericText, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  RefactoringBaseline,
  RefactoringMetrics,
  RefactoringPreview,
} from '../../data-access/challenge-authoring.models';
import {
  RefactoringMetricsComparison,
  refactoringMetricsComparison,
} from '../../data-access/refactoring-baseline-notice';

interface MetricItem {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

interface TestOutcome {
  readonly failing: readonly string[];
  readonly passing: readonly string[];
}

const LABEL_KEYS: Readonly<Record<keyof RefactoringMetrics, string>> = {
  complexityScore: 'practicalAuthoringV2.refactoringBaseline.metrics.complexityScore',
  styleScore: 'practicalAuthoringV2.refactoringBaseline.metrics.styleScore',
  cyclomaticComplexity: 'practicalAuthoringV2.refactoringBaseline.metrics.cyclomaticComplexity',
  maxNestingDepth: 'practicalAuthoringV2.refactoringBaseline.metrics.maxNestingDepth',
  complexityIssueCount: 'practicalAuthoringV2.refactoringBaseline.metrics.complexityIssueCount',
  styleIssueCount: 'practicalAuthoringV2.refactoringBaseline.metrics.styleIssueCount',
};

const KEY = 'practicalAuthoringV2.refactoringBaseline';

/**
 * Details of a refactoring challenge's validation: the draft against the frozen baseline, the
 * missing required files and the test outcomes. The page owns the actions, status and polling; this
 * component only presents the data.
 */
@Component({
  selector: 'app-refactoring-baseline-panel',
  imports: [GenericCallout, GenericDataList, GenericText, GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="refactoring-details" data-testid="refactoring-baseline">
      @if (missingFiles().length) {
        <generic-callout
          tone="warning"
          [title]="'practicalAuthoringV2.refactoringBaseline.missingTitle' | t"
          data-testid="refactoring-missing"
        >
          <p>{{ 'practicalAuthoringV2.refactoringBaseline.missingBody' | t }}</p>
          <ul class="file-list">
            @for (path of missingFiles(); track path) {
              <li>
                <code>{{ path }}</code>
              </li>
            }
          </ul>
        </generic-callout>
      }
      @if (stale()) {
        <generic-callout
          tone="info"
          [title]="'practicalAuthoringV2.refactoringBaseline.staleTitle' | t"
          data-testid="refactoring-preview-stale"
        >
          <p>{{ 'practicalAuthoringV2.refactoringBaseline.staleBody' | t }}</p>
        </generic-callout>
      }
      @if (comparison().hasMetrics) {
        <section class="metrics-section" aria-labelledby="refactoring-metrics-title">
          <generic-title [level]="3" id="refactoring-metrics-title">
            {{ 'practicalAuthoringV2.refactoringBaseline.metricsTitle' | t }}
          </generic-title>
          <div class="metrics-grid">
            <section class="metrics-column" aria-labelledby="refactoring-baseline-metrics">
              <h4 id="refactoring-baseline-metrics" class="metrics-column-title">
                {{ 'practicalAuthoringV2.refactoringBaseline.baselineMetrics' | t }}
              </h4>
              <generic-data-list
                [items]="baselineItems()"
                [columns]="1"
                data-testid="refactoring-baseline-metrics"
              />
            </section>
            <section class="metrics-column" aria-labelledby="refactoring-draft-metrics">
              <h4 id="refactoring-draft-metrics" class="metrics-column-title">
                {{ 'practicalAuthoringV2.refactoringBaseline.draftMetrics' | t }}
              </h4>
              <generic-data-list
                [items]="draftItems()"
                [columns]="1"
                data-testid="refactoring-draft-metrics"
              />
            </section>
            <section class="metrics-column" aria-labelledby="refactoring-delta-metrics">
              <h4 id="refactoring-delta-metrics" class="metrics-column-title">
                {{ 'practicalAuthoringV2.refactoringBaseline.deltaMetrics' | t }}
              </h4>
              <generic-data-list
                [items]="deltaItems()"
                [columns]="1"
                data-testid="refactoring-delta-metrics"
              />
            </section>
          </div>
        </section>
      } @else {
        <generic-text size="sm" [muted]="true" data-testid="refactoring-metrics-empty">
          {{ 'practicalAuthoringV2.refactoringBaseline.metricsEmpty' | t }}
        </generic-text>
      }

      @if (baselineTests(); as tests) {
        <section class="tests-section" aria-labelledby="refactoring-baseline-tests">
          <generic-title [level]="3" id="refactoring-baseline-tests">
            {{ 'practicalAuthoringV2.refactoringBaseline.testsBaselineTitle' | t }}
          </generic-title>
          <h4 class="tests-subtitle">
            {{ 'practicalAuthoringV2.refactoringBaseline.testsFailing' | t }}
          </h4>
          @if (tests.failing.length) {
            <ul class="tests-list" data-testid="refactoring-baseline-failing">
              @for (test of tests.failing; track test) {
                <li>
                  <code>{{ test }}</code>
                </li>
              }
            </ul>
          } @else {
            <generic-text size="sm" [muted]="true">
              {{ 'practicalAuthoringV2.refactoringBaseline.testsNone' | t }}
            </generic-text>
          }
          <h4 class="tests-subtitle">
            {{ 'practicalAuthoringV2.refactoringBaseline.testsPassing' | t }}
          </h4>
          @if (tests.passing.length) {
            <ul class="tests-list" data-testid="refactoring-baseline-passing">
              @for (test of tests.passing; track test) {
                <li>
                  <code>{{ test }}</code>
                </li>
              }
            </ul>
          } @else {
            <generic-text size="sm" [muted]="true">
              {{ 'practicalAuthoringV2.refactoringBaseline.testsNone' | t }}
            </generic-text>
          }
        </section>
      }

      @if (previewTests(); as tests) {
        <section class="tests-section" aria-labelledby="refactoring-preview-tests">
          <generic-title [level]="3" id="refactoring-preview-tests">
            {{ 'practicalAuthoringV2.refactoringBaseline.testsPreviewTitle' | t }}
          </generic-title>
          <h4 class="tests-subtitle">
            {{ 'practicalAuthoringV2.refactoringBaseline.testsFailing' | t }}
          </h4>
          @if (tests.failing.length) {
            <ul class="tests-list" data-testid="refactoring-preview-failing">
              @for (test of tests.failing; track test) {
                <li>
                  <code>{{ test }}</code>
                </li>
              }
            </ul>
          } @else {
            <generic-text size="sm" [muted]="true">
              {{ 'practicalAuthoringV2.refactoringBaseline.testsNone' | t }}
            </generic-text>
          }
          <h4 class="tests-subtitle">
            {{ 'practicalAuthoringV2.refactoringBaseline.testsPassing' | t }}
          </h4>
          @if (tests.passing.length) {
            <ul class="tests-list" data-testid="refactoring-preview-passing">
              @for (test of tests.passing; track test) {
                <li>
                  <code>{{ test }}</code>
                </li>
              }
            </ul>
          } @else {
            <generic-text size="sm" [muted]="true">
              {{ 'practicalAuthoringV2.refactoringBaseline.testsNone' | t }}
            </generic-text>
          }
        </section>
      }
    </section>
  `,
  styleUrl: './refactoring-baseline-panel.component.css',
})
export class RefactoringBaselinePanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly baseline = input<RefactoringBaseline | null>(null);
  readonly preview = input<RefactoringPreview | null>(null);
  readonly missingFiles = input<readonly string[]>([]);
  readonly stale = input(false);

  readonly comparison = computed<RefactoringMetricsComparison>(() =>
    refactoringMetricsComparison(this.baseline(), this.preview()),
  );
  readonly baselineTests = computed<TestOutcome | null>(() => {
    const baseline = this.baseline();
    return baseline && (baseline.status === 'READY' || baseline.status === 'INVALID')
      ? { failing: baseline.failingTests, passing: baseline.passingTests }
      : null;
  });

  readonly previewTests = computed<TestOutcome | null>(() => {
    const preview = this.preview();
    return preview && (preview.status === 'READY' || preview.status === 'INVALID')
      ? { failing: preview.failingTests, passing: preview.passingTests }
      : null;
  });
  readonly baselineItems = computed<MetricItem[]>(() => {
    this.i18n.lang();
    const comparison = this.comparison();
    return comparison.rows.map(row => ({
      key: `baseline-${row.key}`,
      label: this.i18n.t(LABEL_KEYS[row.key]),
      value: this.formatMetric(row.baseline),
    }));
  });

  readonly draftItems = computed<MetricItem[]>(() => {
    this.i18n.lang();
    const comparison = this.comparison();
    return comparison.rows.map(row => ({
      key: `draft-${row.key}`,
      label: this.i18n.t(LABEL_KEYS[row.key]),
      value: this.formatMetric(row.draft),
    }));
  });

  readonly deltaItems = computed<MetricItem[]>(() => {
    this.i18n.lang();
    const comparison = this.comparison();
    return [
      {
        key: 'complexity-improvement',
        label: this.i18n.t(`${KEY}.metrics.complexityImprovement`),
        value: this.formatDelta(
          comparison.complexityImprovementPct,
          comparison.minComplexityImprovementPct,
          comparison.complexityImprovementMet,
          `${KEY}.metrics.minimum`,
        ),
      },
      {
        key: 'style-regression',
        label: this.i18n.t(`${KEY}.metrics.styleRegression`),
        value: this.formatDelta(
          comparison.styleRegressionPct,
          comparison.maxStyleRegressionPct,
          comparison.styleRegressionMet,
          `${KEY}.metrics.maximum`,
        ),
      },
    ];
  });

  private formatMetric(value: number | null): string {
    if (value === null) return this.i18n.t(`${KEY}.metrics.unavailable`);
    return this.formatDecimal(value, Number.isInteger(value) ? 0 : 1);
  }

  private formatDelta(
    value: number | null,
    threshold: number | null,
    met: boolean | null,
    thresholdLabel: string,
  ): string {
    if (value === null) return this.i18n.t(`${KEY}.metrics.unavailable`);
    const percentage = `${this.formatDecimal(value, 2)} %`;
    if (threshold === null || met === null) return percentage;
    const comparison = this.i18n.t(thresholdLabel, {
      value: this.formatDecimal(threshold, Number.isInteger(threshold) ? 0 : 2),
    });
    const verdict = this.i18n.t(met ? `${KEY}.metrics.met` : `${KEY}.metrics.notMet`);
    return `${percentage} (${comparison}) — ${verdict}`;
  }

  private formatDecimal(value: number, digits: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  }
}
