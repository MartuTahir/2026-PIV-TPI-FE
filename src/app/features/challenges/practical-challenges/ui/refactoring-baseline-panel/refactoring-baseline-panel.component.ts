import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDataList,
  GenericDisclosure,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  RefactoringBaseline,
  RefactoringMetrics,
  RefactoringPreview,
} from '../../data-access/challenge-authoring.models';
import {
  RefactoringMetricsComparison,
  RefactoringRunStatusView,
  refactoringMetricsComparison,
  refactoringPreviewStatus,
  refactoringRunStatus,
} from '../../data-access/refactoring-baseline-notice';

interface MetricItem {
  readonly key: string;
  readonly label: string;
  readonly value: string;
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
 * Authoring panel of a refactoring challenge: the saved baseline and its reason, the draft preview,
 * the frozen/draft/delta metrics and the policy thresholds. It is presentational; the page owns the
 * polling and requests the runs.
 */
@Component({
  selector: 'app-refactoring-baseline-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDataList,
    GenericDisclosure,
    GenericSpinner,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="refactoring-panel"
      aria-labelledby="refactoring-baseline-title"
      data-testid="refactoring-baseline"
    >
      <header class="panel-heading">
        <div class="panel-title">
          <h2 id="refactoring-baseline-title">
            {{ 'practicalAuthoringV2.refactoringBaseline.panelTitle' | t }}
          </h2>
          <p class="hint">{{ 'practicalAuthoringV2.refactoringBaseline.hint' | t }}</p>
        </div>
        <div class="panel-actions">
          <generic-badge
            [tone]="runStatus().tone"
            [appearance]="runStatus().appearance"
            data-testid="refactoring-run-status"
          >
            {{
              'practicalAuthoringV2.refactoringBaseline.savedStatus'
                | t: { status: (runStatus().labelKey | t) }
            }}
          </generic-badge>
          @if (previewStatus(); as status) {
            <generic-badge
              [tone]="status.tone"
              [appearance]="status.appearance"
              data-testid="refactoring-preview-status"
            >
              {{
                'practicalAuthoringV2.refactoringBaseline.previewStatus'
                  | t: { status: (status.labelKey | t) }
              }}
            </generic-badge>
          }
          <button
            genericButton
            type="button"
            class="preview-draft"
            variant="secondary"
            size="sm"
            aria-describedby="refactoring-preview-hint"
            [disabled]="!canPreview() || busy() || notRun() || baselinePending()"
            (click)="previewRequested.emit()"
          >
            {{
              (busy()
                ? 'practicalAuthoringV2.refactoringBaseline.previewRunning'
                : 'practicalAuthoringV2.refactoringBaseline.preview'
              ) | t
            }}
          </button>
          @if (canRetry()) {
            <generic-button
              variant="ghost"
              size="sm"
              [disabled]="busy()"
              (click)="retryRequested.emit()"
            >
              {{ 'practicalAuthoringV2.refactoringBaseline.retryStored' | t }}
            </generic-button>
          }
        </div>
      </header>
      <p id="refactoring-preview-hint" class="hint">
        {{ 'practicalAuthoringV2.refactoringBaseline.previewHint' | t }}
      </p>
      @if (previewPending()) {
        <p class="pending" aria-live="polite">
          <generic-spinner
            [label]="'practicalAuthoringV2.refactoringBaseline.previewRunning' | t"
          />
          {{ 'practicalAuthoringV2.refactoringBaseline.previewRunning' | t }}
        </p>
      }
      @if (reason(); as reason) {
        <generic-callout
          tone="warning"
          [title]="'practicalAuthoringV2.refactoringBaseline.reasonTitle' | t"
        >
          <p>{{ reason }}</p>
        </generic-callout>
      }
      @if (comparison().hasMetrics) {
        <generic-disclosure
          class="metrics"
          data-testid="refactoring-metrics"
          [title]="'practicalAuthoringV2.refactoringBaseline.metricsTitle' | t"
          [open]="true"
        >
          <div class="metrics-grid">
            <section class="metrics-column" aria-labelledby="refactoring-baseline-metrics">
              <h3 id="refactoring-baseline-metrics">
                {{ 'practicalAuthoringV2.refactoringBaseline.baselineMetrics' | t }}
              </h3>
              <generic-data-list
                [items]="baselineItems()"
                [columns]="1"
                data-testid="refactoring-baseline-metrics"
              />
            </section>
            <section class="metrics-column" aria-labelledby="refactoring-draft-metrics">
              <h3 id="refactoring-draft-metrics">
                {{ 'practicalAuthoringV2.refactoringBaseline.draftMetrics' | t }}
              </h3>
              <generic-data-list
                [items]="draftItems()"
                [columns]="1"
                data-testid="refactoring-draft-metrics"
              />
            </section>
            <section class="metrics-column" aria-labelledby="refactoring-delta-metrics">
              <h3 id="refactoring-delta-metrics">
                {{ 'practicalAuthoringV2.refactoringBaseline.deltaMetrics' | t }}
              </h3>
              <generic-data-list
                [items]="deltaItems()"
                [columns]="1"
                data-testid="refactoring-delta-metrics"
              />
            </section>
          </div>
          @if (testsSummary(); as summary) {
            <p class="tests" data-testid="refactoring-tests-summary">{{ summary }}</p>
          }
        </generic-disclosure>
      } @else {
        <p class="hint" data-testid="refactoring-metrics-empty">
          {{ 'practicalAuthoringV2.refactoringBaseline.metricsEmpty' | t }}
        </p>
      }
    </section>
  `,
  styleUrl: './refactoring-baseline-panel.component.css',
})
export class RefactoringBaselinePanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly baseline = input<RefactoringBaseline | null>(null);
  readonly preview = input<RefactoringPreview | null>(null);
  readonly notRun = input(false);
  readonly loadFailed = input(false);
  readonly awaitingRun = input(false);
  readonly previewLoadFailed = input(false);
  readonly canPreview = input(false);
  readonly busy = input(false);

  readonly previewRequested = output<void>();
  readonly retryRequested = output<void>();

  readonly comparison = computed<RefactoringMetricsComparison>(() =>
    refactoringMetricsComparison(this.baseline(), this.preview()),
  );

  readonly runStatus = computed<RefactoringRunStatusView>(() =>
    refactoringRunStatus(this.baseline(), this.notRun(), this.loadFailed(), this.awaitingRun()),
  );

  readonly previewStatus = computed(() =>
    refactoringPreviewStatus(this.preview(), this.previewLoadFailed()),
  );

  readonly previewPending = computed(() => this.preview()?.status === 'PENDING');

  /** A starter validation is still running, so the draft preview waits like in bug fixing. */
  readonly baselinePending = computed(
    () => this.awaitingRun() || this.baseline()?.status === 'PENDING',
  );

  readonly canRetry = computed(() => this.baseline()?.status === 'FAILED' || this.loadFailed());

  readonly reason = computed(() => this.baseline()?.reason ?? this.preview()?.reason ?? null);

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

  readonly testsSummary = computed(() => {
    this.i18n.lang();
    const preview = this.preview();
    if (!preview || (preview.status !== 'READY' && preview.status !== 'INVALID')) return null;
    return this.i18n.t(`${KEY}.metrics.tests`, {
      passing: preview.passingTests.length,
      failing: preview.failingTests.length,
    });
  });

  private formatMetric(value: number | null): string {
    if (value === null) return this.i18n.t(`${KEY}.metrics.unavailable`);
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }

  private formatDelta(
    value: number | null,
    threshold: number | null,
    met: boolean | null,
    thresholdLabel: string,
  ): string {
    if (value === null) return this.i18n.t(`${KEY}.metrics.unavailable`);
    const percentage = `${value.toFixed(2)} %`;
    if (threshold === null || met === null) return percentage;
    const comparison = this.i18n.t(thresholdLabel, { value: threshold });
    const verdict = this.i18n.t(met ? `${KEY}.metrics.met` : `${KEY}.metrics.notMet`);
    return `${percentage} (${comparison}) — ${verdict}`;
  }
}
