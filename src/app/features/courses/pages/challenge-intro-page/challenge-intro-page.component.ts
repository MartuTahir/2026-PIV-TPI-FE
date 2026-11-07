import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { ActivatedRoute, Router, UrlTree } from '@angular/router';

import { RegionalFormatService } from '../../../../core/format';
import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { environment } from '../../../../../environments/environment';
import { ChallengeDescriptionComponent } from '../../../challenges/ui/challenge-description/challenge-description.component';
import {
  AttemptKind,
  AttemptNodeType,
  OpenAttemptCommand,
  attemptKindOf,
  nextAttemptRisksLife,
} from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.models';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { ChallengeEntryConfirmComponent } from '../../../roadmap/ui/challenge-entry-confirm/challenge-entry-confirm.component';
import { LivesNoticeService } from '../../../roadmap/data-access/lives/lives-notice.service';
import { LIVES_POLICIES, LivesPolicy } from '../../../roadmap/data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { roadmapReturnTarget } from '../../../challenges/data-access/roadmap-return-context';
import { challengeIntroQueryParams, introNodeOf } from '../../data-access/challenge-intro-route';
import { ChallengeIntroService } from '../../data-access/challenge-intro.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

/** Attempt statuses that can still be resumed, so the student continues instead of starting over. */
const RUNNING_STATUSES = new Set(['PROVISIONING', 'STARTED']);

