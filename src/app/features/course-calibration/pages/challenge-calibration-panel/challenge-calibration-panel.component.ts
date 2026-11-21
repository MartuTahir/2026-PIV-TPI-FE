import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CalibrationErrorCode,
  calibrationErrorCode,
  CalibrationRun,
  ChallengeOverlay,
  formatScore,
  isFinalRun,
  isNotFound,
  MAX_FINAL_MAE,
  MAX_INDIVIDUAL_ERROR,
  meetsPar14,
  nextPollDelay,
} from '../../data-access/calibration.models';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  IdempotencyKeys,
  mayRetry,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';

/** Where the teacher is in "use an own calibration". */
type OwnStep = 'idle' | 'golden-set' | 'ready' | 'running' | 'finished';

/** The requests of the panel: the button of the one running shows the busy text. */
type PanelAction = 'draft' | 'goldenSet' | 'start' | 'activate' | 'inherit' | 'rebase';

/** Codes this panel explains, with their i18n key; anything else gets the generic text. */
const EXPLAINED_CODES: Partial<Record<CalibrationErrorCode, string>> = {
  CALIBRATION_REBASE_REQUIRED: 'rebaseRequired',
  CALIBRATION_CHALLENGE_LOCKED: 'challengeLocked',
  CALIBRATION_OVERLAY_CHANGE_UNSUPPORTED: 'overlayChangeUnsupported',
  CALIBRATION_MODEL_NOT_SELECTED: 'modelNotSelected',
  CALIBRATION_RUN_NOT_PASSED: 'runNotPassed',
  CALIBRATION_CHALLENGE_DRAFT_REQUIRED: 'draftRequired',
  CALIBRATION_VERSIONS_NOT_PUBLISHED: 'versionsNotPublished',
};

/**
 * The calibration of one challenge: its own, or the course's one it inherits (D-07 to D-11).
 * Today a challenge's own calibration can only replace the Golden Set; a challenge with graded
 * attempts keeps the calibration they started with.
 */
