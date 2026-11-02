import { NgTemplateOutlet, formatDate } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  AccentService,
  AppearanceService,
  GenericButton,
  GenericCallout,
  GenericStatusLabel,
  PaletteService,
  ThemeService,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import { AssessmentSessionStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import {
  PairingFailureView,
  describePairingFailure,
  describeSessionStatus,
} from '../../data-access/assessment-pairing-messages';
import { AssessmentPairingService } from '../../data-access/assessment-pairing.service';
import { formatTimeLeft, timeLeftUntil } from '../../data-access/deadline-time-left';
import { DOCKER_DIAGNOSTICS, dockerRunTroubles } from '../../data-access/docker-run-help';
import { deriveLaunchState, isAppConnected, isInstantPassed } from '../../data-access/launch-state';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { mandatoryConditionKind } from '../../data-access/mandatory-conditions';
import { launchIntroSummary } from '../../data-access/launch-intro-summary';
import { LaunchWizardProgressService } from '../../data-access/launch-wizard-progress.service';
import { rendersStatementAsMarkdown } from '../../data-access/statement-preview';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';
import {
  RunCommandResult,
  RunCommandShell,
  buildPullCommand,
  buildRunCommand,
} from '../../data-access/run-command';
import { ViewportService } from '../../data-access/viewport.service';
import { knownWorkspaceStatus, sessionPollIntervalMs } from '../../data-access/workspace-status';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';
import { LaunchShellOption } from '../../ui/launch-flow/launch-flow.component';
import { LaunchBriefChip, challengeBriefChips } from '../../ui/launch-hero/launch-hero.component';
import { LaunchWizardComponent } from '../../ui/launch-wizard/launch-wizard.component';
import { WorkspaceChipComponent } from '../../ui/workspace-chip/workspace-chip.component';
import { GradeReviewNoticeComponent } from '../../retest/ui/grade-review-notice/grade-review-notice.component';

/** Session status tones mapped to the tones of the kit status label. */
const STATUS_LABEL_TONES = {
  neutral: 'neutral',
  success: 'success',
  gold: 'warning',
  danger: 'danger',
} as const;

/**
 * How often the desktop session status is read while the page is open (SWF-005). While the
 * repository is still being created the page reads it faster (see `sessionPollIntervalMs`).
 */
export const SESSION_STATUS_POLL_MS = 10_000;

/** Shells the page offers (Windows only for now). */
export const SHELL_IDS: readonly RunCommandShell[] = ['powershell', 'cmd'];

/**
 * Launch page of a practical attempt (G05-HU-57, SWF-003 to SWF-008). Coding is done in the
 * desktop assessment app, which the student starts as a Docker image: this page says what to
 * solve (challenge title, facts, deadline and statement), requests a one-time pairing code and
 * shows the `docker pull` and `docker run` that start the app with it, the code itself (to type it
 * in the app when it expired), what to do when the console prints an error, the requirements, what
 * is recorded and the status of the desktop session. It never edits nor submits code.
 *
 * The title and the statement come from the attempt detail and the facts from the challenge; none
 * of them is needed to launch, so a failed read only hides them.
 *
 * Top to bottom: the challenge (hero and statement), the launch panel with the session status in
 * its header, and the help.
 */
@Component({
  selector: 'app-attempt-launch-page',
  imports: [
    DesktopOnlyNoticeComponent,
    GenericButton,
    GenericCallout,
    GenericStatusLabel,
    GradeReviewNoticeComponent,
    LaunchWizardComponent,
    NgTemplateOutlet,
    TPipe,
    WorkspaceChipComponent,
  ],
  template: `
    <section class="page launch">
      <tpi-grade-review-notice [attemptId]="attemptId()" />
      @if (!isDesktop()) {
        <app-desktop-only-notice />
      } @else if (!validAttempt()) {
        <generic-callout tone="danger" [title]="'attemptLaunch.notOpenTitle' | t">
          <p>{{ 'attemptLaunch.notOpenBody' | t }}</p>
        </generic-callout>
      } @else {
        @if (firstLanguageDownload()) {
          <p class="launch-note" role="status">{{ 'attemptLaunch.firstLanguageDownload' | t }}</p>
        }

        @if (failure(); as fail) {
          <generic-callout tone="danger" [title]="'attemptLaunch.requestFailedTitle' | t">
            <p>{{ fail.message }}</p>
          </generic-callout>
        }

        <!--
          A failed repository is final for this attempt (C3): there is nothing to launch, so the
          panel gives way to the callout instead of inviting a code that cannot work. The session
          status stays visible next to it.
        -->
        @if (workspaceFailed()) {
          <generic-callout tone="danger" [title]="'workspaceStatus.failedTitle' | t">
            <p>{{ 'workspaceStatus.failedBody' | t }}</p>
            <generic-button
              #startAgainButton
              action
              variant="primary"
              size="sm"
              (click)="startAgain()"
              data-testid="workspace-start-again"
            >
              {{ 'workspaceStatus.failedAction' | t }}
            </generic-button>
            <generic-button
              action
              variant="secondary"
              size="sm"
              [disabled]="checkingWorkspace()"
              (click)="recheckWorkspace()"
              data-testid="workspace-recheck"
            >
              {{
                (checkingWorkspace()
                  ? 'workspaceStatus.failedChecking'
                  : 'workspaceStatus.failedRecheck'
                ) | t
              }}
            </generic-button>
          </generic-callout>
          <ng-container [ngTemplateOutlet]="sessionStatus" />
        } @else {
          <app-launch-wizard
            [heading]="title()"
            [titleLoading]="titleLoading()"
            [facts]="summary.facts()"
            [helpers]="summary.helpers()"
            [introStatement]="summary.statement()"
            [statement]="statement()"
            [markdown]="statementIsMarkdown()"
            [statementLoading]="detailLoading()"
            [statementFailed]="detailFailed()"
            [mandatoryKind]="mandatoryKind()"
            [resumeStage]="resumeStage()"
            [deadlineLeft]="deadlineLeft()"
            [deadlineClose]="deadlineClose()"
            [chips]="chips()"
            [repoStatus]="workspaceStatus()"
            [state]="launchState()"
            [shell]="shell()"
            [shells]="shells()"
            [pullCommand]="pullCommand()"
            [runCommand]="runCommand()"
            [code]="visibleCode()"
            [canRequest]="canRequest()"
            [troubles]="troubles()"
            [diagnostics]="diagnostics"
            [showPairing]="pairingApplies()"
            [pairingCode]="pairingCode()"
            (requestCode)="requestCode()"
            (shellChange)="shell.set($event)"
            (codeExpired)="timerExpired.set(true)"
            (stageChange)="wizardProgress.save(challengeIdOfAttempt(), $event)"
          >
            <div launchStatus>
              <ng-container [ngTemplateOutlet]="sessionStatus" />
            </div>
          </app-launch-wizard>
        }
      }

      <ng-template #sessionStatus>
        <div class="launch-status">
          <p class="tpi-sr-only">{{ 'attemptLaunch.statusTitle' | t }}</p>
          <!--
            Only the status sentence goes in the live region: the last signal time and the
            deadline change on their own and must never be announced.
          -->
          <div class="status-pill" aria-live="polite" [attr.data-tone]="statusTone()">
            <generic-status-label
              [label]="statusView().label"
              [tone]="statusTone()"
              data-testid="session-status"
            />
          </div>
          @if (workspaceStatus(); as workspace) {
            <app-workspace-chip [status]="workspace" />
          }
          <!-- Outside the live region on purpose: it changes on its own and is never announced. -->
          @if (lastSignalText(); as lastSignal) {
            <p class="launch-signal" data-testid="last-signal">
              {{ 'attemptLaunch.lastSignal' | t: { time: lastSignal } }}
            </p>
          }
          <!-- The poll is quiet: when it fails, this sentence says the status may be old. -->
          @if (statusStale()) {
            <p class="launch-signal" data-testid="status-stale">
              {{ 'attemptLaunch.statusStale' | t }}
            </p>
          }
        </div>
      </ng-template>
    </section>
  `,
  styleUrl: './attempt-launch-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptLaunchPageComponent {
  private readonly theme = inject(ThemeService);
  private readonly appearance = inject(AppearanceService);
  private readonly palette = inject(PaletteService);
  private readonly accent = inject(AccentService);
  private readonly pairing = inject(AssessmentPairingService);
  private readonly handoff = inject(PracticalLaunchHandoff);
  private readonly challenges = inject(PracticalChallengesService);
  private readonly viewport = inject(ViewportService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly startAgainButton = viewChild<GenericButton, ElementRef<HTMLElement>>(
    'startAgainButton',
    { read: ElementRef },
  );
  private workspaceWatched = false;

  /** Attempt id, bound from the `attempts/:attemptId` route parameter. */
  readonly attemptId = input<string>();

  /**
   * Unit the attempt was opened from, when the entry point provided it: the page then offers a
   * direct way back to that unit in the roadmap. Null when the course or the unit is unknown.
   */
  get roadmapLink(): readonly string[] | null {
    const courseId = this.route.snapshot.queryParamMap.get('courseId');
    const sectionId = this.route.snapshot.queryParamMap.get('sectionId');
    return courseId && sectionId ? ['/roadmap/play', courseId, sectionId] : null;
  }

  /**
   * A failed repository consumed nothing, so the way to retry is a new attempt opened from the
   * challenge itself: this leads to the unit it was opened from, or to the courses when unknown.
   */
  startAgain(): void {
    void this.router.navigate(this.roadmapLink ?? ['/courses']);
  }

  /**
   * Reads the session status again by the student's request. The contract has no attempt-level
   * retry for students (C3: retry is professor-only, at the challenge), so a failed repository is
   * final: this only confirms what the backend says and lets the page catch a state change it no
   * longer polls for. The way to really retry is `startAgain()`.
   */
  recheckWorkspace(): void {
    this.statusResource.reload();
  }

  readonly shells = computed((): readonly LaunchShellOption[] => {
    this.i18n.lang();
    return SHELL_IDS.map(id => ({
      id,
      label: id === 'cmd' ? this.i18n.t('attemptLaunch.shells.cmd') : 'PowerShell',
    }));
  });
  readonly troubles = computed(() => {
    this.i18n.lang();
    return dockerRunTroubles(this.i18n);
  });
  readonly diagnostics = DOCKER_DIAGNOSTICS.join('\n');
  readonly isDesktop = this.viewport.isDesktop;
  /*
   * Everything tied to one attempt is a linkedSignal keyed on the attempt id: the router reuses
   * this component instance when only the `:attemptId` parameter changes, and the pairing code,
   * the failure or the wait of attempt A must never show under attempt B.
   */
  readonly code = linkedSignal<string | undefined, PairingCode | null>({
    source: () => this.attemptId(),
    computation: () => null,
  });
  /** The kit countdown reported zero. A second, independent check lives in `codeExpired`. */
  protected readonly timerExpired = linkedSignal<string | undefined, boolean>({
    source: () => this.attemptId(),
    computation: () => false,
  });
  readonly failure = linkedSignal<string | undefined, PairingFailureView | null>({
    source: () => this.attemptId(),
    computation: () => null,
  });
  readonly requesting = linkedSignal<string | undefined, boolean>({
    source: () => this.attemptId(),
    computation: () => false,
  });
  readonly validAttempt = computed(() => /^[A-Za-z0-9-]{1,64}$/.test(this.attemptId() ?? ''));
  /** The attempt to read from the backend: only a valid one, on a computer. */
  private readonly activeAttemptId = computed(() =>
    this.validAttempt() && this.isDesktop() ? this.attemptId() : undefined,
  );
  /** Desktop session status, read only for a valid attempt on a computer (SWF-005). */
  private readonly statusResource = this.pairing.sessionStatusResource(() =>
    this.activeAttemptId(),
  );
  /** Title and statement of the attempt; they never gate the launch. */
  private readonly attemptResource = this.challenges.attemptContextResource(() =>
    this.activeAttemptId(),
  );
  /** Language, difficulty and modality, known once the attempt names its challenge. */
  private readonly challengeResource = this.challenges.challengeContextResource(
    () => this.attemptDetail()?.practicalChallengeId,
  );
  /** Last status read for the current attempt; a failed read keeps the previous one. */
  readonly status = linkedSignal<
    { readonly attemptId: string | undefined; readonly status: AssessmentSessionStatus | null },
    AssessmentSessionStatus | null
  >({
    source: () => ({
      attemptId: this.attemptId(),
      status: this.statusResource.hasValue() ? this.statusResource.value() : null,
    }),
    computation: (next, previous) =>
      next.status ??
      (previous !== undefined && previous.source.attemptId === next.attemptId
        ? previous.value
        : null),
  });
  /**
   * Whether the last status read failed, so the status shown is the last one known. It holds
   * while the next read is in flight, and clears with the first read that answers.
   */
  readonly statusStale = linkedSignal<
    {
      readonly attemptId: string | undefined;
      readonly failed: boolean;
      readonly answered: boolean;
    },
    boolean
  >({
    source: () => ({
      attemptId: this.attemptId(),
      failed: this.statusResource.error() !== undefined,
      answered: this.statusResource.hasValue(),
    }),
    computation: (next, previous) => {
      if (next.failed) return true;
      if (next.answered || !previous || previous.source.attemptId !== next.attemptId) return false;
      return previous.value;
    },
  });
  readonly shell = signal<RunCommandShell>('powershell');
  /** Until when the backend asked to wait before another code (rate limit). */
  private readonly waitUntilMs = linkedSignal<string | undefined, number>({
    source: () => this.attemptId(),
    computation: () => 0,
  });
  private waitTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Clock of the page: it moves on every status read, when a code arrives and every second while
   * a code is live, so the deadline sentence and the expiry of the code are never stale.
   */
  private readonly nowMs = signal(Date.now());
  /**
   * True once the student asks for another code while the app is connected: the connected
   * confirmation gives way to the new commands until the old connection drops.
   */
  private readonly connectionDismissed = linkedSignal<string | undefined, boolean>({
    source: () => this.attemptId(),
    computation: () => false,
  });

  private readonly attemptDetail = computed(() =>
    this.attemptResource.hasValue() ? this.attemptResource.value() : undefined,
  );
  private readonly challengeDetail = computed(() =>
    this.challengeResource.hasValue() ? this.challengeResource.value() : undefined,
  );
  /** The attempt detail is on its way and nothing is known yet. */
  readonly detailLoading = computed(
    () => this.attemptResource.isLoading() && this.attemptDetail() === undefined,
  );
  /** The attempt detail could not be read. */
  readonly detailFailed = computed(() => this.attemptResource.error() !== undefined);
  /** The challenge title, or a generic one while it is unknown or could not be read. */
  readonly title = computed(() => {
    this.i18n.lang();
    const title = this.attemptDetail()?.challengeTitle?.trim();
    return (title === '' ? undefined : title) ?? this.i18n.t('attemptLaunch.title');
  });
  readonly titleLoading = computed(() => this.isDesktop() && this.detailLoading());
  readonly statement = computed(() => this.attemptDetail()?.statement ?? null);
  /** The challenge type authors its statement as Markdown, so the brief renders it. */
  readonly statementIsMarkdown = computed(() =>
    rendersStatementAsMarkdown(this.challengeDetail()?.type),
  );
  /** The requirement every new attempt of this challenge is pinned to, from its exact type. */
  readonly mandatoryKind = computed(() => mandatoryConditionKind(this.challengeDetail()?.type));
  protected readonly wizardProgress = inject(LaunchWizardProgressService);
  /** The rules of the attempt, as the introduction said them; empty without the course. */
  protected readonly summary = launchIntroSummary(
    () => this.route.snapshot.queryParamMap.get('courseId') ?? undefined,
    // Known at once when the attempt comes from the preparing screen, so the statement and the
    // rules of the introduction are there from the first frame.
    () =>
      this.handoff.launchedChallengeOf(this.attemptId()) ??
      this.attemptDetail()?.practicalChallengeId,
  );
  /** Challenge of the attempt, once the attempt is read. */
  readonly challengeIdOfAttempt = computed(
    () => this.attemptDetail()?.practicalChallengeId ?? null,
  );
  /** The level the student was on while the attempt was being created, to go on from there. */
  readonly resumeStage = computed(() => {
    // Known at once when the attempt comes from the preparing screen, so the wizard never shows
    // the statement first and then jumps: the student already read it on the introduction.
    const launchedFrom = this.handoff.launchedChallengeOf(this.attemptId());
    const challengeId = launchedFrom ?? this.challengeIdOfAttempt();
    return this.wizardProgress.stage(challengeId) ?? (launchedFrom ? 1 : null);
  });
  /** Language, difficulty and modality as chips; empty until the challenge is read. */
  readonly languageCatalog = inject(LanguageCatalogService);
  readonly firstLanguageDownload = computed(() => {
    const language = this.challengeDetail()?.language;
    return !!language && language !== 'JAVA';
  });
  readonly chips = computed((): readonly LaunchBriefChip[] => {
    this.i18n.lang();
    const challenge = this.challengeDetail();
    return challenge
      ? challengeBriefChips(
          this.i18n,
          challenge,
          this.languageCatalog.definition(challenge.language).label,
        )
      : [];
  });

  /** State of the repository when the backend reports one; null (no chip) otherwise. */
  readonly workspaceStatus = computed(() => knownWorkspaceStatus(this.status()));
  /**
   * The repository failed for good: this attempt has no workspace, so the page offers no launch and
   * stops reading the status on its own (the student can still re-read it by hand).
   */
  readonly workspaceFailed = computed(() => this.workspaceStatus() === 'FAILED');
  /** True while the page is reading the status again because the student asked for it. */
  readonly checkingWorkspace = computed(() => this.statusResource.isLoading());
  /** Time between status reads: faster while the repository is being created. */
  private readonly pollMs = computed(() =>
    sessionPollIntervalMs(this.status(), SESSION_STATUS_POLL_MS),
  );
  /**
   * Whether the page reads the session status again on its own (SWF-005). Both ends are final for
   * this attempt: a closed session never reopens and a failed repository is never rebuilt, so the
   * page stops asking instead of reading forever.
   */
  private readonly pollActive = computed(
    () =>
      this.validAttempt() &&
      this.attemptId() !== undefined &&
      this.isDesktop() &&
      !this.statusView().closed &&
      !this.workspaceFailed(),
  );

  readonly statusView = computed(() => {
    this.i18n.lang();
    return describeSessionStatus(this.i18n, this.status() ?? { session: 'NONE' });
  });
  /** Tone of the session status in the kit status label. */
  protected readonly statusTone = computed(() => STATUS_LABEL_TONES[this.statusView().tone]);
  /** When the deadline falls and the time left ("30/10, 08:39 · faltan 17 días 4 h"), not a countdown. */
  readonly deadlineText = computed(() => {
    this.i18n.lang();
    const deadline = this.status()?.deadline;
    const left = this.statusView().closed ? null : timeLeftUntil(deadline, this.nowMs());
    if (!deadline || left === null) {
      return null;
    }
    return this.i18n.t('attemptLaunch.deadlineValue', {
      date: formatDate(deadline, 'dd/MM, HH:mm', this.i18n.locale()),
      left: formatTimeLeft(this.i18n, left),
    });
  });
  /** Time left until the deadline ("17 días 4 h"), for the summary of the wizard. */
  readonly deadlineLeft = computed(() => {
    this.i18n.lang();
    const left = this.statusView().closed
      ? null
      : timeLeftUntil(this.status()?.deadline, this.nowMs());
    return left === null ? null : formatTimeLeft(this.i18n, left);
  });
  /** When the deadline falls ("30/10, 08:39"), for the summary of the wizard. */
  readonly deadlineClose = computed(() => {
    const deadline = this.status()?.deadline;
    return deadline ? formatDate(deadline, 'dd/MM, HH:mm', this.i18n.locale()) : null;
  });
  /** Time of the last signal of the app (HH:mm:ss), or null when it never sent one. */
  readonly lastSignalText = computed(() => {
    this.i18n.lang();
    const signalAt = this.status()?.lastSignalAt;
    return signalAt ? formatDate(signalAt, 'HH:mm:ss', this.i18n.locale()) : null;
  });
  /**
   * The code on screen is no longer valid. The kit countdown can be paused by the student (its own
   * "Pausar" button) and then never emits `expired`, so the expiry date of the code is compared with
   * the page clock as well: whichever happens first wins.
   */
  readonly codeExpired = computed(() => {
    const current = this.code();
    return (
      this.timerExpired() || (current !== null && isInstantPassed(current.expiresAt, this.nowMs()))
    );
  });
  /** A code is on screen and still valid, so the clock must keep ticking. */
  private readonly codeLive = computed(() => this.visibleCode() !== null && !this.codeExpired());
  /** The current code, hidden once the attempt is closed or its repository failed. */
  readonly visibleCode = computed(() =>
    this.statusView().closed || this.workspaceFailed() ? null : this.code(),
  );
  /** The moment of the student, which decides what the flow shows. */
  readonly launchState = computed(() =>
    deriveLaunchState({
      closed: this.statusView().closed,
      connected: isAppConnected(this.status()) && !this.connectionDismissed(),
      hasCode: this.visibleCode() !== null,
      codeExpired: this.codeExpired(),
    }),
  );
  /** Linking an app that is already open only helps while a code is, or can be, requested. */
  readonly pairingApplies = computed(() =>
    (['empty', 'live', 'expired'] as const).some(state => state === this.launchState()),
  );
  /** The code to type in an app that is already open: only a live one. */
  readonly pairingCode = computed(() =>
    this.launchState() === 'live' ? (this.visibleCode()?.code ?? null) : null,
  );
  /**
   * The one-line `docker run` with the current code, the reason it could not be built, or null
   * without a published image.
   */
  readonly runCommand = computed((): RunCommandResult<string> | null => {
    const current = this.visibleCode();
    if (!current?.desktopImageRef) {
      return null;
    }
    const command = buildRunCommand(
      {
        imageRef: current.desktopImageRef,
        pairingCode: current.code,
        appearance: `${this.theme.theme()}:${this.appearance.appearance()}:${this.palette.palette()}:${this.accent.accent()?.slice(1) ?? 'default'}`,
      },
      this.shell(),
    );
    return command.ok ? { ok: true, value: command.value.singleLine } : command;
  });
  /** The `docker pull` of the image, or null for a local image or no image. */
  readonly pullCommand = computed(() => {
    const imageRef = this.visibleCode()?.desktopImageRef;
    return imageRef ? (buildPullCommand(imageRef, this.shell()) ?? null) : null;
  });
  readonly canRequest = computed(
    () =>
      !this.requesting() &&
      !this.workspaceFailed() &&
      !this.statusView().closed &&
      this.failure()?.canRequestCode !== false &&
      Date.now() >= this.waitUntilMs(),
  );

  constructor() {
    // Reads the desktop session status again every few seconds while the page is open, so the
    // student sees the app connect without reloading (SWF-005). The resource reads it the first
    // time, and each reload cancels a read still in flight. A closed attempt and a failed
    // repository stop the clock: nothing the backend says afterwards can change the page.
    effect(onCleanup => {
      if (!this.pollActive()) {
        return;
      }
      const timer = setInterval(() => {
        this.nowMs.set(Date.now());
        this.statusResource.reload();
      }, this.pollMs());
      onCleanup(() => clearInterval(timer));
    });
    // A live code expires by the clock of the page, whatever the kit countdown does.
    effect(onCleanup => {
      if (!this.codeLive()) {
        return;
      }
      const timer = setInterval(() => this.nowMs.set(Date.now()), 1000);
      onCleanup(() => clearInterval(timer));
    });
    // A status read is a fresh moment to compare the clock against.
    effect(() => {
      this.status();
      untracked(() => this.nowMs.set(Date.now()));
    });
    // A pending rate-limit wait belongs to its attempt and to this page.
    effect(onCleanup => {
      this.attemptId();
      onCleanup(() => this.clearWait());
    });
    // The code is never requested on arrival: it lives five minutes and the student first reads
    // the challenge, checks the computer and downloads the app. The link stage asks for it.
    // The handoff still arms a request when the student comes from the preparing screen: it is
    // discarded here so it never fires later.
    effect(() => {
      const attemptId = this.attemptId();
      if (attemptId !== undefined && this.handoff.codeRequestAttemptId() === attemptId) {
        untracked(() => this.handoff.consumeCodeRequest(attemptId));
      }
    });
    // The failure replaces the launch flow under the student's hands. The callout announces it
    // (it is a live region) and focus moves to its main action, but only on that transition: a
    // page opened already failed, or a recovery to READY, never moves the focus.
    effect(() => {
      const status = this.workspaceStatus();
      untracked(() => {
        // Only a state the student was watching (preparing or ready) can turn into the failure.
        const swapped = status === 'FAILED' && this.workspaceWatched;
        this.workspaceWatched = status !== null && status !== 'FAILED';
        if (swapped) {
          afterNextRender(
            () =>
              this.startAgainButton()
                ?.nativeElement.querySelector<HTMLButtonElement>('button')
                ?.focus(),
            { injector: this.injector },
          );
        }
      });
    });
    // Once the old connection drops the confirmation may come back for the next one.
    effect(() => {
      if (!isAppConnected(this.status())) {
        this.connectionDismissed.set(false);
      }
    });
  }

  /** Requests a new code for the attempt; the previous one stops working. */
  requestCode(): void {
    const attemptId = this.attemptId();
    if (!this.canRequest() || attemptId === undefined) {
      return;
    }
    this.requesting.set(true);
    this.failure.set(null);
    this.pairing.requestCode(attemptId).subscribe({
      next: code => {
        if (this.attemptId() !== attemptId) {
          return;
        }
        this.requesting.set(false);
        this.nowMs.set(Date.now());
        this.code.set(code);
        this.timerExpired.set(false);
        this.connectionDismissed.set(isAppConnected(this.status()));
      },
      error: (error: unknown) => {
        if (this.attemptId() !== attemptId) {
          return;
        }
        this.requesting.set(false);
        const view = describePairingFailure(this.i18n, error);
        this.failure.set(view);
        if (view.retryAfterSeconds !== undefined) {
          this.waitFor(view.retryAfterSeconds);
        }
      },
    });
  }

  private waitFor(seconds: number): void {
    this.clearWait();
    this.waitUntilMs.set(Date.now() + seconds * 1000);
    this.waitTimer = setTimeout(() => {
      this.waitTimer = undefined;
      this.waitUntilMs.set(0);
      this.failure.set(null);
    }, seconds * 1000);
  }

  private clearWait(): void {
    if (this.waitTimer !== undefined) {
      clearTimeout(this.waitTimer);
      this.waitTimer = undefined;
    }
  }
}
