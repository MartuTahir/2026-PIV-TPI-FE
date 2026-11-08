import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericProgress,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { Router, RouterLink, UrlTree } from '@angular/router';

import { RegionalFormatService } from '../../../../core/format';
import { I18nParams, I18nPort, TPipe } from '../../../../core/i18n';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CourseAccountingService } from '../../../accounting/data-access/course-accounting.service';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PageComponent } from '../../../../core/layout/page/page.component';
import {
  hasOwnBackground,
  ownBackgroundColor,
} from '../../../challenges/utils/challenge-html.util';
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
import { IntroFact } from '../../data-access/challenge-intro-facts';
import { ChallengeIntroBackpackComponent } from '../../ui/challenge-intro-backpack/challenge-intro-backpack.component';
import { roadmapReturnTarget } from '../../../challenges/data-access/roadmap-return-context';
import {
  attemptsLeftOf,
  attemptsUsedOf,
  awaitingCorrectionOf,
  budgetSpentOf,
  correctionBlocksNewAttempt,
  runningAttemptOf,
} from '../../data-access/attempt-budget';
import { ChallengeIntroService } from '../../data-access/challenge-intro.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

/** Read error statuses that a retry cannot fix: the challenge is not there for this student. */
const UNAVAILABLE_STATUSES = new Set([403, 404]);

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
    ChallengeIntroBackpackComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericProgress,
    GenericSkeleton,
    NgTemplateOutlet,
    RouterLink,
    TPipe,
  ],
  // Focused task: the course banner and its tabs step aside (see the course layout); the
  // breadcrumb and the back link say where the student is and how to leave.
  host: { 'data-focus-task': '', 'data-flush-top': '', 'data-fit-viewport': '' },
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
  private readonly accounting = inject(AccountingService);

  /** Lives and level progress of the student in this course. */
  readonly economy = computed(() => {
    const id = this.cohortId();
    const balance = id
      ? this.accounting.userAccounting.value()?.courses.find(c => c.courseId === id)
      : undefined;
    const course = this.courseAccounting.value();
    // Default XP values are placeholders when roadmap data is unavailable.
    const hasLevelData = course !== undefined && !course.xpUnavailable;
    return balance
      ? {
          lives: balance.lives,
          maxLives: balance.maxLives,
          level: hasLevelData ? course.level : undefined,
          currentXp: hasLevelData ? course.currentXp : undefined,
          levelXp: hasLevelData ? course.levelXp : undefined,
        }
      : null;
  });
  private readonly router = inject(Router);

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
  /**
   * The whole page takes the color of the professor's page while this screen is open: the app
   * background (layout, breadcrumb row and page header) is repainted and restored on leaving.
   */
  private readonly document = inject(DOCUMENT);
  private readonly paintPage = effect(onCleanup => {
    const color = this.pageColor();
    if (!color) return;
    const root = this.document.documentElement;
    const previous = root.style.getPropertyValue('--bg-app');
    root.style.setProperty('--bg-app', color);
    onCleanup(() => {
      if (previous) root.style.setProperty('--bg-app', previous);
      else root.style.removeProperty('--bg-app');
    });
  });

  /** The statement area; it gets the height that is left from where it starts to the window edge. */
  private readonly statementScroll = viewChild<ElementRef<HTMLElement>>('statementScroll');
  private readonly fitStatement = afterRenderEffect(onCleanup => {
    const el = this.statementScroll()?.nativeElement;
    if (!el || typeof window === 'undefined') return;
    const fit = (): void => {
      // Only where the stylesheet lets the statement scroll on its own (wide and tall enough).
      if (getComputedStyle(el).overflowY !== 'auto') {
        el.style.removeProperty('--statement-max-height');
        return;
      }
      // Full page: the professor's page has its own top padding, which would leave its first line
      // lower than the top of the column of the attempt. The container goes up by the difference,
      // so both start at the same height.
      el.style.removeProperty('margin-block-start');
      const fullPage = el.closest('.full-page');
      if (fullPage) {
        const first = el.querySelector<HTMLElement>('.challenge-description-html > :first-child');
        const side = fullPage.querySelector<HTMLElement>('.side');
        const padding = first ? parseFloat(getComputedStyle(first).paddingTop) || 0 : 0;
        const sideOffset = side ? parseFloat(getComputedStyle(side).marginTop) || 0 : 0;
        const lift = Math.max(0, Math.round(padding - sideOffset));
        if (lift > 0) el.style.setProperty('margin-block-start', `-${lift}px`);
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      const card = el.parentElement ? getComputedStyle(el.parentElement) : null;
      const below = el.closest('.full-page')
        ? 0
        : parseFloat(card?.paddingBottom ?? '0') +
          parseFloat(card?.borderBottomWidth ?? '0') +
          parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue('--shell-pad-bottom') ||
              '0',
          );
      const room = Math.floor(window.innerHeight - top - below);
      el.style.setProperty('--statement-max-height', `${Math.max(room, 192)}px`);
    };
    fit();
    window.addEventListener('resize', fit);
    void document.fonts?.ready.then(fit);
    onCleanup(() => window.removeEventListener('resize', fit));
  });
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

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly courseAccounting = inject(CourseAccountingService).courseAccounting(this.cohortId);
  readonly backpackOpen = signal(false);
  readonly backpackPendingCount = signal(0);
  readonly backpackEquippedCount = signal(0);
  private readonly backpackTrigger = viewChild<ElementRef<HTMLButtonElement>>('backpackTrigger');
  private previousBackpackOpen = false;
  private readonly focusBackpackTransition = effect(() => {
    const isOpen = this.backpackOpen();
    if (isOpen !== this.previousBackpackOpen) {
      this.previousBackpackOpen = isOpen;
      if (!isOpen) this.backpackTrigger()?.nativeElement.focus({ preventScroll: true });
    }
  });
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
   * The professor's HTML brings its own background (a styled page): it fills the card edge to edge
   * instead of sitting as a box inside another box. Plain statements keep the card's padding.
   */
  readonly framed = computed(() => hasOwnBackground(this.data()?.description));
  /** Solid color of the professor's page: with it the statement spans the whole page. */
  readonly pageColor = computed(() => ownBackgroundColor(this.data()?.description));

  /** What the lives policy of the challenge asks of the student, in the catalog's own words. */
  readonly livesCaption = computed(() => {
    const policy = this.livesPolicy();
    return policy && (LIVES_POLICIES as readonly string[]).includes(policy)
      ? `courses.challengeIntro.livesPolicy.${policy}`
      : null;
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
    return override ?? this.data()?.itemsAllowed ?? null;
  });

  readonly allowedItemEffects = computed(
    () => nodeItemEffects(this.itemEffects()).allowedItemEffects ?? null,
  );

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

  /**
   * A practical challenge opens the launch wizard, so its boxes are named to morph into it (see
   * `view-transitions.css`). The theoretical one keeps the plain navigation.
   */
  readonly morphs = computed(() => this.data()?.type === 'PRACTICAL');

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
      this.correctionBlocksStart()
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

  /** Close the backpack with Escape and restore focus to its trigger. */
  closeBackpack(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.backpackOpen.set(false);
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
