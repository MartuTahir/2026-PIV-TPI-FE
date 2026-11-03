import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ChallengeDescriptionComponent } from '../../../challenges/ui/challenge-description/challenge-description.component';
import {
  ANY_ITEM_EFFECT,
  AttemptNodeType,
  OpenAttemptCommand,
} from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.models';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { ChallengeEntryConfirmComponent } from '../../../roadmap/ui/challenge-entry-confirm/challenge-entry-confirm.component';
import { LivesNoticeService } from '../../../roadmap/data-access/lives/lives-notice.service';
import { LIVES_POLICIES, LivesPolicy } from '../../../roadmap/data-access/roadmap/roadmap.models';
import { ChallengeIntroService } from '../../data-access/challenge-intro.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

/** Attempt statuses that are still running, so the student resumes instead of starting over. */
const RUNNING_STATUSES = new Set(['PROVISIONING', 'STARTED', 'SUBMITTED', 'EVALUATING']);

/** Read error statuses that a retry cannot fix: the challenge is not there for this student. */
const UNAVAILABLE_STATUSES = new Set([403, 404]);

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
    ChallengeEntryConfirmComponent,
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
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly attempts = inject(ChallengeAttemptService);
  private readonly livesNotice = inject(LivesNoticeService);

  /**
   * Entry this page asked for. The question «enter with these items?» lives in a shared service,
   * so the page shows it only for its own attempt, and drops it when the student leaves.
   */
  private readonly askedEntry = signal<OpenAttemptCommand | null>(null);
  /** The attempt about to open would reserve equipped items: the student confirms them first. */
  readonly entryConfirmation = computed(() => {
    const pending = this.attempts.entryConfirmation();
    return pending?.command === this.askedEntry() ? pending : null;
  });
  readonly entryItems = computed(() =>
    this.entryConfirmation() ? this.attempts.entryConfirmationItems() : [],
  );
  readonly entryBlocked = computed(() =>
    this.entryConfirmation() ? this.attempts.entryConfirmationBlocked() : [],
  );
  /** A question left open when the page goes would keep every challenge locked. */
  private readonly cancelEntryOnLeave = inject(DestroyRef).onDestroy(() => this.cancelEntry());

  /** Route parameter. */
  readonly challengeId = input<string>();
  /** Query parameters the roadmap node sends, needed to open the attempt like the node did. */
  readonly nodeId = input<string>();
  readonly nodeType = input<string>();
  readonly sectionId = input<string>();
  readonly livesPolicy = input<string>();
  /**
   * Item effects the node allows, comma-separated; {@link ANY_ITEM_EFFECT} when the node does not
   * restrict them, and absent when the link did not bring them (the entry question reads them).
   */
  readonly itemEffects = input<string>();

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly intro = inject(ChallengeIntroService).intro(this.cohortId, this.challengeId);
  /** The student's own history, read only for the attempts used in this challenge. */
  private readonly history = inject(CohortGradesService).ownBreakdown(this.cohortId);

  readonly data = computed(() => (this.intro.hasValue() ? (this.intro.value() ?? null) : null));

  readonly state = computed<'loading' | 'error' | 'ready'>(() => {
    if (this.intro.error()) return 'error';
    return this.data() ? 'ready' : 'loading';
  });

  /**
   * 404 or 403: the challenge is not published, no longer exists or is not open to this student.
   * Unlike a failed read, retrying cannot fix it, so the error offers no retry.
   */
  readonly missing = computed(() => {
    // The interceptor rethrows a problem+json answer as an `ApiError`, whose status lives in
    // `problem.status`: `httpStatusOf` reads it there, from an HttpErrorResponse or from a cause.
    const status = httpStatusOf(this.intro.error());
    return status !== null && UNAVAILABLE_STATUSES.has(status);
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

  /** Whether the student's history was read: until then the attempts used are unknown, not zero. */
  readonly historyReady = computed(() => this.history.hasValue());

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
    // Without the history the screen cannot tell; the Motor still refuses an attempt too many.
    if (!this.historyReady() || this.running() || retries === null || retries === undefined) {
      return false;
    }
    const left = this.ownChallenge()?.attemptsLeft;
    if (left !== null && left !== undefined) return left <= 0;
    return this.attemptsUsed() >= retries;
  });

  /** Whether the node is an exam (boss): the attempt opens as an exam, without lives at stake. */
  readonly isExam = computed(() => this.nodeType() === 'boss');

  /**
   * Content type the attempt opens with. A challenge node carries it; an exam node does not, so it
   * comes from the introduction the Motor returned, never from a guess.
   */
  readonly attemptNodeType = computed<AttemptNodeType | null>(() => {
    const nodeType = this.nodeType();
    if (nodeType === 'practical-challenge' || nodeType === 'theoretical-challenge') return nodeType;
    if (!this.isExam()) return null;
    const type = this.data()?.type;
    if (type === 'PRACTICAL') return 'practical-challenge';
    if (type === 'THEORETICAL') return 'theoretical-challenge';
    return null;
  });

  /** Whether the route carries what the node needs to open the attempt. */
  readonly canStart = computed(() => !!this.nodeId() && this.attemptNodeType() !== null);

  readonly opening = this.attempts.opening;
  /** True while the service reads the entry: a start asked then would be refused. */
  readonly checkingEntry = this.attempts.checkingEntry;
  /**
   * Whether the shared service refuses the entry: it is reading, a question waits for an
   * answer, or the attempt is being created for another node. `section-resources` disables
   * its own trigger with the same predicate ({@link ChallengeAttemptService.isLocked}).
   */
  readonly entryLocked = computed(() => {
    const nodeId = this.nodeId();
    return !!nodeId && this.attempts.isLocked(nodeId);
  });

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
      value: this.attemptsValue(intro.retries, t),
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
    const nodeType = this.attemptNodeType();
    if (!cohortId || !challengeId || !nodeId || !nodeType || this.exhausted()) return;
    // The service refuses while it reads or asks (open() returns early): overwriting
    // askedEntry there would orphan the question — its command would never match this
    // page's, the modal would not open and the leaving cancel could not drop it.
    if (this.entryLocked()) return;
    const policy = this.livesPolicy();
    const sectionId = this.sectionId();
    const itemsAllowed = this.data()?.itemsAllowed;
    const command: OpenAttemptCommand = {
      courseId: cohortId,
      nodeId,
      challengeId,
      nodeType,
      sectionId,
      livesPolicy: (LIVES_POLICIES as readonly string[]).includes(policy ?? '')
        ? (policy as LivesPolicy)
        : undefined,
      ...(this.isExam() ? { isExam: true } : {}),
      ...nodeItemEffects(this.itemEffects()),
      // The intro is on screen: the entry question does not read it again.
      ...(typeof itemsAllowed === 'boolean' ? { itemsAllowed } : {}),
      // Recorded only once the student really enters, not when they decline the items question.
      entering: () => {
        // If this attempt spends the last life, the world explains it when the student comes back.
        // This page lives outside the roadmap, so it does not read the lives: the notice falls
        // back to the ones it saw last for this course.
        this.livesNotice.markAttemptOpened(cohortId, sectionId, null);
      },
    };
    this.askedEntry.set(command);
    this.attempts.open(command);
  }

  /** The student enters with the items the challenge reserves. */
  confirmEntry(): void {
    if (this.entryConfirmation()) this.attempts.confirmEntry();
  }

  /** The student does not enter: no attempt is asked for and nothing is reserved. */
  cancelEntry(): void {
    const asked = this.askedEntry();
    if (asked) this.attempts.cancelEntry(asked);
  }

  /**
   * Attempts in words: unlimited, used of total once the history is read, or only the total while
   * it is not, so the screen never claims «0 used» it does not know.
   * @param retries attempts the challenge allows, or null when unlimited
   * @param t translator of the introduction keys
   * @returns the attempts fact value
   */
  private attemptsValue(
    retries: number | null,
    t: (key: string, params?: I18nParams) => string,
  ): string {
    if (retries === null) return t('facts.unlimited');
    if (!this.historyReady()) return t('facts.attemptsTotal', { total: retries });
    return t('facts.attemptsOf', { used: this.attemptsUsed(), total: retries });
  }

  retry(): void {
    this.intro.reload();
  }

  private formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return this.regionalFormat.dateTime(date);
  }
}

/**
 * The node's allowed item effects from the `itemEffects` query parameter: {@link ANY_ITEM_EFFECT}
 * when the node does not restrict them, and an empty value when it allows none. A link without the
 * parameter leaves them unknown, so the entry question reads them from the roadmap.
 */
function nodeItemEffects(
  value: string | undefined,
): Pick<OpenAttemptCommand, 'allowedItemEffects' | 'nodeEffectsUnknown'> {
  if (value === undefined) return { nodeEffectsUnknown: true };
  if (value === ANY_ITEM_EFFECT) return {};
  return {
    allowedItemEffects: value
      .split(',')
      .map(effect => effect.trim())
      .filter(effect => effect !== ''),
  };
}
