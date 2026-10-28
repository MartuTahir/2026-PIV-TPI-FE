import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ChallengeDescriptionComponent } from '../../../challenges/ui/challenge-description/challenge-description.component';
import { AttemptNodeType } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.models';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { LIVES_POLICIES, LivesPolicy } from '../../../roadmap/data-access/roadmap/roadmap.models';
import { ChallengeIntroService } from '../../data-access/challenge-intro.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

/** Attempt statuses that are still running, so the student resumes instead of starting over. */
const RUNNING_STATUSES = new Set(['PROVISIONING', 'STARTED', 'SUBMITTED', 'EVALUATING']);

/** One fact of the rules card, already in words. */
interface IntroFact {
  key: string;
  label: string;
  value: string;
}

/**
 * Intermediate screen between the roadmap node and the attempt (row 83 of the pending tasks): the
 * student reads the statement the professor wrote in HTML and the rules of the attempt, and only
 * then decides to start it.
 */
@Component({
  selector: 'app-challenge-intro-page',
  imports: [
    PageComponent,
    ChallengeDescriptionComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './challenge-intro-page.component.html',
  styleUrl: './challenge-intro-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeIntroPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly attempts = inject(ChallengeAttemptService);

  /** Route parameter. */
  readonly challengeId = input<string>();
  /** Query parameters the roadmap node sends, needed to open the attempt like the node did. */
  readonly nodeId = input<string>();
  readonly nodeType = input<string>();
  readonly sectionId = input<string>();
  readonly livesPolicy = input<string>();

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly intro = inject(ChallengeIntroService).intro(this.cohortId, this.challengeId);
  /** The student's own history, read only for the attempts used in this challenge. */
  private readonly history = inject(CohortGradesService).ownBreakdown(this.cohortId);

  readonly data = computed(() => (this.intro.hasValue() ? (this.intro.value() ?? null) : null));

  readonly state = computed<'loading' | 'error' | 'ready'>(() => {
    if (this.intro.error()) return 'error';
    return this.data() ? 'ready' : 'loading';
  });

  /** 404: the challenge is not published (or no longer exists), unlike a failed read. */
  readonly missing = computed(() => {
    const error = this.intro.error() as { status?: number } | undefined;
    return error?.status === 404;
  });

  /** Way back to the course page the student came from. */
  readonly backLink = computed(() => {
    const cohort = this.cohortId();
    return cohort ? `/courses/${cohort}/general` : '/courses';
  });

  /** This challenge in the student's history, once it is read; null when never attempted. */
  private readonly ownChallenge = computed(() => {
    const history = this.history.hasValue() ? this.history.value() : undefined;
    return history?.challenges.find(item => item.challengeId === this.challengeId()) ?? null;
  });

  readonly attemptsUsed = computed(
    () => this.ownChallenge()?.attemptsUsed ?? this.ownChallenge()?.attempts.length ?? 0,
  );

  /** Whether an attempt of this challenge is still running, so the button resumes it. */
  readonly running = computed(
    () =>
      this.ownChallenge()?.attempts.some(attempt => RUNNING_STATUSES.has(attempt.status)) ?? false,
  );

  /** No attempt left: the Motor would refuse it, so the screen says it before trying. */
  readonly exhausted = computed(() => {
    const retries = this.data()?.retries;
    if (this.running() || retries === null || retries === undefined) return false;
    const left = this.ownChallenge()?.attemptsLeft;
    if (left !== null && left !== undefined) return left <= 0;
    return this.attemptsUsed() >= retries;
  });

  /** Whether the route carries what the node needs to open the attempt. */
  readonly canStart = computed(
    () =>
      !!this.nodeId() &&
      (this.nodeType() === 'practical-challenge' || this.nodeType() === 'theoretical-challenge'),
  );

  readonly opening = this.attempts.opening;

  readonly typeLabel = computed(() => {
    const type = this.data()?.type;
    return type ? this.i18n.t('courses.grades.breakdown.type.' + type) : '';
  });

  readonly difficultyLabel = computed(() => {
    const difficulty = this.data()?.difficulty;
    return difficulty ? this.i18n.t('challengePreview.difficulty.' + difficulty) : '';
  });

  /** The rules that decide how the attempt goes, only the ones the challenge defines. */
  readonly facts = computed<IntroFact[]>(() => {
    this.i18n.lang();
    const intro = this.data();
    if (!intro) return [];
    const t = (key: string, params?: I18nParams): string =>
      this.i18n.t('courses.challengeIntro.' + key, params);
    const facts: IntroFact[] = [];
    facts.push({
      key: 'attempts',
      label: t('facts.attempts'),
      value:
        intro.retries === null
          ? t('facts.unlimited')
          : t('facts.attemptsOf', { used: this.attemptsUsed(), total: intro.retries }),
    });
    facts.push({
      key: 'time',
      label: t('facts.time'),
      value:
        intro.timeLimitMinutes === null
          ? t('facts.noTimeLimit')
          : t('facts.minutes', { minutes: intro.timeLimitMinutes }),
    });
    if (intro.approvalThreshold !== null) {
      facts.push({
        key: 'threshold',
        label: t('facts.threshold'),
        value: t(intro.thresholdInclusive ? 'facts.thresholdFrom' : 'facts.thresholdAbove', {
          score: intro.approvalThreshold,
        }),
      });
    }
    if (intro.dueDate) {
      facts.push({ key: 'due', label: t('facts.due'), value: this.formatDate(intro.dueDate) });
    }
    if (intro.xp !== null) {
      facts.push({
        key: 'xp',
        label: t('facts.xp'),
        value: t('facts.xpValue', { amount: intro.xp }),
      });
    }
    if (intro.coins !== null) {
      facts.push({
        key: 'coins',
        label: t('facts.coins'),
        value: t('facts.coinsValue', { amount: intro.coins }),
      });
    }
    return facts;
  });

  /** Opens (or resumes) the attempt with the same command the roadmap node used to send. */
  start(): void {
    const cohortId = this.cohortId();
    const challengeId = this.challengeId();
    const nodeId = this.nodeId();
    const nodeType = this.nodeType();
    if (!cohortId || !challengeId || !nodeId || !this.canStart() || this.exhausted()) return;
    const policy = this.livesPolicy();
    this.attempts.open({
      courseId: cohortId,
      nodeId,
      challengeId,
      nodeType: nodeType as AttemptNodeType,
      sectionId: this.sectionId(),
      livesPolicy: (LIVES_POLICIES as readonly string[]).includes(policy ?? '')
        ? (policy as LivesPolicy)
        : undefined,
    });
  }

  retry(): void {
    this.intro.reload();
  }

  private formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }
}
