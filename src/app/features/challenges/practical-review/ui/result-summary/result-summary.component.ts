import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericStatusIcon } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nParams, I18nPort, TPipe } from '../../../../../core/i18n';

import { BreakdownRow, ResultBreakdown } from '../../data-access/attempt-feedback.rules';
import { MotorExperienceBreakdown } from '../../data-access/attempt-feedback.models';
import { breakdownRowName } from '../../data-access/breakdown-row-name';
import { breakdownColor } from '../result-breakdown/breakdown-colors';

/** Prefix of every text of the summary. */
const KEY = 'practicalReview.resultSummary';

/** Tells apart the summaries of the two tabs, which are both in the page. */
let nextSummaryId = 0;

type CheckStatus = 'pass' | 'fail' | 'pending' | 'off';

/** One reason of the verdict, in the fixed order of the summary. */
interface CheckView {
  readonly key: string;
  readonly status: CheckStatus;
  readonly label: string;
  readonly value: string | null;
  /** The reason that decided a failed verdict, set apart from the others. */
  readonly decisive: boolean;
}

/** One segment of the bar: what an evaluation added, in its own colour. */
interface SegmentView {
  readonly id: string;
  readonly width: number;
  readonly color: string;
  readonly pending: boolean;
  readonly failed: boolean;
  readonly title: string;
}

/** Tone of the glyph of each reason; the reason also says it in words. */
const STATUS_TONES: Readonly<Record<CheckStatus, 'success' | 'danger' | 'warning' | 'neutral'>> = {
  pass: 'success',
  fail: 'danger',
  pending: 'warning',
  off: 'neutral',
};

/**
 * Result of the attempt at a glance: the verdict in one sentence, the reasons behind it, the
 * challenge result and the experience earned, and a bar where each evaluation is a segment as
 * wide as the points it added, with the pass mark on it. Every number is the back's.
 */
