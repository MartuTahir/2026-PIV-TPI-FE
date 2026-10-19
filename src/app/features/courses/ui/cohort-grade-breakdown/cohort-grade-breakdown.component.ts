import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericDisclosure,
  GenericEmptyState,
  GenericSkeleton,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  myAttemptAction,
  MyAttemptAction,
} from '../../../challenges/data-access/my-attempts.models';
import {
  CourseGradeAttempt,
  CourseGradeBreakdown,
  CourseGradeStatus,
  GradeCellState,
  GradebookColumn,
} from '../../data-access/cohort-grades.models';
import {
  formatGradeScore,
  gradeCellState,
  orderedBreakdown,
} from '../../data-access/cohort-grades.view';

/** Load state of the breakdown, decided by the page that owns the request. */
export type BreakdownLoadState = 'loading' | 'error' | 'ready';

const STATUS_TONE: Record<CourseGradeStatus, Tone> = {
  APPROVED: 'success',
  FAILED: 'danger',
  IN_PROGRESS: 'primary',
  NOT_STARTED: 'neutral',
};

const STATE_TONE: Record<GradeCellState, Tone> = {
  notStarted: 'neutral',
  inProgress: 'primary',
  pendingCorrection: 'gold',
  passed: 'success',
  failed: 'danger',
};

/** One attempt, already in words. */
interface AttemptView {
  id: string;
  title: string;
  facts: string[];
  counted: boolean;
  action: MyAttemptAction | null;
}

/** One challenge of the breakdown, already in words. */
interface ChallengeView {
  id: string;
  title: string;
  summary: string;
  tone: Tone;
  stateLabel: string;
  scoreLabel: string | null;
  /** Null when Motor does not know whether the challenge is mandatory. */
  kind: string | null;
  threshold: string | null;
  attempts: AttemptView[];
  practical: boolean;
}

/**
 * How a student's final grade is made: the course outcome, then one collapsible group per
 * challenge with the grade that counts and every attempt behind it (Motor decides which counts).
 */
@Component({
  selector: 'app-cohort-grade-breakdown',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericDisclosure,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
    RouterLink,
  ],
  templateUrl: './cohort-grade-breakdown.component.html',
  styleUrl: './cohort-grade-breakdown.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradeBreakdownComponent {
  private readonly i18n = inject(I18nPort);

  readonly state = input.required<BreakdownLoadState>();
  readonly breakdown = input<CourseGradeBreakdown | null>(null);
  /** Gradebook columns, to keep the challenges in roadmap order. */
  readonly columns = input<GradebookColumn[]>([]);
  readonly cohortId = input<string>();
  readonly studentView = input(false);
  readonly cards = input(false);
  readonly expandedChallengeId = input<string | null>(null);

  readonly retry = output<void>();

  protected readonly finalLabel = computed<string | null>(() => {
    const breakdown = this.breakdown();
    return breakdown ? formatGradeScore(breakdown.finalScore, this.i18n.locale()) : null;
  });

  protected readonly statusTone = computed<Tone>(() => {
    const breakdown = this.breakdown();
    return breakdown ? STATUS_TONE[breakdown.status] : 'neutral';
  });

  protected readonly policy = computed<string | null>(() => {
    this.i18n.lang();
    const breakdown = this.breakdown();
    return breakdown
      ? this.i18n.t('courses.grades.policy', {
          rule: this.i18n.t('courses.grades.rule.' + breakdown.rule),
          threshold: breakdown.approvalThreshold,
        })
      : null;
  });

  protected readonly challenges = computed<ChallengeView[]>(() => {
    this.i18n.lang();
    const breakdown = this.breakdown();
    if (!breakdown) {
      return [];
    }
    const locale = this.i18n.locale();
    return orderedBreakdown(breakdown, this.columns()).map(challenge => {
      const state = gradeCellState(challenge);
      const stateLabel = this.i18n.t('courses.grades.cell.' + state);
      const scoreLabel = formatGradeScore(challenge.countedScore, locale);
      return {
        id: challenge.challengeId,
        practical: challenge.contentType === 'PRACTICAL',
        title: challenge.title?.trim() ?? challenge.challengeId,
        summary: scoreLabel
          ? this.i18n.t('courses.grades.breakdown.summaryScore', {
              score: scoreLabel,
              state: stateLabel,
            })
          : stateLabel,
        tone: STATE_TONE[state],
        stateLabel,
        scoreLabel,
        kind:
          challenge.mandatory === null
            ? null
            : this.i18n.t(
                challenge.mandatory
                  ? 'courses.grades.breakdown.mandatory'
                  : 'courses.grades.breakdown.optional',
              ),
        threshold:
          challenge.approvalThreshold === null
            ? null
            : this.i18n.t('courses.grades.breakdown.threshold', {
                threshold: challenge.approvalThreshold,
              }),
        attempts: challenge.attempts.map(attempt => ({
          ...this.attemptView(attempt, attempt.attemptId === challenge.countedAttemptId, locale),
          action: myAttemptAction({
            challengeId: challenge.challengeId,
            type: challenge.contentType,
            detail: attempt,
          }),
        })),
      };
    });
  });

  private attemptView(attempt: CourseGradeAttempt, counted: boolean, locale: string): AttemptView {
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t('courses.grades.breakdown.' + key, params);
    const facts = [
      t('category.' + (attempt.category ?? 'NORMAL')),
      attempt.closureReason
        ? t('closure.' + attempt.closureReason)
        : t('attemptStatus.' + attempt.status),
    ];
    const score = formatGradeScore(attempt.score, locale);
    if (score) {
      facts.push(t('score', { score }));
    }
    if (attempt.verdict) {
      facts.push(t('verdict.' + attempt.verdict));
    }
    const submitted = attempt.submittedAt ? new Date(attempt.submittedAt) : null;
    if (submitted && !Number.isNaN(submitted.getTime())) {
      const date = new Intl.DateTimeFormat(locale, {
        dateStyle: 'short',
        timeStyle: 'short',
        hourCycle: 'h23',
      }).format(submitted);
      facts.push(t('submittedAt', { date }));
    }
    if (attempt.late) {
      facts.push(t('late'));
    }
    return {
      id: attempt.attemptId,
      title:
        attempt.attemptNumber === null
          ? t('attemptOther')
          : t('attempt', { number: attempt.attemptNumber }),
      facts,
      counted,
      action: null,
    };
  }
}
