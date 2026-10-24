import { NgTemplateOutlet } from '@angular/common';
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
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  MacChip,
  PairingCode,
  VmInstallCommands,
} from '../../data-access/assessment-pairing.models';
import {
  LaunchState,
  LaunchStepProgress,
  VmLaunchStepId,
  secondsUntil,
  vmLaunchStepProgress,
} from '../../data-access/launch-state';

/** One step of the sequence, ready to render. */
interface LaunchStepView {
  readonly id: VmLaunchStepId;
  /** Position shown in the marker, counted over the steps that are rendered. */
  readonly number: number;
  readonly progress: LaunchStepProgress;
}

/**
 * Presentational launch flow of a practical attempt on a Mac. Until the app connects it shows the
 * three steps in order: install the app (its command needs no code), open this attempt in it (where
 * the code is asked for, then the open button, the code to type and its validity), and accept the
 * consent in the app. Once an app is linked it confirms it and offers to open it again, with no new
 * code; a closed attempt offers nothing to launch. It owns no data: the container decides the state
 * and reacts to the outputs.
 */
@Component({
  selector: 'app-launch-vm-flow',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericCountdownTimer,
    GenericIcon,
    NgTemplateOutlet,
    TPipe,
  ],
  template: `
    @switch (state()) {
      @case ('closed') {
        <generic-callout tone="info" [title]="'attemptLaunch.closedTitle' | t">
          <p>{{ 'attemptLaunch.closedBody' | t }}</p>
        </generic-callout>
      }
      @case ('connected') {
        <ng-container [ngTemplateOutlet]="linked" />
      }
      @case ('paired') {
        <ng-container [ngTemplateOutlet]="linked" />
      }
      @default {
        <!--
          The three steps are always on screen, in the order the student does them. Installing needs
          no code, so its command is there from the start; the code is asked for in the step that
          uses it, because it lasts five minutes and installing can take longer.
        -->
        <generic-card>
          <section class="flow" aria-labelledby="launch-flow-title">
            <h2 id="launch-flow-title" class="flow-title">
              {{ 'attemptLaunch.vm.flowTitle' | t }}
            </h2>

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
                      <span class="sr-only">
                        {{ 'attemptLaunch.vm.stepState.' + step.progress | t }}.
                      </span>
                      {{ 'attemptLaunch.vm.stepTitle.' + step.id | t }}
                      @if (step.id === 'install') {
                        <span class="step-note">{{ 'attemptLaunch.vm.stepInstallNote' | t }}</span>
                      }
                    </p>

                    @switch (step.id) {
                      @case ('install') {
                        <!--
                          Once a code is asked for the app is installed: the step folds to one line so
                          the step in use stays in sight, and the command is one click away.
                        -->
                        @if (step.progress === 'done' && !installShown()) {
                          <div>
                            <generic-button
                              variant="link"
                              size="sm"
                              (click)="installShown.set(true)"
                              data-testid="show-install"
                            >
                              {{ 'attemptLaunch.vm.showInstall' | t }}
                            </generic-button>
                          </div>
                        } @else if (installCommands(); as commands) {
                          <!-- One command per kind of Mac: each installer stops on the other kind. -->
                          <p class="flow-text flow-text-small">
                            {{ 'attemptLaunch.vm.installHint' | t }}
                          </p>
                          <p class="flow-text flow-text-small" data-testid="which-mac">
                            {{ 'attemptLaunch.vm.whichMac' | t }}
                          </p>
                          @for (chip of chips; track chip) {
                            <div class="install-chip" [attr.data-testid]="'install-' + chip">
                              <p class="install-chip-title">
                                {{ 'attemptLaunch.vm.chipTitle.' + chip | t }}
                              </p>
                              @if (commands[chip]; as command) {
                                <generic-code-block
                                  [code]="command"
                                  language="bash"
                                  [showCopyButton]="true"
                                  [attr.data-testid]="'install-command-' + chip"
                                />
                              } @else {
                                <p class="flow-text flow-text-small">
                                  {{ 'attemptLaunch.vm.chipUnavailable' | t }}
                                </p>
                              }
                            </div>
                          }
                          <p class="flow-text flow-text-small">
                            {{ 'attemptLaunch.vm.installAfter' | t }}
                          </p>
                        } @else if (code()?.unixLaunchCommand; as command) {
                          <p class="flow-text flow-text-small">
                            {{ 'attemptLaunch.vm.installHint' | t }}
                          </p>
                          <generic-code-block
                            [code]="command"
                            language="bash"
                            [showCopyButton]="true"
                            data-testid="install-command"
                          />
                          <p class="flow-text flow-text-small">
                            {{ 'attemptLaunch.vm.installAfter' | t }}
                          </p>
                        } @else {
                          <p class="flow-text flow-text-small">
                            {{ 'attemptLaunch.vm.installUnavailable' | t }}
                          </p>
                        }
                      }
                      @case ('open') {
                        @switch (state()) {
                          @case ('empty') {
                            <p class="flow-text flow-text-small">
                              {{ 'attemptLaunch.vm.openEmptyHint' | t }}
                            </p>
                            <div>
                              <generic-button
                                variant="primary"
                                [disabled]="!canRequest()"
                                (click)="requestCode.emit()"
                                data-testid="request-command"
                              >
                                {{ 'attemptLaunch.vm.generate' | t }}
                              </generic-button>
                            </div>
                          }
                          @case ('expired') {
                            <generic-callout
                              tone="warning"
                              [title]="'attemptLaunch.vm.codeExpiredTitle' | t"
                            >
                              <p>{{ 'attemptLaunch.vm.codeExpiredBody' | t }}</p>
                              <generic-button
                                action
                                variant="primary"
                                size="sm"
                                [disabled]="!canRequest()"
                                (click)="requestCode.emit()"
                                data-testid="request-command"
                                data-focus-target="expired"
                              >
                                {{ 'attemptLaunch.vm.requestAnother' | t }}
                              </generic-button>
                            </generic-callout>
                          }
                          @default {
                            <p class="flow-text flow-text-small">
                              {{ 'attemptLaunch.vm.openHint' | t }}
                            </p>
                            <!--
                              Before the open button, not inside the app: the app reads its encrypted
                              session as soon as it starts, so macOS may ask for the Mac password before
                              any screen of the app is shown.
                            -->
                            <generic-callout
                              tone="info"
                              [live]="false"
                              [title]="'attemptLaunch.vm.keychainTitle' | t"
                              data-testid="keychain-notice"
                            >
                              <p>{{ 'attemptLaunch.vm.keychainBody' | t }}</p>
                            </generic-callout>
                            <div>
                              <generic-button
                                variant="primary"
                                (click)="openApp.emit()"
                                data-testid="open-app"
                                data-focus-target="open"
                              >
                                {{ 'attemptLaunch.vm.openApp' | t }}
                              </generic-button>
                            </div>
                            @if (code(); as current) {
                              <!-- The link carries no code: the student types this one in the app. -->
                              <div class="pair" data-testid="pair-code">
                                <p class="pair-label">{{ 'attemptLaunch.vm.pairHint' | t }}</p>
                                <generic-code-block
                                  [code]="current.code"
                                  language=""
                                  [showCopyButton]="false"
                                />
                                <generic-callout
                                  tone="warning"
                                  [live]="false"
                                  [title]="'attemptLaunch.vm.noPasteTitle' | t"
                                  data-testid="no-paste-notice"
                                >
                                  <p>{{ 'attemptLaunch.vm.noPasteBody' | t }}</p>
                                </generic-callout>
                              </div>
                            }
                            <ng-container [ngTemplateOutlet]="validity" />
                          }
                        }
                      }
                      @default {
                        <p class="flow-text flow-text-small">
                          {{ 'attemptLaunch.vm.consentHint' | t }}
                        </p>
                        @if (state() === 'live') {
                          <p class="step-waiting" data-testid="waiting">
                            {{ 'attemptLaunch.vm.waitingForApp' | t }}
                          </p>
                        }
                      }
                    }
                  </div>
                </li>
              }
            </ol>

            <ng-template #validity>
              <p class="step-validity">
                <span>{{ 'attemptLaunch.vm.codeValidity' | t }}</span>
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
                <!-- A link, not a second button: opening the app is the one action of this step. -->
                <generic-button
                  variant="link"
                  size="sm"
                  [disabled]="!canRequest()"
                  (click)="requestCode.emit()"
                  data-testid="request-command"
                >
                  {{ 'attemptLaunch.vm.requestAnother' | t }}
                </generic-button>
              </p>
            </ng-template>
          </section>
        </generic-card>
      }
    }

    <!--
      An app linked to the attempt, open or not. It opens on its stored session, so "Abrir la app"
      needs no code; another code is only for moving to another computer.
    -->
    <ng-template #linked>
      <generic-card>
        <section class="flow" aria-labelledby="launch-flow-title">
          <h2 id="launch-flow-title" class="flow-title">
            {{ 'attemptLaunch.vm.liveTitle' | t }}
          </h2>
          <!-- The whole path, behind the student now that the app is linked. -->
          <ul class="done" data-testid="done-steps">
            @for (id of doneSteps; track id) {
              <li class="done-item" [attr.data-step]="id">
                <generic-icon name="check" [size]="14" />
                <span>{{ 'attemptLaunch.vm.doneStep.' + id | t }}</span>
              </li>
            }
          </ul>
          <!--
            Not a live region: the status badge beside the page already announces the
            connection, and the last signal time changes on its own.
          -->
          @if (state() === 'connected') {
            <generic-callout
              tone="success"
              [live]="false"
              [title]="'attemptLaunch.vm.connectedTitle' | t"
            >
              <p>{{ 'attemptLaunch.vm.connectedBody' | t }}</p>
            </generic-callout>
            <p class="flow-text flow-text-small">{{ 'attemptLaunch.vm.connectedReopen' | t }}</p>
          } @else {
            <generic-callout
              tone="info"
              [live]="false"
              [title]="'attemptLaunch.vm.pairedTitle' | t"
              data-testid="paired-notice"
            >
              <p>{{ 'attemptLaunch.vm.pairedBody' | t }}</p>
            </generic-callout>
          }
          <div>
            <generic-button
              [variant]="state() === 'connected' ? 'secondary' : 'primary'"
              (click)="openApp.emit()"
              data-testid="open-app"
            >
              {{ 'attemptLaunch.vm.openApp' | t }}
            </generic-button>
          </div>
          <p class="flow-text flow-text-small">
            {{ 'attemptLaunch.vm.otherComputer' | t }}
            <generic-button
              variant="link"
              size="sm"
              [disabled]="!canRequest()"
              (click)="requestCode.emit()"
              data-testid="request-command"
            >
              {{ 'attemptLaunch.vm.requestAnother' | t }}
            </generic-button>
          </p>
        </section>
      </generic-card>
    </ng-template>
  `,
  styleUrl: './launch-vm-flow.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchVmFlowComponent {
  protected readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Moment of the flow, decided by the container. */
  readonly state = input.required<LaunchState>();
  /** The current pairing code, if one was requested. */
  readonly code = input<PairingCode | null>(null);
  /** Command that installs the macOS app on each kind of Mac, known without a code; null when unknown. */
  readonly installCommands = input<VmInstallCommands | null>(null);
  /** False while a request is in flight or the backend asked to wait. */
  readonly canRequest = input(false);

  /** The student asks for a new pairing code. */
  readonly requestCode = output<void>();
  /** The student asks to open the installed app (the link carries no code). */
  readonly openApp = output<void>();
  /** The countdown of the current code reached zero. */
  readonly codeExpired = output<void>();

  /** Kinds of Mac, in the order their install commands are shown. */
  protected readonly chips: readonly MacChip[] = ['apple', 'intel'];

  /** Steps listed as done once the app is connected. */
  protected readonly doneSteps = (
    Object.keys(vmLaunchStepProgress('connected')) as VmLaunchStepId[]
  ).filter(id => vmLaunchStepProgress('connected')[id] === 'done');
  /** The student unfolded the install step after asking for a code. */
  protected readonly installShown = signal(false);
  /** Two-way state of the kit countdown pause; it is forced back to false (see the template). */
  protected readonly timerPaused = signal(false);
  protected readonly steps = computed((): readonly LaunchStepView[] => {
    const progress = vmLaunchStepProgress(this.state());
    const ids: readonly VmLaunchStepId[] = ['install', 'open', 'consent'];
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
        this.focusInside('[data-focus-target="open"] button');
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
}