@Component({
  selector: 'app-challenge-calibration-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericProgress,
    GenericSelect,
    GenericSkeleton,
    RouterLink,
    TPipe,
  ],
  templateUrl: './challenge-calibration-panel.component.html',
  styleUrl: './challenge-calibration-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCalibrationPanelComponent {
  private readonly challenges = inject(ChallengeCalibrationService);
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly goldenSets = inject(CourseGoldenSetsService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();
  readonly challengeId = input.required<string>();
  /**
   * Writes are hidden without write permission (the backend answers 403 anyway). It defaults to
   * read-only, so a host that forgets to pass it never shows writes to a read-only teacher.
   */
  readonly canWrite = input(false);

  readonly maxMae = MAX_FINAL_MAE;
  readonly maxError = MAX_INDIVIDUAL_ERROR;

  readonly governing = this.challenges.governingResource(() => ({
    courseId: this.courseId(),
    challengeId: this.challengeId(),
  }));
  /** A failed read shows the panel's error state; a 404 only means "none yet". */
  readonly active = this.runs.activeResource(() => this.courseId(), QUIET_WIRE);
  readonly goldenSetVersions = this.goldenSets.goldenSetsResource(() => this.courseId());

  /** The challenge this panel works on; every step below starts over when it changes. */
  private readonly target = computed(() => `${this.courseId()}|${this.challengeId()}`);

  readonly step = linkedSignal<string, OwnStep>({ source: this.target, computation: () => 'idle' });
  readonly overlay = linkedSignal<string, ChallengeOverlay | null>({
    source: this.target,
    computation: () => null,
  });
  readonly selectedGoldenSet = linkedSignal<string, string>({
    source: this.target,
    computation: () => '',
  });
  readonly run = linkedSignal<string, CalibrationRun | null>({
    source: this.target,
    computation: () => null,
  });
  readonly busy = linkedSignal<string, boolean>({ source: this.target, computation: () => false });
  /** Which action `busy` is running: its button shows the busy text, the others only wait. */
  private readonly action = signal<PanelAction | null>(null);

  /** @param action a button of the panel @returns whether that action is the one running */
  running(action: PanelAction): boolean {
    return this.busy() && this.action() === action;
  }
  readonly problem = linkedSignal<string, CalibrationErrorCode | 'GENERIC' | null>({
    source: this.target,
    computation: () => null,
  });
  readonly confirmingInherit = linkedSignal<string, boolean>({
    source: this.target,
    computation: () => false,
  });
  /** Last outcome, read by the live region. */
  readonly announcement = linkedSignal<string, string>({
    source: this.target,
    computation: () => '',
  });
  /**
   * A write answered that the course has no active calibration. It clears itself when the
   * course's active calibration changes (another tab activated one).
   */
  private readonly courseWithoutCalibration = linkedSignal({
    source: () => this.active.value()?.calibration_run_id,
    computation: () => false,
  });
  private followStartedAt = 0;
  /** The run being checked; set on the first check, so the start answer is the first state. */
  private readonly checkedRunId = linkedSignal<string, string | null>({
    source: this.target,
    computation: () => null,
  });
  /** The checks of the followed run: polled, and a lost check says so in the panel. */
  readonly checkedRun = this.challenges.runResource(() => {
    const runId = this.checkedRunId();
    return runId ? { courseId: this.courseId(), runId } : undefined;
  }, QUIET_WIRE);
  /**
   * The checks of the run fail in a way that asking again will not fix (a 403 or a 404): polling
   * stops, and the teacher can check again by hand.
   */
  readonly runCheckLost = computed(() => {
    const failure = this.checkedRun.error();
    return !!failure && !mayRetry(failure);
  });
  /** The current draft, read only when the server asked to rebase it. */
  readonly draft = this.challenges.draftResource(() =>
    this.problem() === 'CALIBRATION_REBASE_REQUIRED'
      ? { courseId: this.courseId(), challengeId: this.challengeId() }
      : undefined,
  );
  /** The rebase needs the draft's current revision. */
  readonly rebaseReady = computed(() => this.draft.value() !== undefined);
  /** The run start keeps its Idempotency-Key while a retry may repeat it. */
  private readonly startKeys = new IdempotencyKeys();

  /** The course's active calibration run; a 404 only means there is none yet. */
  readonly activeRunId = computed(() =>
    this.active.error() ? null : (this.active.value()?.calibration_run_id ?? null),
  );

  /** The status could not be read (anything but the 404 of "none yet"). */
  readonly failed = computed(
    () => !!this.governing.error() || (!!this.active.error() && !isNotFound(this.active.error())),
  );

  readonly loading = computed(
    () =>
      (this.governing.isLoading() && !this.governing.value()) ||
      (this.active.isLoading() && !this.active.value() && !this.active.error()),
  );

  readonly source = computed(() => this.governing.value()?.source ?? null);

  /** D-07: without an active course calibration there is nothing to inherit or build on. */
  readonly withoutCourseCalibration = computed(
    () =>
      this.courseWithoutCalibration() ||
      this.source() === 'NONE' ||
      (!this.active.isLoading() && isNotFound(this.active.error())),
  );

  /** Inherits a course calibration other than the active one (locked or not migrated). */
  readonly inheritsOlderVersion = computed(() => {
    const governing = this.governing.value();
    const active = this.activeRunId();
    return (
      governing?.source === 'COURSE' &&
      !!governing.calibration_run_id &&
      !!active &&
      governing.calibration_run_id !== active
    );
  });

  readonly goldenSetOptions = computed<GenericSelectOption[]>(() =>
    (this.goldenSetVersions.value()?.items ?? [])
      .filter(version => version.state === 'PUBLISHED')
      .map(version => ({
        value: version.id,
        label: this.i18n.t('courses.calibration.challenge.goldenSetOption', {
          name: version.name,
          version: version.version,
        }),
      })),
  );

  readonly runPassed = computed(() => this.run()?.state === 'PASSED');
  readonly runMeetsPar14 = computed(() => {
    const run = this.run();
    return run ? meetsPar14(run) : false;
  });

  readonly problemKey = computed(() => {
    const code = this.problem();
    if (!code) {
      return null;
    }
    const key = code === 'GENERIC' ? 'generic' : EXPLAINED_CODES[code];
    return `courses.calibration.challenge.errors.${key}`;
  });

  constructor() {
    // Check the run again until it ends: every 3 s for a minute, then every 10 s.
    // Leaving the tab clears the timer.
    effect(onCleanup => {
      const run = this.run();
      if (!run || isFinalRun(run.state) || this.checkedRun.isLoading() || this.runCheckLost()) {
        return;
      }
      const first = this.checkedRunId() !== run.id;
      const timer = setTimeout(
        () => untracked(() => (first ? this.checkedRunId.set(run.id) : this.checkedRun.reload())),
        nextPollDelay(Date.now() - this.followStartedAt),
      );
      onCleanup(() => clearTimeout(timer));
    });
    // A check of the followed run updates it; a check of a run no longer followed is dropped.
    // A failed check keeps the run as it was; the next tick asks again unless it cannot pass.
    effect(() => {
      const checked = this.checkedRun.value();
      untracked(() => {
        if (!checked || checked.id !== this.run()?.id || isFinalRun(this.run()!.state)) {
          return;
        }
        this.run.set(checked);
        if (isFinalRun(checked.state)) {
          this.step.set('finished');
          this.announce(
            checked.state === 'PASSED'
              ? 'courses.calibration.challenge.announce.passed'
              : 'courses.calibration.challenge.announce.failed',
          );
        }
      });
    });
  }

  /** "Usar una calibración propia": the draft starts from the course's active calibration. */
  useOwn(): void {
    const baseline = this.activeRunId();
    if (!baseline) {
      this.courseWithoutCalibration.set(true);
      return;
    }
    this.perform(
      'draft',
      this.challenges.createDraft(this.courseId(), this.challengeId(), baseline),
      overlay => {
        this.overlay.set(overlay);
        this.selectedGoldenSet.set(overlay.goldenSetVersionId ?? '');
        this.step.set('golden-set');
      },
    );
  }

  /** @param id published course Golden Set picked in the selector */
  pickGoldenSet(id: string): void {
    this.selectedGoldenSet.set(id);
  }

  /** Replaces the challenge's Golden Set: the only change allowed today. */
  applyGoldenSet(): void {
    const id = this.selectedGoldenSet();
    if (!id) {
      return;
    }
    this.perform(
      'goldenSet',
      this.challenges.useGoldenSet(this.courseId(), this.challengeId(), id),
      overlay => {
        this.overlay.set(overlay);
        this.step.set('ready');
        this.announce('courses.calibration.challenge.announce.goldenSetSaved');
      },
    );
  }

  /** "Calibrar el desafío": one run, followed until it ends. */
  startRun(): void {
    // The intent includes the Golden Set: after a lost answer and a new Golden Set, the retry
    // must start a new run instead of replaying the one of the previous set.
    const courseId = this.courseId();
    const challengeId = this.challengeId();
    const request = this.startKeys.send(
      `${courseId}|${challengeId}|${this.overlay()?.goldenSetVersionId ?? ''}`,
      key => this.challenges.start(courseId, challengeId, key),
    );
    this.perform('start', request, run => {
      this.followStartedAt = Date.now();
      this.run.set(run);
      this.step.set(isFinalRun(run.state) ? 'finished' : 'running');
      this.announce('courses.calibration.challenge.announce.started');
    });
  }

  /** "Hacer que rija": the passed run governs the challenge from now on. */
  activate(): void {
    const run = this.run();
    if (!run) {
      return;
    }
    this.perform(
      'activate',
      this.challenges.activate(this.courseId(), this.challengeId(), run.id),
      () => {
        this.reset();
        this.governing.reload();
        this.announce('courses.calibration.challenge.announce.activated');
      },
    );
  }

  askInherit(): void {
    this.confirmingInherit.set(true);
  }

  cancelInherit(): void {
    this.confirmingInherit.set(false);
  }

  /** "Volver a heredar la del curso": reversible, so an inline confirmation is enough. */
  inherit(): void {
    this.perform('inherit', this.challenges.inherit(this.courseId(), this.challengeId()), () => {
      this.confirmingInherit.set(false);
      this.reset();
      this.governing.reload();
      this.announce('courses.calibration.challenge.announce.inherited');
    });
  }

  /** "Actualizar borrador": moves the draft onto the course's current active calibration. */
  rebase(): void {
    const baseline = this.activeRunId();
    if (!baseline) {
      this.courseWithoutCalibration.set(true);
      return;
    }
    const draft = this.draft.value();
    if (!draft) {
      // The draft could not be read: say why instead of waiting for it.
      if (this.draft.error()) {
        this.fail(this.draft.error());
      }
      return;
    }
    this.perform(
      'rebase',
      this.challenges.rebase(this.courseId(), this.challengeId(), baseline, draft.revision),
      overlay => {
        this.overlay.set(overlay);
        this.step.set('ready');
        this.announce('courses.calibration.challenge.announce.rebased');
      },
    );
  }

  retry(): void {
    // The reloads decide again whether the course has an active calibration.
    this.courseWithoutCalibration.set(false);
    this.governing.reload();
    this.active.reload();
  }

  /** Checks the followed run again after its checks stopped. */
  checkRunAgain(): void {
    this.checkedRun.reload();
  }

  /** After a failed or out-of-tolerance run, the only next step is another run. */
  runAgain(): void {
    this.run.set(null);
    this.checkedRunId.set(null);
    this.step.set('ready');
  }

  /** An answer that arrives after the panel moved to another challenge is dropped. */
  private perform<T>(action: PanelAction, request: Observable<T>, done: (value: T) => void): void {
    const target = this.target();
    this.action.set(action);
    this.busy.set(true);
    this.problem.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        if (this.target() !== target) {
          return;
        }
        this.busy.set(false);
        done(value);
      },
      error: (failure: unknown) => {
        if (this.target() === target) {
          this.fail(failure);
        }
      },
    });
  }

  private fail(failure: unknown): void {
    this.busy.set(false);
    // A confirmation left open would hide the error that explains the failure.
    this.confirmingInherit.set(false);
    const code = calibrationErrorCode(failure);
    if (code === 'CALIBRATION_PRECONDITION_REQUIRED') {
      this.courseWithoutCalibration.set(true);
      return;
    }
    this.problem.set(code && EXPLAINED_CODES[code] ? code : 'GENERIC');
  }

  private reset(): void {
    this.step.set('idle');
    this.overlay.set(null);
    this.run.set(null);
    this.checkedRunId.set(null);
    this.selectedGoldenSet.set('');
  }

  private announce(key: string): void {
    this.announcement.set(this.i18n.t(key));
  }

  /** @param value a PAR-14 number @returns it with up to two decimals in the active language */
  score(value: number | undefined): string {
    return formatScore(value, this.i18n.locale());
  }
}
