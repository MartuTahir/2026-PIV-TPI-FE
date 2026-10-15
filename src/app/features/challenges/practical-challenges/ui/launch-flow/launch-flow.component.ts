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
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericCountdownTimer,
  GenericIcon,
  GenericSegmented,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PairingCode } from '../../data-access/assessment-pairing.models';
import {
  LaunchState,
  LaunchStepId,
  LaunchStepProgress,
  launchStepProgress,
  secondsUntil,
} from '../../data-access/launch-state';
import { RunCommandResult, RunCommandShell } from '../../data-access/run-command';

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

/**
 * Presentational launch flow of a practical attempt. It shows the one thing that fits the moment
 * of the student: ask for the command (`empty`), the commands with their steps (`live`), a way to
 * ask for another code (`expired`), the confirmation that the app is connected (`connected`) or
 * nothing to launch (`closed`). It owns no data: the container decides the state and reacts to the
 * outputs.
 */
@Component({
  selector: 'app-launch-flow',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericCountdownTimer,
    GenericIcon,
    GenericSegmented,
    TPipe,
  ],
  template: `
    @switch (state()) {
      @case ('closed') {
        <generic-callout tone="info" [title]="'attemptLaunch.closedTitle' | t">
          <p>{{ 'attemptLaunch.closedBody' | t }}</p>
        </generic-callout>
      }
      @case ('empty') {
        <generic-card>
          <section class="flow" aria-labelledby="launch-flow-title">
            <h2 id="launch-flow-title" class="flow__title">{{ 'attemptLaunch.emptyTitle' | t }}</h2>
            <p class="flow__text">{{ 'attemptLaunch.emptyBody' | t }}</p>
            <div>
              <generic-button
                variant="primary"
                [disabled]="!canRequest()"
                (click)="requestCode.emit()"
                data-testid="request-command"
              >
                {{ 'attemptLaunch.generate' | t }}
              </generic-button>
            </div>
          </section>
        </generic-card>
      }
      @case ('connected') {
        <generic-card>
          <section class="flow" aria-labelledby="launch-flow-title">
            <h2 id="launch-flow-title" class="flow__title">{{ 'attemptLaunch.liveTitle' | t }}</h2>
            <!-- The whole path, behind the student now that the app is open. -->
            <ul class="done" data-testid="done-steps">
              @for (id of doneSteps; track id) {
                <li class="done__item" [attr.data-step]="id">
                  <generic-icon name="check" [size]="14" />
                  <span>{{ 'attemptLaunch.doneStep.' + id | t }}</span>
                </li>
              }
            </ul>
            <!--
              Not a live region: the status badge beside the page already announces the
              connection, and the last signal time changes on its own.
            -->
            <generic-callout
              tone="success"
              [live]="false"
              [title]="'attemptLaunch.connectedTitle' | t"
            >
              <p>{{ 'attemptLaunch.connectedBody' | t }}</p>
            </generic-callout>
            <p class="flow__text flow__text--small">{{ 'attemptLaunch.connectedReopen' | t }}</p>
            <div>
              <generic-button
                variant="secondary"
                [disabled]="!canRequest()"
                (click)="requestCode.emit()"
                data-testid="request-command"
              >
                {{ 'attemptLaunch.requestAnother' | t }}
              </generic-button>
            </div>
          </section>
        </generic-card>
      }
      @default {
        <generic-card>
          <section class="flow" aria-labelledby="launch-flow-title">
            <header class="flow__head">
              <h2 id="launch-flow-title" class="flow__title" tabindex="-1">
                {{ 'attemptLaunch.liveTitle' | t }}
              </h2>
              <generic-segmented
                [options]="shellOptions()"
                [value]="shell()"
                (valueChange)="onShell($event)"
                [label]="'attemptLaunch.terminalLabel' | t"
              />
            </header>

            <ol class="steps">
              @for (step of steps(); track step.id) {
                <li
                  class="step"
                  [attr.data-progress]="step.progress"
                  [attr.data-step]="step.id"
                  [attr.aria-current]="step.progress === 'active' ? 'step' : null"
                >
                  <span class="step__marker" aria-hidden="true">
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
                  <div class="step__body">
                    <p class="step__title">
                      <span class="sr-only">
                        {{ 'attemptLaunch.stepState.' + step.progress | t }}.
                      </span>
                      {{ 'attemptLaunch.stepTitle.' + step.id | t }}
                      @if (step.id === 'pull') {
                        <span class="step__note">{{ 'attemptLaunch.stepPullNote' | t }}</span>
                      }
                    </p>

                    @switch (step.id) {
                      @case ('pull') {
                        @if (pullCommand(); as pull) {
                          <generic-code-block
                            [code]="pull"
                            language="powershell"
                            [showCopyButton]="true"
                            data-testid="pull-command"
                          />
                        }
                      }
                      @case ('run') {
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
                              (click)="requestCode.emit()"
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
                                language="powershell"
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
                          <p class="step__validity">
                            <span>{{ 'attemptLaunch.codeValidity' | t }}</span>
                            @for (item of codeList(); track item.code) {
                              <!--
                                Kit gap: the countdown ships its own "Pausar" button, and a paused
                                countdown never emits "expired". The student must not be able to
                                freeze the validity of a code the backend already invalidated, so
                                the pause is forced off and its button is hidden (see the styles).
                                The page also expires the code by the clock, on its own.
                              -->
                              <generic-countdown-timer
                                class="validity-timer"
                                [durationSeconds]="secondsLeft(item.expiresAt)"
                                [(paused)]="timerPaused"
                                (expired)="codeExpired.emit()"
                              />
                            }
                            <generic-button
                              variant="link"
                              size="sm"
                              [disabled]="!canRequest()"
                              (click)="requestCode.emit()"
                              data-testid="request-command"
                            >
                              {{ 'attemptLaunch.requestAnother' | t }}
                            </generic-button>
                          </p>
                        }
                      }
                      @default {
                        @if (state() === 'live') {
                          <p class="step__waiting" data-testid="waiting">
                            {{ 'attemptLaunch.waitingForApp' | t }}
                          </p>
                        }
                      }
                    }
                  </div>
                </li>
              }
            </ol>

            @if (state() === 'live' && code(); as current) {
              <div class="pair" data-testid="pair-code">
                <p class="pair__label">{{ 'attemptLaunch.pairHint' | t }}</p>
                <generic-code-block [code]="current.code" language="" [showCopyButton]="true" />
              </div>
            }
          </section>
        </generic-card>
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .flow {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        min-width: 0;
      }

      .flow__head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem 1rem;
      }

      .flow__title {
        margin: 0;
        font-size: 1.125rem;
      }

      .flow__text {
        margin: 0;
        max-width: 56ch;
        color: var(--tpi-text-secondary);
      }

      .flow__text--small {
        font-size: 0.875rem;
      }

      .steps {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .step {
        position: relative;
        display: grid;
        grid-template-columns: 1.75rem minmax(0, 1fr);
        column-gap: 0.875rem;
        padding-bottom: 1.25rem;
      }

      .step:last-child {
        padding-bottom: 0;
      }

      .step::before {
        content: '';
        position: absolute;
        top: 2rem;
        bottom: 0.125rem;
        left: 0.8125rem;
        width: 2px;
        background: var(--tpi-border);
      }

      .step:last-child::before {
        display: none;
      }

      .step__marker {
        display: grid;
        place-items: center;
        width: 1.75rem;
        height: 1.75rem;
        border: 2px solid var(--tpi-border);
        border-radius: 50%;
        background: var(--tpi-surface);
        color: var(--tpi-text-secondary);
        font-size: 0.8125rem;
        font-weight: 700;
      }

      .step[data-progress='active'] .step__marker {
        border-color: var(--tpi-primary);
        color: var(--tpi-text);
      }

      .step[data-progress='done'] .step__marker {
        border-color: var(--tpi-success);
      }

      .step[data-progress='blocked'] .step__marker {
        border-color: var(--tpi-warning);
      }

      .step__body {
        display: flex;
        flex-direction: column;
        gap: 0.625rem;
        min-width: 0;
      }

      .step__title {
        margin: 0;
        padding-top: 0.2rem;
        font-weight: 600;
      }

      .step[data-progress='done'] .step__title,
      .step[data-progress='todo'] .step__title {
        color: var(--tpi-text-secondary);
      }

      .step__note {
        font-weight: 400;
        color: var(--tpi-text-secondary);
      }

      .step__validity {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.75rem;
        margin: 0;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
      }

      /*
       * The kit countdown has no input to drop its pause button, so it is hidden from outside. The
       * selector reaches only the countdown's own button, never "Pedir otro código".
       */
      .validity-timer ::ng-deep button {
        display: none;
      }

      .done {
        display: flex;
        flex-wrap: wrap;
        gap: 0.375rem 1.25rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .done__item {
        display: inline-flex;
        align-items: center;
        gap: 0.375rem;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
      }

      .done__item generic-icon {
        color: var(--tpi-success);
      }

      .step__waiting {
        margin: 0;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
      }

      .pair {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding-top: 1rem;
        border-top: 1px solid var(--tpi-border);
      }

      .pair__label {
        margin: 0;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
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
export class LaunchFlowComponent {
  protected readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Moment of the flow, decided by the container. */
  readonly state = input.required<LaunchState>();
  /** Terminal currently chosen. */
  readonly shell = input.required<RunCommandShell>();
  /** Terminals the student can pick. */
  readonly shells = input.required<readonly LaunchShellOption[]>();
  /** The `docker pull`, or null for a local image or no image. */
  readonly pullCommand = input<string | null>(null);
  /** The `docker run`, the reason it could not be built, or null without a published image. */
  readonly runCommand = input<RunCommandResult<string> | null>(null);
  /** The current pairing code, if one was requested. */
  readonly code = input<PairingCode | null>(null);
  /** False while a request is in flight or the backend asked to wait. */
  readonly canRequest = input(false);

  /** The student asks for a new pairing code. */
  readonly requestCode = output<void>();
  /** The student picked another terminal. */
  readonly shellChange = output<RunCommandShell>();
  /** The countdown of the current code reached zero. */
  readonly codeExpired = output<void>();

  /** Steps listed as done once the app is connected. */
  protected readonly doneSteps = (
    Object.keys(launchStepProgress('connected')) as LaunchStepId[]
  ).filter(id => launchStepProgress('connected')[id] === 'done');
  /** Two-way state of the kit countdown pause; it is forced back to false (see the template). */
  protected readonly timerPaused = signal(false);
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
    // After the render, not before: the countdown must first see `true` and only then `false`,
    // otherwise the binding never changes and the countdown keeps its own paused state.
    afterRenderEffect(() => {
      if (this.timerPaused()) {
        this.timerPaused.set(false);
      }
    });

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

  protected onShell(value: string): void {
    const picked = this.shells().find(option => option.id === value);
    if (picked) {
      this.shellChange.emit(picked.id);
    }
  }
}
