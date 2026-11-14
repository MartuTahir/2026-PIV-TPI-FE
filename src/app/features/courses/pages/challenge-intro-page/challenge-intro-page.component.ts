import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { ActivatedRoute, Router, RouterLink, UrlTree } from '@angular/router';

import { RegionalFormatService } from '../../../../core/format';
import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { ChallengeAudienceService } from '../../../challenges/theoretical-challenges/data-access/challenge-audience.service';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { descriptionToPlain } from '../../../challenges/utils/challenge-html.util';
import { rendersStatementAsMarkdown } from '../../../challenges/practical-challenges/data-access/statement-preview';
import { withoutInternalSections } from '../../../challenges/practical-challenges/data-access/statement-internal-sections';
import { MarkdownViewerComponent } from '../../../challenges/practical-challenges/ui/markdown-viewer/markdown-viewer.component';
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
import { RoadmapDataPort } from '../../../roadmap/data-access/roadmap/roadmap-data.port';
import {
  LIVES_POLICIES,
  LivesPolicy,
  type Section,
} from '../../../roadmap/data-access/roadmap/roadmap.models';
import { roadmapReturnTarget } from '../../../challenges/data-access/roadmap-return-context';
import {
  attemptsLeftOf,
  attemptsUsedOf,
  awaitingCorrectionOf,
  budgetSpentOf,
  correctionBlocksNewAttempt,
  runningAttemptOf,
} from '../../data-access/attempt-budget';
import { challengeIntroQueryParams, introNodeOf } from '../../data-access/challenge-intro-route';
import { PracticalChallengesService } from '../../../challenges/practical-challenges/data-access/practical-challenges.service';
import { isKeyAuthoredType } from '../../../challenges/practical-challenges/data-access/inline-attempt.models';
import { ChallengeIntroService } from '../../data-access/challenge-intro.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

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
    GenericCallout,
    MarkdownViewerComponent,
    ChallengeEntryConfirmComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericSkeleton,
    RouterLink,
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
  private readonly roadmapData = inject(RoadmapDataPort);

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
  /** How the node's AI helps (`TUTOR` / `AGENT`) and, for an agent, its level; absent when unset. */
  readonly nodeAiMode = input<string>();
  readonly nodeAgentLevel = input<string>();
  readonly nodeDifficulty = input<string>();
  /** Item effects the node allows, comma-separated; absent when the node does not restrict them. */
  readonly itemEffects = input<string>();
  /**
   * The page the student came from (the course's list, with its unit and fragment). The way back
   * returns there; without it, the course page of the cohort is the fallback.
   */
  readonly returnUrl = input<string>();

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly intro = inject(ChallengeIntroService).intro(this.cohortId, this.challengeId);
  private readonly audience = inject(ChallengeAudienceService);
  /** Read for theoretical challenges only: the audience of the Motor applies to them. A failed read blocks nothing. */
  readonly eligibility = this.audience.getEligibility(() =>
    this.data()?.type === 'THEORETICAL' ? this.challengeId() : undefined,
  );
  /** The student is outside the audience: from the eligibility read, or from a start the Motor refused. */
  readonly notEnabled = computed(() => {
    // A failed read (a missing route, a timeout) does not restrict the start: only a successful
    // answer saying the student is outside the audience blocks it. Reading `value()` on an errored
    // resource throws and would abort the entry confirmation before the modal opens.
    if (this.eligibility.hasValue() && this.eligibility.value()?.eligible === false) return true;
    const refused = this.attempts.notAvailableFor();
    return refused !== null && refused.challengeId === this.challengeId();
  });
  /** The student's own history, read only for the attempts used in this challenge. */
  private readonly history = inject(CohortGradesService).ownBreakdown(this.cohortId);

  readonly data = computed(() => (this.intro.hasValue() ? (this.intro.value() ?? null) : null));

  /**
   * The introduction does not say which kind of practical challenge it is, so it reads the
   * challenge detail (the same read the attempt screens use) to know whether it is solved where
   * there is no AI: an SQL query in the desktop app's native SQL workspace, or bug hunting and code
   * completion in the browser's inline workbench. Idle for any other challenge kind.
   */
  private readonly practicalKindSource = inject(
    PracticalChallengesService,
  ).challengeContextResource(() =>
    this.data()?.type === 'PRACTICAL' ? this.challengeId() : undefined,
  );

  /**
   * Whether the challenge is solved against an answer key (SQL query, bug hunting, code
   * completion): none of their attempt screens offers a tutor or an assistant.
   */
  private readonly offersNoAi = computed(
    () =>
      this.practicalKindSource.hasValue() &&
      isKeyAuthoredType(this.practicalKindSource.value()?.type),
  );

  /** The Motor's description exactly as stored, or null when it is empty (`<p></p>` counts as empty). */
  readonly motorStatement = computed<string | null>(() => {
    const description = this.data()?.description ?? '';
    return descriptionToPlain(description).trim().length > 0 ? description : null;
  });

  /**
   * A practical challenge keeps its statement (the template README) in Practical, not in the
   * Motor's `description`, which stays empty. The attempt screens read it from there, so the
   * introduction asks for it too, and only when the Motor has no description to show.
   */
  private readonly practicalStatementSource = inject(
    PracticalChallengesService,
  ).challengeContextResource(() => {
    const data = this.data();
    return data?.type === 'PRACTICAL' && !this.motorStatement() ? this.challengeId() : undefined;
  });

  /**
   * The statement Practical keeps, without the sections written for the template maintainers, and
   * whether it is rendered as Markdown (the same decision as the attempt launch brief). Null when
   * the Motor has a description, or when there is nothing left to show.
   */
  readonly practicalStatement = computed<{ text: string; markdown: boolean } | null>(() => {
    if (this.motorStatement() || !this.practicalStatementSource.hasValue()) return null;
    const detail = this.practicalStatementSource.value();
    const text = withoutInternalSections(detail?.statement ?? '').trim();
    return text.length > 0 ? { text, markdown: rendersStatementAsMarkdown(detail?.type) } : null;
  });

  /** Whether the practical statement is still being read, so the empty copy is not shown early. */
  readonly statementLoading = computed(
    () =>
      !this.motorStatement() &&
      !this.practicalStatement() &&
      this.practicalStatementSource.isLoading(),
  );

  /** The practical statement could not be read: it may exist, so the page does not deny it. */
  readonly statementFailed = computed(
    () =>
      !this.motorStatement() &&
      !this.practicalStatementSource.isLoading() &&
      !!this.practicalStatementSource.error(),
  );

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

  readonly attemptsUsed = computed(() => attemptsUsedOf(this.ownChallenge()));

  /** Whether the challenge is already approved: repeating it earns nothing and costs no life. */
  readonly alreadyPassed = computed(() => {
    const challenge = this.ownChallenge();
    return challenge?.verdict === 'PASSED' || challenge?.status === 'COMPLETED';
  });

  /** Whether the last delivery still waits for a correction, so a new attempt cannot open. */
  readonly awaitingCorrection = computed(() => awaitingCorrectionOf(this.ownChallenge()));

  /** Free attempts: the node override, or the challenge's own value when it sets none. */
  readonly effectiveRetries = computed<number | null>(() => {
    const override = countOrNull(this.nodeAllowedRetries());
    return override ?? this.data()?.retries ?? null;
  });

  /**
   * Attempts still inside the Motor's `1 + retries` budget. It follows the Motor's
   * `ProgressRules.attemptsLeft` instead of the reported `attempts_left`, which clamps at zero
   * once issue #449 admits attempts past the budget: the warning cannot drift from the rule.
   * Null when the series is unlimited or the history is still unknown.
   * The node override wins over the challenge gradebook, which counts the challenge and not the
   * node: with an override the per-node count is not available here, so a challenge shared by
   * several nodes can warn early or late. It only feeds the warning; the gate and the Motor decide.
   */
  readonly attemptsLeft = computed<number | null>(() => {
    if (!this.historyReady()) return null;
    return attemptsLeftOf(this.effectiveRetries(), this.attemptsUsed());
  });

  /** Whether an attempt of this challenge is still running, so the button resumes it. */
  readonly running = computed(() => runningAttemptOf(this.ownChallenge()));

  /** Whether the hard `1 + retries` budget is spent for this node. */
  private readonly budgetSpent = computed(() => {
    // Without the history the screen cannot tell; the Motor still refuses an attempt too many.
    if (!this.historyReady() || this.running()) return false;
    return budgetSpentOf(this.effectiveRetries(), this.attemptsUsed());
  });

  /**
   * No attempt left. Only an exam exhausts: it never puts a life at stake, so it keeps the hard
   * `1 + retries` limit. A normal challenge keeps opening and pays with a life until the gate
   * reports no free lives; a recovery or LLM node is never numbered.
   */
  readonly exhausted = computed(() => this.effectiveAttemptKind() === 'EXAM' && this.budgetSpent());

  /**
   * Whether a pending correction blocks a new attempt. A resumable attempt wins: the student
   * continues it instead of waiting for a correction that belongs to an older delivery.
   */
  readonly correctionBlocksStart = computed(() => correctionBlocksNewAttempt(this.ownChallenge()));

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

  /**
   * The course map, read only while the address names no node, so the node can be looked up in
   * it. The page reads it on its own instead of opening the shared roadmap store, which the course
   * screens drive. A read that fails (a group to pick first, an error, no map yet) ends the lookup
   * with no units, so the page never keeps waiting: the student opens the challenge from the map.
   */
  private readonly courseMap = rxResource({
    params: () => {
      const courseId = this.cohortId();
      return this.missingNode() && courseId ? { courseId } : undefined;
    },
    stream: ({ params }) =>
      this.roadmapData.getRoadmap(params.courseId, undefined, { quiet: true }).pipe(
        map(roadmap => roadmap.sections),
        catchError(() => of<Section[]>([])),
      ),
  });

  /** The page is looking the node up in the course map; the button waits and says so. */
  readonly locatingNode = computed(() => this.missingNode() && this.courseMap.isLoading());

  /**
   * The only node of the course map that opens this challenge for the student, once the map is
   * read. Null with no such node or with several: then the student opens it from the map.
   */
  private readonly nodeFromMap = computed(() => {
    const challengeId = this.challengeId();
    if (!this.missingNode() || !challengeId || !this.courseMap.hasValue()) return null;
    return introNodeOf(this.courseMap.value(), challengeId);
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
      // Merged into the address: its other parameters (the way back among them) stay, and the
      // node's own ones replace whatever partial copy of them it carried.
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: challengeIntroQueryParams(found.node, found.sectionId),
        queryParamsHandling: 'merge',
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

  /**
   * Dictionary key of the AI line the intro shows, or null when the attempt offers no AI. It names
   * the level the node sets (tutor, assistant or agent) and falls back to the generic line when
   * the node sets none. An SQL query, bug hunting and code completion have no tutor or assistant in
   * their attempt, and the line also waits for the kind of challenge, so it never promises an AI
   * that then disappears.
   */
  readonly llmHelperKey = computed<string | null>(() => {
    if (!this.llmAllowed()) return null;
    if (this.practicalKindSource.isLoading() || this.offersNoAi()) return null;
    if (triState(this.nodeUsesAi()) !== true) return 'courses.challengeIntro.llmAllowed';
    const prefix = 'courses.challengeIntro.llm';
    if (this.nodeAiMode() !== 'AGENT') return prefix + 'Tutor';
    return prefix + (this.nodeAgentLevel() === 'AGENTIC' ? 'Agentic' : 'Assisted');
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

  constructor() {
    // A refusal left by an earlier visit would disable the start button of this one.
    this.attempts.clearNotAvailable();
  }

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
      this.correctionBlocksStart()
    ) {
      return;
    }
    // The gate already refused this node: the Motor would refuse the attempt too, and the notice
    // on screen says why. Nothing to ask the shared service for.
    if (this.notEnabled()) return;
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

  /** The student enters without the items: nothing is equipped or reserved. */
  enterWithoutItems(): void {
    if (this.entryConfirmation()) this.attempts.enterWithoutItems();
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

  /** Reads the practical statement again after it failed. */
  retryStatement(): void {
    this.practicalStatementSource.reload();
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
