import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { trackingState } from '../../../data-access/submission-tracking.models';
import { ChallengeAttempt } from '../../data-access/attempt-feedback.models';

interface TimelineEntry {
  attempt: ChallengeAttempt;
  current: boolean;
  /** Only corrected attempts have a review to open. */
  reviewable: boolean;
  stateKey: string;
  score: string | null;
  date: string | null;
}

/**
 * Timeline of the student's attempts at the challenge. Moving to another corrected attempt is a
 * plain link, so the address bar always holds the attempt being read. It never marks which
 * attempt counts: Motor does not expose that.
 */
@Component({
  selector: 'app-attempt-timeline',
  imports: [NgTemplateOutlet, RouterLink, GenericBadge, TPipe],
  templateUrl: './attempt-timeline.component.html',
  styleUrl: './attempt-timeline.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptTimelineComponent {
  private readonly i18n = inject(I18nPort);

  readonly attempts = input.required<readonly ChallengeAttempt[]>();
  readonly currentId = input.required<string>();
  readonly challengeId = input.required<string>();

  readonly entries = computed<TimelineEntry[]>(() => {
    const locale = this.i18n.locale();
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    return this.attempts().map(attempt => {
      const reference = attempt.completedAt ?? attempt.startedAt;
      const parsed = reference ? new Date(reference) : null;
      return {
        attempt,
        current: attempt.attemptId === this.currentId(),
        reviewable: attempt.status === 'COMPLETED',
        stateKey: `submissionTracking.states.${trackingState({
          ...attempt,
          challengeId: this.challengeId(),
          courseId: '',
          studentId: '',
          submittedAt: null,
        })}`,
        score: attempt.effectiveScore === null ? null : number.format(attempt.effectiveScore),
        date: parsed && !Number.isNaN(parsed.getTime()) ? date.format(parsed) : null,
      };
    });
  });
}
