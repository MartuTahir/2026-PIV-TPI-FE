import { formatDate } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';

import {
  AppearanceService,
  ThemeService,
  PaletteService,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AccentService } from '../../../../../core/accent/accent.service';

import { I18nPort, TPipe } from '../../../../../core/i18n';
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
import {
  Difficulty,
  PROGRAMMING_LANGUAGE_LABELS,
} from '../../data-access/practical-challenges.models';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import {
  RunCommandResult,
  RunCommandShell,
  buildPullCommand,
  buildRunCommand,
} from '../../data-access/run-command';
import { ViewportService } from '../../data-access/viewport.service';
import {
  AttemptLaunchBriefComponent,
  LaunchBriefChip,
} from '../../ui/attempt-launch-brief/attempt-launch-brief.component';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';
import { LaunchFlowComponent, LaunchShellOption } from '../../ui/launch-flow/launch-flow.component';
import { LaunchHelpComponent } from '../../ui/launch-help/launch-help.component';

/** How often the desktop session status is read while the page is open (SWF-005). */
export const SESSION_STATUS_POLL_MS = 10_000;

/** Shells the page offers (Windows only for now). */
export const SHELL_IDS: readonly RunCommandShell[] = ['powershell', 'cmd'];

const DIFFICULTY_TONES: Record<Difficulty, LaunchBriefChip['tone']> = {
  [Difficulty.Basic]: 'success',
  [Difficulty.Medium]: 'gold',
  [Difficulty.Advanced]: 'danger',
};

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
 */