@Component({
  selector: 'app-result-summary',
  imports: [GenericStatusIcon, TPipe],
  templateUrl: './result-summary.component.html',
  styleUrl: './result-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultSummaryComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

  readonly breakdown = input<ResultBreakdown | null>(null);
  /** Motor's academic verdict, `PASSED` or `FAILED`; null while it is not known. */
  readonly verdict = input<string | null>(null);
  /** Motor's result of the challenge; the breakdown total stands in when it is missing. */
  readonly score = input<number | null>(null);
  readonly maxScore = input<number | null>(null);
  readonly experience = input<number | null>(null);
  readonly maxExperience = input<number | null>(null);
  readonly coins = input<number | null>(null);
  readonly experienceBreakdown = input<MotorExperienceBreakdown | null>(null);
  readonly bonusLabels = computed(() => {
    this.i18n.lang();
    return (this.experienceBreakdown()?.modifiers ?? []).flatMap(modifier => {
      if (modifier.type === 'ITEM_XP_BOOST' && modifier.bonusXp === 0) {
        return [
          this.t('boostNoGain', {
            multiplier: this.regional.number(modifier.multiplier, '1.0-2'),
          }),
        ];
      }
      if (modifier.bonusXp === 0) return [];
      const delta = this.signedXp(modifier.bonusXp);
      if (modifier.type === 'AI_ADJUSTMENT') {
        return [
          this.t('aiAdjustment', {
            score: this.regional.number(modifier.aiUsageScore, '1.0-0'),
            delta,
          }),
        ];
      }
      if (modifier.type === 'CAP') return [this.t('capAdjustment', { delta })];
      return [
        this.t('boostBonus', {
          multiplier: this.regional.number(modifier.multiplier, '1.0-2'),
          delta,
        }),
      ];
    });
  });
  readonly baseExperienceLabel = computed(() => {
    this.i18n.lang();
    const baseRow = this.experienceBreakdown()?.rows.find(row => row.rowId === 'base');
    return baseRow
      ? this.t('baseExperience', {
          value: this.regional.number(baseRow.xpAwarded, '1.0-0'),
        })
      : null;
  });
  /** Only the verdict, the two numbers and the bar, for the summary tab; no reasons, no notes. */
  readonly compact = input(false);

  readonly verdictId = `result-summary-verdict-${nextSummaryId++}`;

  readonly passed = computed(() => this.verdict() === 'PASSED');
  readonly failed = computed(() => this.verdict() === 'FAILED');

  private readonly threshold = computed(() => this.breakdown()?.passingThreshold ?? null);

  /** Academic score on the bar's 0-100 scale, independent of the technical correction total. */
  private readonly academicScore = computed(() => {
    const score = this.score();
    if (score === null) return this.breakdown()?.total ?? null;
    const max = this.maxScore() ?? 100;
    return max > 0 ? (score * 100) / max : null;
  });

  readonly resultValue = computed(() => this.score() ?? this.breakdown()?.total ?? null);
  readonly resultText = computed(() => {
    const value = this.resultValue();
    return value === null ? null : this.regional.number(value, '1.0-1');
  });
  readonly scaleText = computed(() => this.regional.number(this.maxScore() ?? 100, '1.0-0'));

  readonly experienceText = computed(() => {
    const experience = this.experience();
    return experience === null ? null : this.regional.number(experience, '1.0-0');
  });
  readonly maxExperienceText = computed(() => {
    const max = this.maxExperience();
    return max === null ? null : this.regional.number(max, '1.0-0');
  });
  readonly coinsText = computed(() => {
    this.i18n.lang();
    const coins = this.coins();
    return coins === null || coins === 0
      ? null
      : this.t('coins', { value: this.regional.number(coins, '1.0-2') });
  });

  private readonly failingRows = computed(() =>
    (this.breakdown()?.rows ?? []).filter(row => row.belowMinimum),
  );

  readonly verdictText = computed(() => {
    this.i18n.lang();
    const threshold = this.threshold();
    const value = threshold === null ? '' : this.regional.number(threshold, '1.0-1');
    if (this.passed()) {
      return threshold === null
        ? this.t('verdict.passed')
        : this.t('verdict.passedOver', { value });
    }
    if (!this.failed()) return this.t('verdict.pending');
    const names = this.failingRows()
      .map(row => this.nameOf(row))
      .join(', ');
    if (names && threshold !== null && this.overThreshold()) {
      return this.t('verdict.failedMinimum', { value, names });
    }
    if (names) return this.t('verdict.failedMinimumOnly', { names });
    return threshold === null ? this.t('verdict.failed') : this.t('verdict.failedUnder', { value });
  });

  /** Reasons of the verdict: the pass mark, then every minimum, then what added nothing. */
  readonly checks = computed<CheckView[]>(() => {
    this.i18n.lang();
    const breakdown = this.breakdown();
    if (!breakdown) return [];
    const checks: CheckView[] = [];
    const threshold = breakdown.passingThreshold;
    const total = this.academicScore();
    if (threshold !== null && total !== null) {
      const over = this.overThreshold();
      const value = this.regional.number(threshold, '1.0-1');
      checks.push({
        key: 'threshold',
        status: over ? 'pass' : 'fail',
        label: this.t(breakdown.thresholdInclusive ? 'check.atLeast' : 'check.over', { value }),
        value: this.regional.number(total, '1.0-1'),
        decisive: !over,
      });
    }
    for (const row of breakdown.rows) {
      if (row.minimum !== null) {
        const status: CheckStatus = row.belowMinimum
          ? 'fail'
          : row.state === 'graded'
            ? 'pass'
            : 'pending';
        checks.push({
          key: `minimum-${row.id}`,
          status,
          label: this.t('check.minimum', {
            name: this.nameOf(row),
            value: this.regional.number(row.minimum, '1.0-1'),
          }),
          value:
            row.score === null
              ? this.t('check.pending')
              : this.t('check.percent', { value: this.regional.number(row.score, '1.0-1') }),
          decisive: row.belowMinimum,
        });
      }
      if (row.cappedByCorrectness) {
        checks.push({
          key: `capped-${row.id}`,
          status: 'off',
          label: this.t('check.capped', { name: this.nameOf(row) }),
          value: this.regional.number(0, '1.1-1'),
          decisive: false,
        });
      }
    }
    return checks;
  });

  readonly segments = computed<SegmentView[]>(() => {
    this.i18n.lang();
    return (this.breakdown()?.rows ?? []).flatMap((row, index): SegmentView[] => {
      const pending = row.state === 'pending' || row.state === 'pendingReview';
      const width = pending ? (row.weight ?? 0) : Math.max(0, row.contribution ?? 0);
      if (width <= 0) return [];
      const amount = pending
        ? this.t('segmentPending')
        : `+${this.regional.number(row.contribution ?? 0, '1.1-1')}`;
      return [
        {
          id: row.id,
          width,
          color: breakdownColor(index),
          pending,
          failed: row.belowMinimum,
          title: `${this.nameOf(row)}: ${amount}`,
        },
      ];
    });
  });

  readonly thresholdLabel = computed(() => {
    this.i18n.lang();
    const breakdown = this.breakdown();
    const threshold = this.threshold();
    if (threshold === null) return null;
    return this.t(breakdown?.thresholdInclusive ? 'marker.atLeast' : 'marker.over', {
      value: this.regional.number(threshold, '1.0-1'),
    });
  });

  readonly thresholdPosition = computed(() => Math.min(100, Math.max(0, this.threshold() ?? 0)));

  /** Under the bar, where the first evaluation under its minimum starts. */
  readonly gateFlag = computed(() => {
    this.i18n.lang();
    let offset = 0;
    for (const segment of this.segments()) {
      if (segment.failed) {
        const row = this.breakdown()?.rows.find(item => item.id === segment.id);
        return {
          left: Math.min(offset, 85),
          text: this.t('gateFlag', { name: row ? this.nameOf(row) : '' }),
        };
      }
      offset += segment.width;
    }
    return null;
  });

  readonly barLabel = computed(() => {
    this.i18n.lang();
    const parts = this.segments().map(segment => segment.title);
    const result = this.resultText();
    if (result !== null) parts.push(this.t('barTotal', { value: result }));
    const marker = this.thresholdLabel();
    if (marker) parts.push(marker);
    return parts.join('. ');
  });

  statusTone(status: CheckStatus): 'success' | 'danger' | 'warning' | 'neutral' {
    return STATUS_TONES[status];
  }

  private overThreshold(): boolean {
    const breakdown = this.breakdown();
    const threshold = breakdown?.passingThreshold ?? null;
    const total = this.academicScore();
    if (threshold === null || total === null) return false;
    return breakdown?.thresholdInclusive ? total >= threshold : total > threshold;
  }

  private nameOf(row: BreakdownRow): string {
    return breakdownRowName(row, dimension =>
      this.i18n.t(`practicalReview.dimension.${dimension}`),
    );
  }

  private t(key: string, params?: I18nParams): string {
    return this.i18n.t(`${KEY}.${key}`, params);
  }

  private signedXp(value: number): string {
    const formatted = this.regional.number(value, '1.0-0');
    return value > 0 ? `+${formatted}` : formatted;
  }
}
