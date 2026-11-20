import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericProgress,
  GenericSkeleton,
  Tone,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe, translateOr } from '../../../../core/i18n';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CALIBRATION_SCOPE } from '../../data-access/authoring-scope';
import {
  caseDimensionKeys,
  GoldenSetCase,
  isFinalRun,
  isNotFound,
  nextPollDelay,
  runTone,
} from '../../data-access/calibration.models';
import {
  CalibrationCorrectionsService,
  confirmationDifferences,
  CorrectionProblem,
  correctionInvalidField,
  correctionProblem,
  derivedRunInfo,
  derivedRunQuery,
  modelScoresOf,
  ScoreCorrectionRun,
  ScoreDifference,
  unstableCaseIds,
} from '../../data-access/calibration-corrections-api';
import { CourseChallengesCalibrationService } from '../../data-access/course-challenges-api';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  ChallengeCalibrationService,
  IdempotencyKeys,
  mayRetry,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import { ReviewDimension } from '../../ui/review-case-card/review-case-card.component';
import { RunCaseCardComponent } from '../../ui/run-case-card/run-case-card.component';

/** What is known of an approved run: whether it rules the course, a challenge, or nothing yet. */
type PassedStatus = 'platform' | 'active' | 'challenge' | 'pending' | 'unknown' | 'checking';

/**
 * Follow-up of one calibration run (`/courses/:cohortId/ai-consumption/calibration/runs/:runId`):
 * how far it got and how it ended, in plain words. A passed run is already the course's
 * calibration; one that did not pass says why (what the backend sent) and goes back to the review
 * of the draft it came from.
 *
 * Once a course run is finished it lists its cases, the unstable ones first, and fixes a score:
 * edit a reference score, accept the model's (one case or all) or evaluate a case again. Each
 * action creates a derived run and the page goes to follow it. A change of more than 20 points
 * waits for the teacher's explicit confirmation before it is sent again.
 *
 * It follows the run until it finishes (every 3 s for a minute, then every 10 s).
 */