/** Attempt statuses waiting for a correction: a new attempt must not be offered. */
const AWAITING_CORRECTION_STATUSES = new Set(['SUBMITTED', 'EVALUATING', 'PENDING_MANUAL']);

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
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly roadmap = inject(RoadmapStore);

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
  /** Node overrides of the challenge settings; absent means the challenge's own value. */
  readonly nodeAllowedRetries = input<string>();
  readonly nodeTimeLimitMinutes = input<string>();
  readonly nodeUsesAi = input<string>();
  readonly nodeAiRoles = input<string>();
  readonly nodeDifficulty = input<string>();
  /** Item effects the node allows, comma-separated; absent when the node does not restrict them. */
  readonly itemEffects = input<string>();
  /**
   * The page the student came from (the course's list, with its unit and fragment). The way back
   * returns there; without it, the course page of the cohort is the fallback.
   */
  readonly returnUrl = input<string>();
  /**
   * Compatibility switch for the Motor rule of issue #449. Off keeps the current hard
   * `1 + retries` limit; turn it on together with the Motor deployment that removes the cap.
   * The router binds an unmatched input as `undefined`, so it must fall back to the environment
   * value instead of reading as false.
   */
  readonly lifePaidAttemptsEnabled = input(environment.lifePaidAttemptsEnabled, {
    transform: (value: unknown): boolean =>
      value === undefined ? environment.lifePaidAttemptsEnabled : booleanAttribute(value),
  });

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

  /**
   * Way back to the page the student came from, keeping its unit and its scroll position. The
   * origin travels as a `UrlTree`: as a plain string, `routerLink` takes the whole address as one
   * path segment and escapes its `?` and `#`.
   */
  readonly backLink = computed<UrlTree | string>(() => {
    const origin = roadmapReturnTarget(this.router, this.router.url, this.returnUrl() ?? null);
    if (origin) return origin.tree;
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

  /** Whether the challenge is already approved: repeating it earns nothing and costs no life. */
  readonly alreadyPassed = computed(() => {
    const challenge = this.ownChallenge();
    return challenge?.verdict === 'PASSED' || challenge?.status === 'COMPLETED';
  });

  /** Whether the last delivery still waits for a correction, so a new attempt cannot open. */
  readonly awaitingCorrection = computed(() => {
    const challenge = this.ownChallenge();
    // The gradebook flag is authoritative: it also covers a payload without the attempt list.
    if (challenge?.pendingCorrection != null) return challenge.pendingCorrection;
    return (
      challenge?.attempts.some(attempt => AWAITING_CORRECTION_STATUSES.has(attempt.status)) ?? false
    );
  });

  /** Free attempts: the node override, or the challenge's own value when it sets none. */
  readonly effectiveRetries = computed<number | null>(() => {
    const override = countOrNull(this.nodeAllowedRetries());
    return override ?? this.data()?.retries ?? null;
  });

  /**
   * Attempts the series still counts, following the Motor's `1 + retries` budget: the attempt
   * number reaches that value and every later one risks a life. Null when the challenge sets no
   * limit. The node override wins over the challenge gradebook, which counts the challenge and not
   * the node: with an override the per-node count is not available here, so a challenge shared by
   * several nodes can warn early or late. It only feeds the warning; the gate and the Motor decide.
   */
  readonly attemptsLeft = computed<number | null>(() => {
    const retries = this.effectiveRetries();
    if (retries === null) return null;
    if (countOrNull(this.nodeAllowedRetries()) !== null) {
      return Math.max(0, retries + 1 - this.attemptsUsed());
    }
    const reported = this.ownChallenge()?.attemptsLeft;
    return reported !== null && reported !== undefined
      ? Math.max(0, reported)
      : Math.max(0, retries + 1 - this.attemptsUsed());
  });

  /** Whether an attempt of this challenge is still running, so the button resumes it. */
  readonly running = computed(
    () =>
      this.ownChallenge()?.attempts.some(attempt => RUNNING_STATUSES.has(attempt.status)) ?? false,
  );

  /** Whether the hard `1 + retries` budget is spent for this node. */
  private readonly budgetSpent = computed(() => {
    const retries = this.effectiveRetries();
    // Without the history the screen cannot tell; the Motor still refuses an attempt too many.
    if (!this.historyReady() || this.running() || retries === null) return false;
    // The node override is the truth for this node: the challenge gradebook counts the challenge,
    // not the node, so its attemptsLeft can still be positive when this node is already spent.
    if (countOrNull(this.nodeAllowedRetries()) !== null) {
      return this.attemptsUsed() >= retries + 1;
    }
    const left = this.ownChallenge()?.attemptsLeft;
    if (left !== null && left !== undefined) return left <= 0;
    // Without attemptsLeft, the series keeps one attempt per retry plus the first one.
    return this.attemptsUsed() >= retries + 1;
  });

  /**
   * No attempt left. Only an exam exhausts once the Motor restores issue #449: it never puts a life
   * at stake, so it keeps the hard limit. A normal challenge then keeps opening and pays with a
   * life until the gate reports no free lives; a recovery or LLM node is never numbered.
   *
   * With the compatibility switch off, a normal challenge keeps the current hard limit until the
   * Motor deploys #449; otherwise the student would get an `attempts-exhausted` refusal.
   */
  readonly exhausted = computed(() => {
    const kind = this.effectiveAttemptKind();
    if (!this.lifePaidAttemptsEnabled())
      return kind === 'NORMAL' || kind === 'EXAM' ? this.budgetSpent() : false;
    return kind === 'EXAM' && this.budgetSpent();
  });

  /**
   * Whether the next attempt spends a life. A normal challenge with no free attempts left still
   * opens: the Motor charges one life on the failure, and the gate refuses only at zero free lives.
   */
  readonly risksLife = computed(
    () =>
      this.historyReady() &&
      !this.running() &&
      !this.awaitingCorrection() &&
      !this.alreadyPassed() &&
      nextAttemptRisksLife(
        this.attemptsLeft(),
        this.livesPolicyKind(),
        this.effectiveAttemptKind(),
      ),
  );

  /** Whether the node is an exam (boss): the attempt opens as an exam, without lives at stake. */
  readonly isExam = computed(() => this.nodeType() === 'boss');

  /** Lives policy of the node, when the route carries a known one. */
  private readonly livesPolicyKind = computed<LivesPolicy | undefined>(() => {
    const policy = this.livesPolicy();
    return (LIVES_POLICIES as readonly string[]).includes(policy ?? '')
      ? (policy as LivesPolicy)
      : undefined;
  });

  /**
   * Attempt kind the gate reports, or the node policy when it cannot be consulted. The gate is
   * authoritative: the route copy can be stale after a professor edits the node.
   */
  private readonly effectiveAttemptKind = computed<AttemptKind>(() => {
    const eligibility = this.gate.hasValue() ? this.gate.value() : null;
    return eligibility?.attemptType ?? attemptKindOf(this.livesPolicyKind(), this.isExam());
  });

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

  /**
   * Whether the address names the challenge but not its node (a bookmark, a shared or typed link):
   * the page then looks the node up in the course map instead of only asking to open it from there.
   */
  private readonly missingNode = computed(
    () => !this.nodeId() && !!this.cohortId() && !!this.challengeId(),
  );

  /** Whether the course map this page needs is still being read: the course or its units. */
  private readonly mapPending = computed(() => {
    if (this.roadmap.courseCohortId() !== this.cohortId()) return true;
    const status = this.roadmap.roadmapStatus();
    return (status === 'idle' || status === 'loading') && this.roadmap.sections().length === 0;
  });

  /** The page is looking the node up in the course map; the button waits and says so. */
  readonly locatingNode = computed(() => this.missingNode() && this.mapPending());

  /**
   * The only node of the course map that opens this challenge for the student, once the map is
   * read. Null with no such node or with several: then the student opens it from the map.
   */
  private readonly nodeFromMap = computed(() => {
    const challengeId = this.challengeId();
    if (!this.missingNode() || this.mapPending() || !challengeId) return null;
    return introNodeOf(this.roadmap.sections(), challengeId);
  });

  /** Reads the course map when the address names no node, so the node can be looked up in it. */
  private readonly openMapForNode = effect(() => {
    const cohortId = this.cohortId();
    if (!cohortId || !this.missingNode()) return;
    untracked(() => {
      if (this.roadmap.courseCohortId() !== cohortId) this.roadmap.open(cohortId);
    });
  });

  /**
   * Once the node is found, the address takes its parameters as if the student came from the
   * course list: the gate is asked for that node, so a refusal (no free lives, attempts used up)
   * is said in its own words, and the start opens the attempt like the node does.
   */
  private readonly adoptNodeFromMap = effect(() => {
    const found = this.nodeFromMap();
    if (!found) return;
    untracked(() => {
      const returnUrl = this.returnUrl();
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          ...challengeIntroQueryParams(found.node, found.sectionId),
          ...(returnUrl ? { returnUrl } : {}),
        },
        replaceUrl: true,
      });
    });
  });

  /**
   * The gate's answer for this node, read when the page opens. The list the student came from may
   * hold an older copy of the roadmap (a professor can change a node's lives policy while the page
   * stays open), so the entry decision is asked to the Motor, never taken from the copy.
   */
  private readonly gate = rxResource({
    params: () => ({ courseId: this.cohortId(), nodeId: this.nodeId() }),
    stream: ({ params }) =>
      params.courseId && params.nodeId
        ? this.attempts
            .eligibilityOf(params.courseId, params.nodeId)
            .pipe(catchError(() => of(null)))
        : of(null),
  });

  /** Why the student cannot enter right now, in the gate's words; null when it allows the entry. */
  readonly gateRefusal = computed(() => {
    const eligibility = this.gate.hasValue() ? this.gate.value() : null;
    if (!eligibility || eligibility.eligible) return null;
    return this.attempts.gateRefusalText(eligibility.reason, this.cohortId());
  });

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
    const difficulty = this.nodeDifficulty()?.trim() ?? this.data()?.difficulty;
    if (!difficulty) return '';
    const key = 'challengePreview.difficulty.' + catalogDifficultyOf(difficulty);
    // A custom PAR-01 key has no dictionary entry: show it as saved instead of a missing label.
    return this.i18n.has(key) ? this.i18n.t(key) : difficulty;
  });

  /** Items the node allows, or the challenge's own value when the node sets no override. */
  readonly itemsAllowed = computed(() => {
    const effects = nodeItemEffects(this.itemEffects());
    const override =
      effects.allowedItemEffects === undefined ? null : effects.allowedItemEffects.length > 0;
    return override ?? this.data()?.itemsAllowed === true;
  });

  /** Whether the attempt can use the AI assistants, under the same node/challenge precedence. */
  readonly llmAllowed = computed(() => {
    const override = triState(this.nodeUsesAi());
    if (override === false) return false;
    const roles = rolesOrNull(this.nodeAiRoles());
    if (roles?.length === 0) return false;
    if (override === true) return true;
    return this.data()?.llmAllowed === true;
  });

  /** Time limit the node overrides, or the challenge's own one. */
  private readonly effectiveTimeLimitMinutes = computed<number | null>(() => {
    const override = countOrNull(this.nodeTimeLimitMinutes());
    return override ?? this.data()?.timeLimitMinutes ?? null;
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
      // A recovery node is about lives, and an exam counts every attempt: only a normal challenge
      // says how many attempts do not consume a life.
      label: t(
        this.livesPolicy() === 'RECOVERY'
          ? 'facts.lives'
          : this.isExam()
            ? 'facts.attempts'
            : 'facts.freeAttempts',
      ),
      value: this.attemptsValue(t),
    });
    const minutes = this.effectiveTimeLimitMinutes();
    facts.push({
      key: 'time',
      label: t('facts.time'),
      value:
        minutes === null || minutes === 0
          ? t('facts.noTimeLimit')
          : t('facts.minutes', { minutes }),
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
    if (
      !cohortId ||
      !challengeId ||
      !nodeId ||
      !nodeType ||
      this.exhausted() ||
      this.awaitingCorrection()
    ) {
      return;
    }
    // The gate already refused this node: the Motor would refuse the attempt too, and the notice
    // on screen says why. Nothing to ask the shared service for.
    if (this.gateRefusal()) return;
    // The service refuses while it reads or asks (open() returns early): overwriting
    // askedEntry there would orphan the question — its command would never match this
    // page's, the modal would not open and the leaving cancel could not drop it.
    if (this.entryLocked()) return;
    const sectionId = this.sectionId();
    const itemsAllowed = this.data()?.itemsAllowed;
    const command: OpenAttemptCommand = {
      courseId: cohortId,
      nodeId,
      challengeId,
      nodeType,
      sectionId,
      livesPolicy: this.livesPolicyKind(),
      // The attempt keeps the origin so its way back is this page and not the world.
      ...(this.returnUrl() ? { returnUrl: this.returnUrl() } : {}),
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
   * Attempts in words. A normal challenge shows how many of its attempts do not consume a life;
   * an exam keeps a hard total and never pays with a life.
   * @param t translator of the introduction keys
   * @returns the attempts fact value
   */
  private attemptsValue(t: (key: string, params?: I18nParams) => string): string {
    // A recovery node is offered only without lives and gives one back: its budget is not the
    // normal free/paid series, so the normal attempt copy would be the opposite of its policy.
    if (this.livesPolicy() === 'RECOVERY') return t('facts.recoveryAttempts');
    const free = this.effectiveRetries();
    if (free === null) return t('facts.unlimited');
    if (this.isExam()) {
      const total = free + 1;
      return this.historyReady()
        ? t('facts.attemptsOf', { used: this.attemptsUsed(), total })
        : t('facts.attemptsTotal', { total });
    }
    if (free === 0) return t('facts.attemptsFreeNone');
    if (!this.historyReady()) return t('facts.attemptsFreeTotal', { total: free });
    const used = this.attemptsUsed();
    return used < free
      ? t('facts.attemptsFreeOf', { used, total: free })
      : t('facts.attemptsFreeUsed');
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

/** A query-param count: blank or missing means no override, and zero is a real value. */
function countOrNull(value: string | undefined): number | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** A query-param tri-state: missing is no override; `false` is a real override. */
function triState(value: string | undefined): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

/** Node assistants: missing means inherit; empty means none. */
function rolesOrNull(value: string | undefined): string[] | null {
  if (value === undefined) return null;
  return value
    .split(',')
    .map(role => role.trim())
    .filter(Boolean);
}

/** The roadmap's front difficulty keys translated to the catalog keys the intro labels use. */
function catalogDifficultyOf(value: string): string {
  const key = value.trim().toUpperCase();
  if (key === 'EASY') return 'BASIC';
  if (key === 'HARD') return 'ADVANCED';
  return key;
}

/**
 * The node's allowed item effects from the `itemEffects` query parameter: absent when the node
 * does not restrict them, and an empty value when it allows none.
 */
function nodeItemEffects(value: string | undefined): { allowedItemEffects?: readonly string[] } {
  if (value === undefined) return {};
  return {
    allowedItemEffects: value
      .split(',')
      .map(effect => effect.trim())
      .filter(effect => effect !== ''),
  };
}
