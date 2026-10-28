import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericCountdownTimer,
  GenericDisclosure,
  GenericIcon,
  GenericSegmented,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PairingCode } from '../../data-access/assessment-pairing.models';
import { LaunchRuntime } from '../../data-access/launch-runtime';
import {
  LaunchState,
  LaunchStepId,
  LaunchStepProgress,
  launchStepProgress,
  secondsUntil,
} from '../../data-access/launch-state';
import { RunCommandResult, RunCommandShell } from '../../data-access/run-command';
import { vmLaunchUri } from '../../data-access/vm-launch-uri';
import { LaunchPreparingComponent } from '../launch-preparing/launch-preparing.component';
import {
  LaunchOs,
  LAUNCH_OS_IDS,
  LaunchShortCommandComponent,
  detectLaunchOs,
} from '../launch-short-command/launch-short-command.component';

/** One terminal the student can pick. */
export interface LaunchShellOption {
  readonly id: RunCommandShell;
  readonly label: string;
}

/** One step of the sequence, ready to render. */
interface LaunchStepView {
  readonly id: LaunchStepId;
  /** Position shown in the marker, counted over the steps that are rendered. */
  readonly number: number;
  readonly progress: LaunchStepProgress;
}

/** Heading of the panel for one moment: whether it shows the eyebrow, its title and its lead. */
interface LaunchHeading {
  readonly eyebrow: boolean;
  readonly title: string;
  readonly lead: string;
}

const HEADINGS: Record<LaunchState, LaunchHeading> = {
  preparing: {
    eyebrow: true,
    title: 'attemptPreparing.commandTitle',
    lead: 'attemptPreparing.commandBody',
  },
  empty: { eyebrow: true, title: 'attemptLaunch.emptyTitle', lead: 'attemptLaunch.emptyBody' },
  live: { eyebrow: true, title: 'attemptLaunch.liveTitle', lead: 'attemptLaunch.liveBody' },
  expired: { eyebrow: true, title: 'attemptLaunch.liveTitle', lead: 'attemptLaunch.emptyBody' },
  connected: {
    eyebrow: true,
    title: 'attemptLaunch.connectedTitle',
    lead: 'attemptLaunch.connectedBody',
  },
  closed: { eyebrow: false, title: 'attemptLaunch.closedTitle', lead: 'attemptLaunch.closedBody' },
};

/** The short path to open the container app (Windows and Linux), in order. */
const QUICK_STEPS = ['terminal', 'run', 'start'] as const;

/** The short path to open the macOS app, in order: it runs in a native microVM. */
const QUICK_STEPS_MACOS = ['install', 'open', 'start'] as const;

/**
 * Presentational launch panel of a practical attempt. One heading names the moment of the student
 * and, beside it, the container projects the session status (`[launchStatus]`). Below it shows the
 * one thing that fits that moment: the attempt being created (`preparing`), the action that asks
 * for a code (`empty`), the command with its validity (`live`), a way to ask for another code
 * (`expired`), the confirmation that the app is connected (`connected`) or nothing more to do
 * (`closed`). While there is a command to run, three steps explain the short path. It owns no
 * data: the container decides the state and reacts to the outputs.
 */