@Component({
  selector: 'app-calibration-run-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericProgress,
    GenericSkeleton,
    RouterLink,
    RunCaseCardComponent,
    TPipe,
  ],
  templateUrl: './calibration-run-page.component.html',
  styleUrl: './calibration-run-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationRunPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly challengeApi = inject(ChallengeCalibrationService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly corrections = inject(CalibrationCorrectionsService);
  private readonly runsApi = inject(CourseCalibrationRunsService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly challengesApi = inject(CourseChallengesCalibrationService);
  /** One key per correction: a retry after a lost answer replays it instead of repeating it. */
  private readonly keys = new IdempotencyKeys();
  private readonly calibration = inject(CALIBRATION_SCOPE, { optional: true });
  private readonly flow = this.calibration?.flow ?? null;

  /** Whose run it is; the admin's routes say `platform`. */
  readonly scope = input<'course' | 'platform'>('course');
  /** Route param. */
  readonly runId = input.required<string>();
  /** The draft this run came from (query param), to go back to its review. */
  readonly draft = input<string | undefined>(undefined);
  /** Query params of a derived run (see `derivedRunQuery`): the run it comes from... */
  readonly parent = input<string | undefined>(undefined);
  /** ...how many cases it evaluates with the model... */
  readonly reevaluating = input<string | undefined>(undefined);
  /** ...and whether a reference score is the model's own. */
  readonly noHumanRef = input<string | undefined>(undefined);

  readonly platform = computed(() => this.scope() === 'platform' && this.flow !== null);
  readonly courseId = computed(() => (this.platform() ? undefined : this.facade.cohort()?.id));
  readonly canWrite = computed(() => this.facade.canWrite());
  private readonly courseRun = this.challengeApi.runResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, runId: this.runId() } : undefined;
  }, QUIET_WIRE);
  private readonly platformRun = this.flow?.run(() => (this.platform() ? this.runId() : undefined));
  /** The page shows a failed read of the run itself (the course's, or the platform's). */
  readonly run = {
    value: computed(() => (this.platform() ? this.platformRun?.value() : this.courseRun.value())),
    error: computed(() => (this.platform() ? this.platformRun?.error() : this.courseRun.error())),
    isLoading: computed(() =>
      this.platform() ? !!this.platformRun?.isLoading?.() : this.courseRun.isLoading(),
    ),
    reload: (): void =>
      void (this.platform() ? this.platformRun?.reload() : this.courseRun.reload()),
  };

  /** What the page knows of the run it comes from, when a correction created it. */
  readonly derived = computed(() =>
    derivedRunInfo({
      parent: this.parent(),
      reevaluating: this.reevaluating(),
      noHumanRef: this.noHumanRef(),
    }),
  );
  readonly parentLink = computed(() => {
    const parent = this.derived()?.parent;
    const courseId = this.courseId();
    return parent && courseId
      ? this.router.parseUrl(
          `/courses/${courseId}/ai-consumption/calibration/runs/${encodeURIComponent(parent)}${
            this.draft() ? `?draft=${encodeURIComponent(this.draft() ?? '')}` : ''
          }`,
        )
      : null;
  });

  readonly current = computed(() => this.run.value());
  readonly finished = computed(() => {
    const run = this.current();
    return !!run && isFinalRun(run.state);
  });
  readonly passed = computed(() => this.current()?.state === 'PASSED');
  /**
   * Where an approved course run stands. The run itself does not say whether it was activated, so
   * the page reads what the course (`/active-calibration`) and its challenges say about it.
   */
  private readonly activeCalibration = this.runsApi.activeResource(
    () => (this.passed() && !this.platform() ? this.courseId() : undefined),
    QUIET_WIRE,
  );
  private readonly challengeCalibrations = this.challengesApi.challengesResource(() =>
    this.passed() && !this.platform() ? this.courseId() : undefined,
  );
  private readonly challengeTitles = this.challengesApi.titlesResource(() =>
    this.passed() && !this.platform() ? this.courseId() : undefined,
  );

  /** The challenge this approved run governs on its own (not the course's calibration), if any. */
  readonly governedChallenge = computed(() =>
    this.challengeCalibrations
      .value()
      ?.challenges.find(
        item => item.calibration_run_id === this.runId() && item.governing !== 'INHERITS',
      ),
  );

  /** What the "approved" callout says: from the real state, never assumed. */
  readonly passedStatus = computed<PassedStatus>(() => {
    if (this.platform()) return 'platform';
    if (this.activeCalibration.value()?.calibration_run_id === this.runId()) return 'active';
    if (this.governedChallenge()) return 'challenge';
    if (this.activeCalibration.isLoading() || this.challengeCalibrations.isLoading()) {
      return 'checking';
    }
    // A course without an active calibration answers 404: that is "not active", not a failure.
    const activeError = this.activeCalibration.error();
    const unreadable =
      (!!activeError && !isNotFound(activeError)) || !!this.challengeCalibrations.error();
    return unreadable ? 'unknown' : 'pending';
  });
  /** The name of the challenge it governs, when Roadmap gives it. */
  readonly governedChallengeName = computed(() => {
    const id = this.governedChallenge()?.challenge_id;
    return (id ? this.challengeTitles.value()?.get(id) : undefined) ?? '';
  });

  /** A run that ended without becoming the calibration: it did not pass, failed, expired or stopped. */
  readonly notPassed = computed(() => this.finished() && !this.passed());

  /** Why it did not pass, as the backend says it: the technical detail or the verdict text. */
  readonly reason = computed(() => {
    const run = this.current();
    return (run?.failure_detail ?? run?.reason ?? '').trim();
  });

  readonly backHref = computed(() => {
    if (this.platform()) return this.calibration?.launchLink().join('/') ?? '/admin/llm/golden-set';
    const base = `/courses/${this.courseId() ?? ''}/ai-consumption/calibration`;
    return this.draft() ? `${base}/review/${this.draft()}` : base;
  });
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));

  /** How far the run got, from 0 to 100. */
  readonly progressValue = computed(() => {
    const run = this.current();
    if (!run) return 0;
    return run.progress ?? (run.state === 'PASSED' ? 100 : 0);
  });

  /** Corrections exist for the course's runs that ended with a verdict (the server says 409 otherwise). */
  readonly canCorrect = computed(() => {
    const state = this.current()?.state;
    return !this.platform() && (state === 'PASSED' || state === 'FAILED');
  });

  private readonly goldenSet = this.goldenSetsApi.detailResource(() => {
    const courseId = this.courseId();
    const versionId = this.current()?.golden_set_version_id;
    return courseId && versionId && this.canCorrect() ? { courseId, versionId } : undefined;
  }, QUIET_WIRE);
  private readonly rubric = this.rubricsApi.rubricResource(() => {
    const courseId = this.courseId();
    const versionId = this.current()?.rubric_version_id;
    return courseId && versionId && this.canCorrect() ? { courseId, versionId } : undefined;
  }, QUIET_WIRE);
  private readonly metrics = this.runsApi.metricsResource(() => {
    const courseId = this.courseId();
    return courseId && this.canCorrect() ? { courseId, runId: this.runId() } : undefined;
  }, QUIET_WIRE);

  /** The cases of the run could not be read: the page says so and offers to read them again. */
  readonly casesFailed = computed(
    () => !!(this.goldenSet.error() ?? this.metrics.error()) && !this.goldenSet.value(),
  );
  readonly casesLoading = computed(
    () =>
      this.canCorrect() && !this.casesFailed() && !(this.goldenSet.value() && this.metrics.value()),
  );

  readonly dimensions = computed<ReviewDimension[]>(() => {
    const fromRubric = this.rubric.value()?.dimensions ?? [];
    if (fromRubric.length) {
      return fromRubric.map(item => ({
        key: item.key,
        name: item.label ?? item.criterion ?? item.key,
      }));
    }
    return caseDimensionKeys(this.goldenSet.value()).map(key => ({ key, name: key }));
  });

  /** Every case with the model's scores, the unstable ones first (they are what to look at). */
  readonly cases = computed(() => {
    const unstable = unstableCaseIds(this.metrics.value()?.metrics);
    const rows = [...(this.goldenSet.value()?.cases ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((item: GoldenSetCase, index) => ({
        item,
        number: index + 1,
        unstable: unstable.has(item.id),
        model: modelScoresOf(this.metrics.value()?.metrics, item.id),
      }));
    return rows.sort((a, b) => Number(b.unstable) - Number(a.unstable) || a.number - b.number);
  });
  readonly unstableCount = computed(() => this.cases().filter(row => row.unstable).length);
  readonly anyEvaluated = computed(() =>
    this.cases().some(row => Object.keys(row.model).length > 0),
  );

  readonly busy = signal(false);
  readonly problem = signal<CorrectionProblem | null>(null);
  /** The case whose edit failed: its problem shows on its own card, where the teacher is looking. */
  readonly problemCaseId = signal<string | null>(null);
  /** The dimension the server says holds the invalid score, if it names one. */
  readonly problemField = signal<string | null>(null);
  /** A change above 20 points waits here for the teacher's explicit yes. */
  readonly pending = signal<{ differences: ScoreDifference[]; resend: () => void } | null>(null);

  /**
   * The differences to confirm, numbered as the teacher sees the cases on the cards (from 1). The
   * server sends the case's position in the golden set, which starts at 0.
   */
  readonly pendingDifferences = computed(() => {
    const numbers = new Map(this.cases().map(row => [row.item.order, row.number]));
    return (this.pending()?.differences ?? []).map(difference => ({
      ...difference,
      number:
        difference.caseOrder === null
          ? null
          : (numbers.get(difference.caseOrder) ?? difference.caseOrder + 1),
    }));
  });

  reloadCases(): void {
    this.goldenSet.reload();
    this.metrics.reload();
    this.rubric.reload();
  }

  /** @param scores every dimension of the case, as edited */
  correctCase(caseId: string, scores: Record<string, number>): void {
    this.apply(
      `correct|${caseId}|${JSON.stringify(scores)}`,
      (courseId, confirm, key) =>
        this.corrections.correctReferenceScores(
          courseId,
          this.runId(),
          caseId,
          scores,
          confirm,
          key,
        ),
      false,
      caseId,
    );
  }

  acceptCase(caseId: string): void {
    this.apply(`accept|${caseId}`, (courseId, confirm, key) =>
      this.corrections.acceptCaseModelScores(courseId, this.runId(), caseId, confirm, key),
    );
  }

  acceptAll(): void {
    this.apply('accept-all', (courseId, confirm, key) =>
      this.corrections.acceptAllModelScores(courseId, this.runId(), confirm, key),
    );
  }

  retryCase(caseId: string): void {
    this.apply(`retry|${caseId}`, (courseId, _confirm, key) =>
      this.corrections.retryCase(courseId, this.runId(), caseId, key),
    );
  }

  reVerdict(): void {
    this.apply('re-verdict', (courseId, _confirm, key) =>
      this.corrections.reVerdict(courseId, this.runId(), key),
    );
  }

  /** The teacher saw the differences and confirmed them: the same request goes out with confirm. */
  confirmPending(): void {
    const pending = this.pending();
    this.pending.set(null);
    pending?.resend();
  }

  cancelPending(): void {
    this.pending.set(null);
  }

  /**
   * Sends a correction (one at a time) and follows the derived run it creates. A 409 that asks to
   * confirm keeps what was asked; any other failure is said in words and nothing is repeated.
   */
  private apply(
    intent: string,
    send: (courseId: string, confirm: boolean, key: string) => Observable<ScoreCorrectionRun>,
    confirm = false,
    caseId: string | null = null,
  ): void {
    const courseId = this.courseId();
    if (!courseId || this.busy() || !this.canWrite() || !this.canCorrect()) return;
    this.busy.set(true);
    this.problem.set(null);
    this.problemCaseId.set(null);
    this.problemField.set(null);
    this.pending.set(null);
    this.keys
      .send(`${this.runId()}|${intent}|${confirm}`, key => send(courseId, confirm, key))
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: derived => this.followDerived(courseId, derived),
        error: (failure: unknown) => {
          const differences = confirmationDifferences(failure);
          if (differences) {
            this.pending.set({
              differences,
              resend: () => this.apply(intent, send, true, caseId),
            });
            return;
          }
          this.problem.set(correctionProblem(failure));
          this.problemCaseId.set(caseId);
          this.problemField.set(correctionInvalidField(failure));
        },
      });
  }

  private followDerived(courseId: string, derived: ScoreCorrectionRun): void {
    void this.router.navigate(
      ['/courses', courseId, 'ai-consumption', 'calibration', 'runs', derived.run_id],
      { queryParams: derivedRunQuery(derived, this.draft()) },
    );
  }

  /** When the page started following the run, to slow the polling down. */
  private pollingSince = 0;

  constructor() {
    // An approved run (also one derived from a correction) may have just become the course's
    // calibration: the shared scope reads it again so the hub never keeps showing "inactive".
    effect(() => {
      if (this.passed() && !this.platform()) untracked(() => this.calibration?.reloadState());
    });
    // The follow-up of another run (a derived one) starts from a clean page.
    effect(() => {
      this.runId();
      untracked(() => {
        this.busy.set(false);
        this.problem.set(null);
        this.problemCaseId.set(null);
        this.problemField.set(null);
        this.pending.set(null);
      });
    });
    effect(onCleanup => {
      const run = this.current();
      if (!run || isFinalRun(run.state)) {
        this.pollingSince = 0;
        return;
      }
      // A failure that asking again will not fix (a 403 or a 404) stops polling.
      const failure = this.run.error();
      if (this.run.isLoading() || (failure && !mayRetry(failure))) return;
      if (this.pollingSince === 0) this.pollingSince = Date.now();
      const timer = setTimeout(
        () => this.run.reload(),
        nextPollDelay(Date.now() - this.pollingSince),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** @returns the run's state with text, never color alone */
  stateText(): string {
    const run = this.current();
    if (!run) return '';
    return run.state === 'RUNNING'
      ? this.i18n.t('calibrationFlow.run.running', { progress: run.progress ?? 0 })
      : translateOr(this.i18n, `calibrationFlow.run.state.${run.state}`, 'common.unknownValue');
  }

  stateTone(): Tone {
    const run = this.current();
    return run ? runTone(run.state) : 'neutral';
  }

  /** @param value an ISO instant @returns it with the configured regional format, or a dash */
  date(value: string | undefined): string {
    return value ? this.regionalFormat.dateTime(value) : '—';
  }
}
