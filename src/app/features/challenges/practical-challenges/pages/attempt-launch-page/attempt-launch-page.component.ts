import { DatePipe } from '@angular/common';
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
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericCountdownTimer,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AssessmentSessionStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import {
  PairingFailureView,
  describePairingFailure,
  describeSessionStatus,
} from '../../data-access/assessment-pairing-messages';
import { AssessmentPairingService } from '../../data-access/assessment-pairing.service';
import { DOCKER_DIAGNOSTICS, dockerRunTroubles } from '../../data-access/docker-run-help';
import {
  RunCommandResult,
  RunCommandShell,
  buildPullCommand,
  buildRunCommand,
} from '../../data-access/run-command';
import { ViewportService } from '../../data-access/viewport.service';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';

/** How often the desktop session status is read while the page is open (SWF-005). */
export const SESSION_STATUS_POLL_MS = 10_000;

/** What the student does with the command (SWF-003, container mode). */
export const RUN_STEP_IDS = ['pull', 'run', 'consent', 'code'] as const;

/** Shells the page offers (Windows only for now). */
export const SHELL_IDS: readonly RunCommandShell[] = ['powershell', 'cmd'];

/**
 * Seconds from now until an instant, never negative.
 * @param instant ISO-8601 instant
 * @param nowMs current time in milliseconds
 * @returns whole seconds left
 */
export function secondsUntil(instant: string, nowMs: number): number {
  const target = Date.parse(instant);
  return Number.isNaN(target) ? 0 : Math.max(0, Math.floor((target - nowMs) / 1000));
}

/**
 * Launch page of a practical attempt (G05-HU-57, SWF-003 to SWF-008). Coding is done in the
 * desktop assessment app, which the student starts as a Docker image: this page requests a
 * one-time pairing code and shows the `docker pull` and `docker run` that start the app with it,
 * the code itself (to type it in the app when it expired), what to do when the console prints an
 * error, the requirements, what is recorded and the status of the desktop session. It never edits
 * nor submits code.
 */