@Component({
  selector: 'app-launch-flow',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericCountdownTimer,
    GenericDisclosure,
    GenericIcon,
    GenericSegmented,
    LaunchPreparingComponent,
    LaunchShortCommandComponent,
    NgTemplateOutlet,
    TPipe,
  ],
  template: `
    <generic-card padding="none">
      <section class="flow" aria-labelledby="launch-flow-title" [attr.data-state]="state()">
        <header class="flow-head">
          <div class="flow-heading">
            @if (heading().eyebrow) {
              <p class="flow-eyebrow">{{ 'attemptLaunch.nextStep' | t }}</p>
            }
            <h2 id="launch-flow-title" class="flow-title" tabindex="-1">
              {{ heading().title | t }}
            </h2>
            <p class="flow-lead">{{ heading().lead | t }}</p>
          </div>
          <div class="flow-status"><ng-content select="[launchStatus]" /></div>
        </header>

        @switch (state()) {
          @case ('preparing') {
            <app-launch-preparing />
          }
          @case ('closed') {}
          @case ('empty') {
            <div class="generate">
              <generic-segmented
                [options]="osOptions()"
                [value]="os()"
                (valueChange)="onOs($event)"
                [label]="'attemptLaunch.shortCommand.osLabel' | t"
                data-testid="runtime-selector"
              />
              @if (showsMacos()) {
                <p class="flow-note">{{ 'attemptLaunch.shortCommand.macos.intro' | t }}</p>
                <p class="flow-note">{{ 'attemptLaunch.shortCommand.macos.install' | t }}</p>
                @if (macosInstallCommand(); as install) {
                  <generic-code-block
                    [code]="install"
                    filename="Terminal"
                    [showCopyButton]="true"
                    data-testid="macos-install-before-code"
                  />
                  <p class="flow-note">{{ 'attemptLaunch.shortCommand.macos.installed' | t }}</p>
                } @else {
                  <p class="flow-note" data-testid="macos-unpublished-before-code">
                    {{ 'attemptLaunch.shortCommand.macos.unpublished' | t }}
                  </p>
                }
              }
              <button
                genericButton
                type="button"
                variant="primary"
                size="lg"
                class="generate-button"
                [disabled]="!canRequest()"
                (click)="requestCode.emit(selectedRuntime())"
                data-testid="request-command"
              >
                <span>{{ 'attemptLaunch.generate' | t }}</span>
                <generic-icon name="arrow-right" [size]="18" />
              </button>
              <p class="flow-note">{{ 'attemptLaunch.generateHint' | t }}</p>
            </div>
          }
          @case ('connected') {
            <!-- The whole path, behind the student now that the app is open. -->
            <ul class="done" data-testid="done-steps">
              @for (id of doneSteps; track id) {
                <li class="done-item" [attr.data-step]="id">
                  <generic-icon name="check" [size]="14" />
                  <span>{{ 'attemptLaunch.doneStep.' + id | t }}</span>
                </li>
              }
            </ul>
            <p class="flow-note">{{ 'attemptLaunch.connectedReopen' | t }}</p>
            <div>
              @if (showsMacos()) {
                <generic-button
                  variant="secondary"
                  (click)="openMacosApp.emit()"
                  data-testid="reopen-macos-app"
                >
                  {{ 'attemptLaunch.shortCommand.macos.reopenButton' | t }}
                </generic-button>
              } @else {
                <generic-button
                  variant="secondary"
                  [disabled]="!canRequest()"
                  (click)="requestCode.emit('container')"
                  data-testid="request-command"
                >
                  {{ 'attemptLaunch.requestAnother' | t }}
                </generic-button>
              }
            </div>
          }
          @default {
            @if (hasShortCommand()) {
              <app-launch-short-command
                [windowsCommand]="code()?.windowsLaunchCommand"
                [unixCommand]="code()?.unixLaunchCommand"
                [macosInstallCommand]="macosInstallCommand()"
                [macosLaunchUri]="macosLaunchUri()"
                [pairingCode]="code()?.code"
                [(picked)]="pickedOs"
              />
              <ng-container [ngTemplateOutlet]="validity" />
              <ng-container [ngTemplateOutlet]="waiting" />
            } @else {
              <ng-container [ngTemplateOutlet]="terminalSelector" />
              <ng-container [ngTemplateOutlet]="longSteps" />
            }
          }
        }

        @if (showQuickSteps()) {
          <!--
            ui-review: UI-054; instructions to read, not a wizard: the kit stepper draws
            clickable steps with a current one, and nothing here is clicked or current.
          -->
          <ol class="quick-steps" [attr.aria-label]="'attemptLaunch.quickSteps.label' | t">
            @for (step of quickSteps(); track step; let index = $index) {
              <li class="quick-step" [attr.data-step]="step">
                <span class="quick-step-marker" aria-hidden="true">{{ index + 1 }}</span>
                <p class="quick-step-text">
                  <span class="quick-step-title">
                    {{ quickStepsKey() + '.' + step + '.title' | t }}
                  </span>
                  <span class="quick-step-body">
                    {{ quickStepsKey() + '.' + step + '.body' | t }}
                  </span>
                </p>
              </li>
            }
          </ol>
        }

        @if (hasShortCommand() && !showsMacos()) {
          <generic-disclosure
            [title]="'attemptLaunch.fullCommand.title' | t"
            [summary]="'attemptLaunch.fullCommand.hint' | t"
            data-testid="full-command"
            [(open)]="fullCommandOpen"
          >
            <div class="full-command">
              <p class="flow-note">{{ 'attemptLaunch.fullCommand.intro' | t }}</p>
              <ng-container [ngTemplateOutlet]="terminalSelector" />
              <ng-container [ngTemplateOutlet]="longSteps" />
            </div>
          </generic-disclosure>
        }

        <ng-template #terminalSelector>
          <div class="terminal-picker">
            <generic-segmented
              [options]="shellOptions()"
              [value]="shell()"
              (valueChange)="onShell($event)"
              [label]="'attemptLaunch.terminalLabel' | t"
            />
          </div>
        </ng-template>

        <ng-template #longSteps>
          <p class="flow-text">
            {{ 'attemptLaunch.terminalHint' | t: { terminal: terminalLabel() } }}
          </p>

          <ol class="steps">
            @for (step of steps(); track step.id) {
              <li
                class="step"
                [attr.data-progress]="step.progress"
                [attr.data-step]="step.id"
                [attr.aria-current]="step.progress === 'active' ? 'step' : null"
              >
                <span class="step-marker" aria-hidden="true">
                  @switch (step.progress) {
                    @case ('done') {
                      <generic-icon name="check" [size]="14" />
                    }
                    @case ('blocked') {
                      <generic-icon name="alert" [size]="14" />
                    }
                    @default {
                      {{ step.number }}
                    }
                  }
                </span>
                <div class="step-body">
                  <p class="step-title">
                    <span class="tpi-sr-only">
                      {{ 'attemptLaunch.stepState.' + step.progress | t }}.
                    </span>
                    {{ 'attemptLaunch.stepTitle.' + step.id | t }}
                    @if (step.id === 'pull') {
                      <span class="step-note">{{ 'attemptLaunch.stepPullNote' | t }}</span>
                    }
                  </p>

                  @switch (step.id) {
                    @case ('pull') {
                      <p class="flow-text flow-text-small">
                        {{ 'attemptLaunch.pullHint' | t }}
                      </p>
                      @if (pullCommand(); as pull) {
                        <generic-code-block
                          [code]="pull"
                          [filename]="terminalLabel()"
                          [showCopyButton]="true"
                          data-testid="pull-command"
                        />
                      }
                    }
                    @case ('run') {
                      <p class="flow-text flow-text-small">{{ 'attemptLaunch.runHint' | t }}</p>
                      @if (state() === 'expired') {
                        <generic-callout
                          tone="warning"
                          [title]="'attemptLaunch.codeExpiredTitle' | t"
                        >
                          <p>{{ 'attemptLaunch.codeExpiredBody' | t }}</p>
                          <generic-button
                            action
                            variant="primary"
                            size="sm"
                            [disabled]="!canRequest()"
                            (click)="requestCode.emit(selectedRuntime())"
                            data-testid="request-command"
                            data-focus-target="expired"
                          >
                            {{ 'attemptLaunch.requestAnother' | t }}
                          </generic-button>
                        </generic-callout>
                      } @else {
                        @if (runCommand(); as command) {
                          @if (!command.ok) {
                            <generic-callout
                              tone="danger"
                              [title]="'attemptLaunch.commandErrorTitle' | t"
                            >
                              <p>
                                {{ 'attemptLaunch.commandError.' + command.error.code | t }}
                                {{ 'attemptLaunch.contactTeacher' | t }}
                              </p>
                            </generic-callout>
                          } @else {
                            <generic-code-block
                              [code]="command.value"
                              [filename]="terminalLabel()"
                              [showCopyButton]="true"
                              data-testid="run-command"
                            />
                          }
                        } @else {
                          <generic-callout
                            tone="warning"
                            [title]="'attemptLaunch.imageMissingTitle' | t"
                          >
                            <p>{{ 'attemptLaunch.imageMissingBody' | t }}</p>
                          </generic-callout>
                        }
                        @if (!hasShortCommand()) {
                          <ng-container [ngTemplateOutlet]="validity" />
                        }
                      }
                    }
                    @default {
                      @if (state() === 'live' && !hasShortCommand()) {
                        <ng-container [ngTemplateOutlet]="waiting" />
                      }
                    }
                  }
                </div>
              </li>
            }
          </ol>
        </ng-template>

        <ng-template #waiting>
          <p class="step-waiting" data-testid="waiting">
            {{ 'attemptLaunch.waitingForApp' | t }}
          </p>
        </ng-template>

        <ng-template #validity>
          <div class="step-validity">
            <p class="validity-text">
              <generic-icon name="clock" [size]="14" />
              <span>{{ 'attemptLaunch.codeValidity' | t }}</span>
              @for (item of codeList(); track item.code) {
                <!-- The backend invalidates the code on its own clock: the student cannot pause it. -->
                <generic-countdown-timer
                  [label]="'kit.countdown.label' | t"
                  [minuteUnit]="'kit.countdown.minuteUnit' | t"
                  [expiredLabel]="'kit.countdown.expired' | t"
                  [pauseLabel]="'kit.countdown.pause' | t"
                  [resumeLabel]="'kit.countdown.resume' | t"
                  [durationSeconds]="secondsLeft(item.expiresAt)"
                  [showPauseControl]="false"
                  (expired)="codeExpired.emit()"
                />
              }
            </p>
            <button
              genericButton
              type="button"
              variant="ghost"
              class="regenerate-button"
              [disabled]="!canRequest()"
              (click)="requestCode.emit(selectedRuntime())"
              data-testid="request-command"
            >
              {{ 'attemptLaunch.requestAnother' | t }}
            </button>
          </div>
        </ng-template>
      </section>
    </generic-card>
  `,
  styleUrl: './launch-flow.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchFlowComponent {
  protected readonly i18n = inject(I18nPort);
  /**
   * The code is live and there is a short path: a one-line command from the backend, or the macOS
   * app, which opens with the code alone. It leads, the long one folds.
   */
  protected readonly hasShortCommand = computed(() => {
    const current = this.code();
    return (
      this.state() === 'live' &&
      (this.showsMacos() ||
        [current?.windowsLaunchCommand, current?.unixLaunchCommand].some(Boolean))
    );
  });
  readonly terminalLabel = computed(
    () => this.shells().find(option => option.id === this.shell())?.label ?? this.shell(),
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Moment of the flow, decided by the container. */
  readonly state = input.required<LaunchState>();
  /** Terminal currently chosen. */
  readonly shell = input<RunCommandShell>('powershell');
  /** Terminals the student can pick; none while the attempt is still being prepared. */
  readonly shells = input<readonly LaunchShellOption[]>([]);
  /** The `docker pull`, or null for a local image or no image. */
  readonly pullCommand = input<string | null>(null);
  /** The `docker run`, the reason it could not be built, or null without a published image. */
  readonly runCommand = input<RunCommandResult<string> | null>(null);
  /** The current pairing code, if one was requested. */
  readonly code = input<PairingCode | null>(null);
  /** The one-line command that installs the macOS app, or null while it is not published. */
  readonly macosInstallCommand = input<string | null>(null);
  /** False while a request is in flight or the backend asked to wait. */
  readonly canRequest = input(false);

  /** The student asks for a new pairing code. */
  readonly requestCode = output<LaunchRuntime>();
  /** The student opens the macOS app again, on the session it already holds. */
  readonly openMacosApp = output<void>();
  /** The student picked another terminal. */
  readonly shellChange = output<RunCommandShell>();
  /** The countdown of the current code reached zero. */
  readonly codeExpired = output<void>();

  /** Steps listed as done once the app is connected. */
  protected readonly doneSteps = (
    Object.keys(launchStepProgress('connected')) as LaunchStepId[]
  ).filter(id => launchStepProgress('connected')[id] === 'done');
  /** The macOS app has its own short path: install it once, then open it with the code. */
  protected readonly quickSteps = computed(() =>
    this.showsMacos() ? QUICK_STEPS_MACOS : QUICK_STEPS,
  );
  protected readonly quickStepsKey = computed(() =>
    this.showsMacos() ? 'attemptLaunch.quickStepsMacos' : 'attemptLaunch.quickSteps',
  );
  protected readonly heading = computed(() => HEADINGS[this.state()]);
  /** The short path is shown while there is a command to come or the short command leads. */
  protected readonly showQuickSteps = computed(
    () => this.state() === 'preparing' || this.state() === 'empty' || this.hasShortCommand(),
  );
  /**
   * Kept here, not in the short command or the disclosure: both are destroyed while the code is
   * expired, and the student's system and the disclosure state must survive a new code.
   */
  protected readonly pickedOs = signal<LaunchOs | null>(null);
  private readonly detectedOs = detectLaunchOs(inject(DOCUMENT).defaultView?.navigator);
  /** The macOS app is what the student sees: it has its own native-app steps. */
  protected readonly showsMacos = computed(() => (this.pickedOs() ?? this.detectedOs) === 'macos');
  /** The pairing link of the code, for the macOS app. */
  protected readonly macosLaunchUri = computed(() => vmLaunchUri(this.code()?.launchUri));
  /** The system shown: the student's pick, or the guess from the browser. */
  protected readonly os = computed((): LaunchOs => this.pickedOs() ?? this.detectedOs);
  /** The app the next code is for: the macOS app on a Mac, the container app anywhere else. */
  protected readonly selectedRuntime = computed((): LaunchRuntime =>
    this.showsMacos() ? 'vm' : 'container',
  );
  protected readonly osOptions = computed(() => {
    this.i18n.lang();
    return LAUNCH_OS_IDS.map(id => ({
      value: id,
      label: this.i18n.t(`attemptLaunch.shortCommand.os.${id}`),
    }));
  });
  protected readonly fullCommandOpen = signal(false);
  protected readonly shellOptions = computed(() =>
    this.shells().map(option => ({ value: option.id, label: option.label })),
  );
  protected readonly steps = computed((): readonly LaunchStepView[] => {
    const progress = launchStepProgress(this.state());
    const ids: readonly LaunchStepId[] = this.pullCommand()
      ? ['pull', 'run', 'consent']
      : ['run', 'consent'];
    return ids.map((id, index) => ({ id, number: index + 1, progress: progress[id] }));
  });
  /** One entry per code, so the countdown restarts when a new code arrives. */
  protected readonly codeList = computed(() => {
    const current = this.code();
    return current === null ? [] : [current];
  });

  constructor() {
    // Focus follows the content that replaces what the student was using: the commands and their
    // copy buttons disappear when the code expires or a new one arrives, and focus would drop to
    // <body>. Nothing moves on the first render or when the student is working elsewhere.
    let previous: { state: LaunchState; code: string | null } | undefined;
    afterRenderEffect(() => {
      const state = this.state();
      const code = this.code()?.code ?? null;
      const before = previous;
      previous = { state, code };
      if (before === undefined) {
        return;
      }
      if (state === 'expired' && before.state !== 'expired') {
        this.focusInside('[data-focus-target="expired"] button');
      } else if (state === 'live' && (before.state !== 'live' || before.code !== code)) {
        this.focusInside('#launch-flow-title');
      }
    });
  }

  /**
   * Moves focus to an element of the flow, unless the student is focused on something outside it.
   * @param selector element to focus, inside this component
   */
  private focusInside(selector: string): void {
    const host = this.host.nativeElement;
    const active = host.ownerDocument.activeElement;
    if (active !== null && active !== host.ownerDocument.body && !host.contains(active)) {
      return;
    }
    host.querySelector<HTMLElement>(selector)?.focus();
  }

  /**
   * Seconds left until an instant, for the countdown.
   * @param instant ISO-8601 instant
   * @returns whole seconds, never negative
   */
  protected secondsLeft(instant: string): number {
    return secondsUntil(instant, Date.now());
  }

  protected onOs(value: string): void {
    const picked = LAUNCH_OS_IDS.find(id => id === value);
    if (picked) {
      this.pickedOs.set(picked);
    }
  }

  protected onShell(value: string): void {
    const picked = this.shells().find(option => option.id === value);
    if (picked) {
      this.shellChange.emit(picked.id);
    }
  }
}
