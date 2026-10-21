import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCallout, GenericTitle } from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../../core/i18n';

import { FeedbackItem, FeedbackSeverity } from '../../data-access/attempt-feedback.models';
import { FindingGroup } from '../../data-access/attempt-feedback.rules';

interface FindingView {
  key: string;
  text: string;
  location: string | null;
}

interface BucketView {
  severity: FeedbackSeverity;
  tone: 'danger' | 'gold' | 'primary';
  findings: FindingView[];
}

interface GroupView {
  dimension: string;
  total: number;
  buckets: BucketView[];
}

const TONES: Readonly<Record<FeedbackSeverity, BucketView['tone']>> = {
  ERROR: 'danger',
  WARNING: 'gold',
  INFO: 'primary',
};

/** Prefix of the dictionary entries of the stable finding codes. */
const CODE_KEY_PREFIX = 'practicalReview.findingCodes.';

/**
 * Findings grouped by dimension and severity. A finding that carries a stable `code` is written
 * from that code and its `params`; one without a code shows the message the back sent, which for
 * legacy findings may be in another language and is shown as stored. It never branches on text.
 */
@Component({
  selector: 'app-findings-list',
  imports: [GenericBadge, GenericCallout, GenericTitle, TPipe],
  templateUrl: './findings-list.component.html',
  styleUrl: './findings-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FindingsListComponent {
  private readonly i18n = inject(I18nPort);

  readonly groups = input.required<readonly FindingGroup[]>();

  /** A lone passing-test result is a summary, not a hierarchy of findings. */
  readonly successSummary = computed(() => {
    this.i18n.lang();
    const items = this.groups().flatMap(group =>
      group.buckets.flatMap(bucket =>
        bucket.items.map(item => ({ item, severity: bucket.severity })),
      ),
    );
    const finding = items[0];
    return items.length === 1 &&
      finding.severity === 'INFO' &&
      finding.item.code === 'PRACTICAL_FEEDBACK_ALL_CASES_PASSED'
      ? this.textOf(finding.item)
      : null;
  });

  readonly views = computed<GroupView[]>(() => {
    this.i18n.lang();
    return this.groups().map(group => ({
      dimension: group.dimension,
      total: group.total,
      buckets: group.buckets.map(bucket => ({
        severity: bucket.severity,
        tone: TONES[bucket.severity],
        findings: bucket.items.map((item, index) => ({
          key: `${group.dimension}-${bucket.severity}-${index}`,
          text: this.textOf(item),
          location: this.locationOf(item),
        })),
      })),
    }));
  });

  private textOf(item: FeedbackItem): string {
    if (item.code === 'PRACTICAL_FEEDBACK_ALL_CASES_PASSED' && item.params?.['total'] === 1) {
      return this.i18n.t('practicalReview.findings.singleCasePassed');
    }
    const key = item.code ? `${CODE_KEY_PREFIX}${item.code}` : null;
    if (key && this.i18n.has(key)) return this.i18n.t(key, this.paramsOf(item));
    const message = item.message?.trim();
    if (message) return message;
    return this.i18n.t('practicalReview.findings.noText');
  }

  private paramsOf(item: FeedbackItem): I18nParams {
    return Object.fromEntries(
      Object.entries(item.params ?? {}).map(([name, value]) => [
        name,
        typeof value === 'number' ? value : String(value),
      ]),
    );
  }

  private locationOf(item: FeedbackItem): string | null {
    const parts: string[] = [];
    if (item.file) parts.push(item.file);
    if (item.method) parts.push(`${item.method}()`);
    if (item.line !== null && item.line !== undefined) {
      parts.push(this.i18n.t('practicalReview.findings.line', { line: item.line }));
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  }
}