@Component({
  selector: 'app-attempt-launch-page',
  imports: [
    DatePipe,
    DesktopOnlyNoticeComponent,
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericCountdownTimer,
    GenericStepper,
    TPipe,
  ],
  template: `
    <section class="launch">
      <h1 class="launch__title">{{ 'attemptLaunch.title' | t }}</h1>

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
        <p class="launch__lead">{{ 'attemptLaunch.lead' | t }}</p>

        <!--
          Only the status sentence goes in the callout, which the UI library may expose as a live
          region: the last signal time and the deadline countdown change on their own and must
          never be announced.
        -->
        <div class="launch__status">
          <generic-callout [tone]="statusView().tone" [title]="'attemptLaunch.statusTitle' | t">
            <p data-testid="session-status">{{ statusView().label }}</p>
          </generic-callout>
          @if (status()?.lastSignalAt; as lastSignal) {
            <p class="launch__meta">
              {{
                'attemptLaunch.lastSignal'
                  | t: { time: (lastSignal | date: 'HH:mm:ss' : undefined : i18n.locale()) ?? '' }
              }}
            </p>
          }
          @if (deadlineList().length > 0) {
            <p class="launch__meta" data-testid="deadline">
              {{
                'attemptLaunch.deadline'
                  | t
                    : {
                        date:
                          (status()?.deadline | date: 'dd/MM HH:mm' : undefined : i18n.locale()) ??
                          '',
                      }
              }}
              @for (deadline of deadlineList(); track deadline) {
                <generic-countdown-timer [durationSeconds]="secondsLeft(deadline)" />
              }
            </p>
          }
        </div>

        @if (failure(); as fail) {
          <generic-callout tone="red" [title]="'attemptLaunch.requestFailedTitle' | t">
            <p>{{ fail.message }}</p>
          </generic-callout>
        }

        <div class="launch__actions">
          <generic-button
            variant="cyan"
            [disabled]="!canRequest()"
            (click)="requestCode()"
            data-testid="request-command"
          >
            {{ (visibleCode() ? 'attemptLaunch.requestAnother' : 'attemptLaunch.generate') | t }}
          </generic-button>
        </div>
        <p class="launch__meta">{{ 'attemptLaunch.submitHint' | t }}</p>

        @if (visibleCode(); as current) {
          <section class="launch__command" aria-labelledby="launch-command-title">
            <h2 id="launch-command-title">{{ 'attemptLaunch.commandTitle' | t }}</h2>

            <div
              class="launch__shells"
              role="radiogroup"
              [attr.aria-label]="'attemptLaunch.terminalLabel' | t"
            >
              @for (option of shells(); track option.id) {
                <label>
                  <input
                    type="radio"
                    name="shell"
                    [value]="option.id"
                    [checked]="shell() === option.id"
                    (change)="shell.set(option.id)"
                  />
                  {{ option.label }}
                </label>
              }
            </div>

            @if (runCommand(); as command) {
              @if (!command.ok) {
                <generic-callout tone="red" [title]="'attemptLaunch.commandErrorTitle' | t">
                  <p>
                    {{ 'attemptLaunch.commandError.' + command.error.code | t }}
                    {{ 'attemptLaunch.contactTeacher' | t }}
                  </p>
                </generic-callout>
              } @else {
                @if (pullCommand(); as pull) {
                  <p>{{ 'attemptLaunch.pullIntro' | t }}</p>
                  <generic-code-block [code]="pull" language="powershell" [showCopyButton]="true" />
                }
                <p>
                  {{
                    (pullCommand() ? 'attemptLaunch.runIntroNumbered' : 'attemptLaunch.runIntro')
                      | t
                  }}
                </p>
                <generic-code-block
                  [code]="command.value"
                  language="powershell"
                  [showCopyButton]="true"
                  data-testid="run-command"
                />
              }
            } @else {
              <generic-callout tone="gold" [title]="'attemptLaunch.imageMissingTitle' | t">
                <p>{{ 'attemptLaunch.imageMissingBody' | t }}</p>
              </generic-callout>
            }

            <h3>{{ 'attemptLaunch.codeTitle' | t }}</h3>
            @if (codeExpired()) {
              <generic-callout tone="gold" [title]="'attemptLaunch.codeExpiredTitle' | t">
                <p>{{ 'attemptLaunch.codeExpiredBody' | t }}</p>
              </generic-callout>
            } @else {
              <p>
                {{ 'attemptLaunch.codeValidity' | t }}
                @for (item of codeList(); track item.code) {
                  <generic-countdown-timer
                    [durationSeconds]="secondsLeft(item.expiresAt)"
                    (expired)="codeExpired.set(true)"
                  />
                }
                {{ 'attemptLaunch.codeValidityHint' | t }}
              </p>
              <generic-code-block [code]="current.code" language="text" [showCopyButton]="true" />
            }

            <generic-stepper [steps]="runSteps()" orientation="vertical" />
          </section>

          <section class="launch__info" aria-labelledby="launch-trouble-title">
            <h2 id="launch-trouble-title">{{ 'attemptLaunch.troubleTitle' | t }}</h2>
            <dl class="launch__troubles">
              @for (trouble of troubles(); track trouble.symptom) {
                <dt>{{ trouble.symptom }}</dt>
                <dd>{{ trouble.remedy }}</dd>
              }
            </dl>
            <p>{{ 'attemptLaunch.diagnosticsIntro' | t }}</p>
            <generic-code-block [code]="diagnostics" language="powershell" />
          </section>
        }

        <section class="launch__info" aria-labelledby="launch-requirements-title">
          <h2 id="launch-requirements-title">{{ 'attemptLaunch.requirementsTitle' | t }}</h2>
          <ul>
            <li>{{ 'attemptLaunch.requirementOs' | t }}</li>
            <li>{{ 'attemptLaunch.requirementDocker' | t }}</li>
            <li>{{ 'attemptLaunch.requirementWsl' | t }}</li>
            <li>{{ 'attemptLaunch.requirementResources' | t }}</li>
          </ul>
          <p>{{ 'attemptLaunch.requirementsNote' | t }}</p>
        </section>

        <section class="launch__info" aria-labelledby="launch-record-title">
          <h2 id="launch-record-title">{{ 'attemptLaunch.recordTitle' | t }}</h2>
          <p>{{ 'attemptLaunch.recordBody' | t }}</p>
        </section>
      }
    </section>
  `,
  styles: [
    `
      .launch {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        max-width: 56rem;
        margin: 0 auto;
        padding: 1.5rem 1rem;
      }

      .launch__title {
        margin: 0;
      }

      .launch__lead,
      .launch__meta {
        margin: 0;
      }

      .launch__meta {
        font-size: 0.875rem;
        opacity: 0.85;
      }

      .launch__actions,
      .launch__shells {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
      }

      .launch__status,
      .launch__command,
      .launch__info {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }

      .launch__command h2,
      .launch__info h2 {
        margin: 0;
        font-size: 1.1rem;
      }

      .launch__command h3 {
        margin: 0.5rem 0 0;
        font-size: 1rem;
      }

      .launch__info ul {
        margin: 0;
        padding-left: 1.25rem;
      }

      .launch__troubles {
        margin: 0;
      }

      .launch__troubles dt {
        font-weight: 600;
      }

      .launch__troubles dd {
        margin: 0 0 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptLaunchPageComponent {
  private readonly pairing = inject(AssessmentPairingService);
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

  readonly runSteps = computed(() => {
    this.i18n.lang();
    return RUN_STEP_IDS.map(id => ({ id, label: this.i18n.t(`attemptLaunch.steps.${id}`) }));
  });
  readonly shells = computed(() => {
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
  readonly code = signal<PairingCode | null>(null);
  readonly codeExpired = signal(false);
  readonly failure = signal<PairingFailureView | null>(null);
  readonly requesting = signal(false);
  /** Desktop session status, read only for a valid attempt on a computer (SWF-005). */
  private readonly statusResource = this.pairing.sessionStatusResource(() =>
    this.validAttempt() && this.isDesktop() ? this.attemptId() : undefined,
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
  private readonly waitUntilMs = signal(0);

  readonly validAttempt = computed(() => /^[A-Za-z0-9-]{1,64}$/.test(this.attemptId() ?? ''));
  readonly statusView = computed(() => {
    this.i18n.lang();
    return describeSessionStatus(this.i18n, this.status() ?? { session: 'NONE' });
  });
  /** The current code, hidden once the attempt is closed: a closed attempt offers no launch. */
  readonly visibleCode = computed(() => (this.statusView().closed ? null : this.code()));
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
      { imageRef: current.desktopImageRef, pairingCode: current.code },
      this.shell(),
    );
    return command.ok ? { ok: true, value: command.value.singleLine } : command;
  });
  /** The `docker pull` of the image, or null for a local image or no image. */
  readonly pullCommand = computed(() => {
    const imageRef = this.visibleCode()?.desktopImageRef;
    return imageRef ? (buildPullCommand(imageRef, this.shell()) ?? null) : null;
  });
  /** One entry per code, so the countdown restarts when a new code arrives. */
  readonly codeList = computed(() => {
    const current = this.code();
    return current === null ? [] : [current];
  });
  /** One entry per deadline, so the countdown restarts when the deadline changes. */
  readonly deadlineList = computed(() => {
    const deadline = this.status()?.deadline;
    return !deadline || this.statusView().closed ? [] : [deadline];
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
      const timer = setInterval(() => this.statusResource.reload(), SESSION_STATUS_POLL_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  /**
   * Seconds left until an instant, for the countdowns.
   * @param instant ISO-8601 instant
   * @returns whole seconds, never negative
   */
  secondsLeft(instant: string): number {
    return secondsUntil(instant, Date.now());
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
        this.requesting.set(false);
        this.code.set(code);
        this.codeExpired.set(false);
      },
      error: (error: unknown) => {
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
    this.waitUntilMs.set(Date.now() + seconds * 1000);
    setTimeout(() => {
      this.waitUntilMs.set(0);
      this.failure.set(null);
    }, seconds * 1000);
  }
}