@Component({
  selector: 'app-attempt-launch-page',
  imports: [
    AttemptLaunchBriefComponent,
    DesktopOnlyNoticeComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSkeleton,
    LaunchFlowComponent,
    LaunchHelpComponent,
    TPipe,
  ],
  template: `
    <section class="launch">
      <header class="launch__head">
        <p class="launch__eyebrow">{{ 'attemptLaunch.eyebrow' | t }}</p>
        <h1 class="launch__title">
          @if (titleLoading()) {
            <span class="sr-only">{{ 'attemptLaunch.title' | t }}</span>
            <generic-skeleton variant="title" />
          } @else {
            {{ title() }}
          }
        </h1>
      </header>

      @if (roadmapLink) {
        <generic-button variant="ghost" size="sm" (click)="backToRoadmap()">
          {{ 'attemptLaunch.backToRoadmap' | t }}
        </generic-button>
      }

      @if (!isDesktop()) {
        <app-desktop-only-notice />
      } @else if (!validAttempt()) {
        <generic-callout tone="red" [title]="'attemptLaunch.notOpenTitle' | t">
          <p>{{ 'attemptLaunch.notOpenBody' | t }}</p>
        </generic-callout>
      } @else {
        <app-attempt-launch-brief
          [chips]="chips()"
          [deadlineText]="deadlineText()"
          [statement]="statement()"
          [loading]="detailLoading()"
          [failed]="detailFailed()"
          [chipsLoading]="chipsLoading()"
        />

        <div class="launch__cols">
          <div class="launch__flow">
            @if (failure(); as fail) {
              <generic-callout tone="red" [title]="'attemptLaunch.requestFailedTitle' | t">
                <p>{{ fail.message }}</p>
              </generic-callout>
            }

            <app-launch-flow
              [state]="launchState()"
              [shell]="shell()"
              [shells]="shells()"
              [pullCommand]="pullCommand()"
              [runCommand]="runCommand()"
              [code]="visibleCode()"
              [canRequest]="canRequest()"
              (requestCode)="requestCode()"
              (shellChange)="shell.set($event)"
              (codeExpired)="timerExpired.set(true)"
            />

            <app-launch-help [troubles]="troubles()" [diagnostics]="diagnostics" />
          </div>

          <aside class="launch__aside" aria-labelledby="launch-how-title">
            <generic-card>
              <div class="how">
                <h2 id="launch-how-title" class="how__title">{{ 'attemptLaunch.howTitle' | t }}</h2>
                <p class="how__text">{{ 'attemptLaunch.howBody' | t }}</p>
                <!--
                  Only the status sentence goes in the live region: the last signal time and the
                  deadline change on their own and must never be announced.
                -->
                <div class="how__status">
                  <p class="how__label">{{ 'attemptLaunch.statusTitle' | t }}</p>
                  <div aria-live="polite">
                    <generic-badge [tone]="statusView().tone" data-testid="session-status">
                      {{ statusView().label }}
                    </generic-badge>
                  </div>
                  <!-- Outside the live region on purpose: it changes on its own and is never announced. -->
                  @if (lastSignalText(); as lastSignal) {
                    <p class="how__signal" data-testid="last-signal">
                      {{ 'attemptLaunch.lastSignal' | t: { time: lastSignal } }}
                    </p>
                  }
                </div>
              </div>
            </generic-card>
          </aside>
        </div>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .launch {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
        container-type: inline-size;
        max-width: 70rem;
        margin: 0 auto;
        padding: 1.5rem 1rem;
      }

      .launch__head {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }

      .launch__eyebrow {
        margin: 0;
        font-size: 0.8125rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--tpi-text-secondary);
      }

      .launch__title {
        margin: 0;
        font-size: 1.625rem;
        line-height: 1.2;
        text-wrap: balance;
      }

      .launch__cols {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 1.25rem;
        align-items: start;
      }

      .launch__flow {
        display: flex;
        flex-direction: column;
        gap: 1.125rem;
        min-width: 0;
      }

      .how {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }

      .how__title {
        margin: 0;
        font-size: 1.125rem;
      }

      .how__text {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .how__status {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.5rem;
        padding-top: 0.875rem;
        border-top: 1px solid var(--tpi-border);
      }

      .how__signal {
        margin: 0;
        font-size: 0.875rem;
        font-variant-numeric: tabular-nums;
        color: var(--tpi-text-secondary);
      }

      .how__label {
        margin: 0;
        font-size: 0.8125rem;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--tpi-text-secondary);
      }

      @container (min-width: 56rem) {
        .launch__cols {
          grid-template-columns: minmax(0, 1fr) 21.25rem;
        }

        .launch__aside {
          position: sticky;
          top: 1rem;
        }
      }

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptLaunchPageComponent {
  private readonly theme = inject(ThemeService);
  private readonly appearance = inject(AppearanceService);
  private readonly palette = inject(PaletteService);
  private readonly accent = inject(AccentService);
  private readonly pairing = inject(AssessmentPairingService);
  private readonly challenges = inject(PracticalChallengesService);
  private readonly viewport = inject(ViewportService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly i18n = inject(I18nPort);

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

  /** Returns to the unit (roadmap world) the challenge was opened from. */
  backToRoadmap(): void {
    const link = this.roadmapLink;
    if (link) void this.router.navigate(link);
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
  /** The challenge facts are on their way (the attempt names the challenge first). */
  readonly chipsLoading = computed(
    () =>
      this.isDesktop() &&
      this.validAttempt() &&
      this.challengeDetail() === undefined &&
      this.challengeResource.error() === undefined &&
      (this.detailLoading() || this.challengeResource.isLoading()),
  );
  /** The challenge title, or a generic one while it is unknown or could not be read. */
  readonly title = computed(() => {
    this.i18n.lang();
    const title = this.attemptDetail()?.challengeTitle?.trim();
    return (title === '' ? undefined : title) ?? this.i18n.t('attemptLaunch.title');
  });
  readonly titleLoading = computed(() => this.isDesktop() && this.detailLoading());
  readonly statement = computed(() => this.attemptDetail()?.statement ?? null);
  /** Language, difficulty and modality as chips; empty until the challenge is read. */
  readonly chips = computed((): readonly LaunchBriefChip[] => {
    this.i18n.lang();
    const challenge = this.challengeDetail();
    if (!challenge) {
      return [];
    }
    const chips: LaunchBriefChip[] = [
      {
        label: PROGRAMMING_LANGUAGE_LABELS[challenge.language] ?? challenge.language,
        tone: 'neutral',
      },
    ];
    if (challenge.difficulty) {
      chips.push({
        label: this.i18n.t('attemptLaunch.difficultyChip', {
          level: this.labelOrKey(
            `practicalLabels.difficulty.${challenge.difficulty}`,
            challenge.difficulty,
          ),
        }),
        tone: DIFFICULTY_TONES[challenge.difficulty] ?? 'neutral',
      });
    }
    chips.push({
      label: this.labelOrKey(`practicalLabels.modality.${challenge.type}`, challenge.type),
      tone: 'neutral',
    });
    return chips;
  });

  readonly statusView = computed(() => {
    this.i18n.lang();
    return describeSessionStatus(this.i18n, this.status() ?? { session: 'NONE' });
  });
  /** The deadline as a sentence ("Plazo: 30/10, 08:39 · faltan 17 días 4 h"), not a countdown. */
  readonly deadlineText = computed(() => {
    this.i18n.lang();
    const deadline = this.status()?.deadline;
    const left = this.statusView().closed ? null : timeLeftUntil(deadline, this.nowMs());
    if (!deadline || left === null) {
      return null;
    }
    return this.i18n.t('attemptLaunch.deadlineSummary', {
      date: formatDate(deadline, 'dd/MM, HH:mm', this.i18n.locale()),
      left: formatTimeLeft(this.i18n, left),
    });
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
  /** The current code, hidden once the attempt is closed: a closed attempt offers no launch. */
  readonly visibleCode = computed(() => (this.statusView().closed ? null : this.code()));
  /** The moment of the student, which decides what the flow shows. */
  readonly launchState = computed(() =>
    deriveLaunchState({
      closed: this.statusView().closed,
      connected: isAppConnected(this.status()) && !this.connectionDismissed(),
      hasCode: this.visibleCode() !== null,
      codeExpired: this.codeExpired(),
    }),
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
      !this.statusView().closed &&
      this.failure()?.canRequestCode !== false &&
      Date.now() >= this.waitUntilMs(),
  );

  constructor() {
    // Reads the desktop session status again every few seconds while the page is open, so the
    // student sees the app connect without reloading (SWF-005). The resource reads it the first
    // time, and each reload cancels a read still in flight.
    effect(onCleanup => {
      if (!this.validAttempt() || this.attemptId() === undefined || !this.isDesktop()) {
        return;
      }
      const timer = setInterval(() => {
        this.nowMs.set(Date.now());
        this.statusResource.reload();
      }, SESSION_STATUS_POLL_MS);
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

  private labelOrKey(key: string, fallback: string): string {
    return this.i18n.has(key) ? this.i18n.t(key) : fallback;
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
