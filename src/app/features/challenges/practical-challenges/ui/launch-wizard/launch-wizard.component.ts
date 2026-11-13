import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericCountdownTimer,
  GenericDisclosure,
  GenericDrawer,
  GenericIcon,
  GenericProgress,
  GenericSegmented,
  GenericSkeleton,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { WorkspaceStatus, PairingCode } from '../../data-access/assessment-pairing.models';
import { DockerRunTrouble } from '../../data-access/docker-run-help';
import { LaunchState } from '../../data-access/launch-state';
import { MandatoryConditionKind } from '../../data-access/mandatory-conditions';
import { LAUNCH_OS_GUIDE } from '../../data-access/launch-os-guide';
import { LaunchSoundsService } from '../../data-access/launch-sounds.service';
import {
  FORGE_PHRASE_COUNT,
  FORGE_PHRASE_MS,
  FORGE_READY_VISIBLE_MS,
  forgeProgress,
  nextPhraseIndex,
} from '../../data-access/launch-forge';
import { RunCommandResult, RunCommandShell } from '../../data-access/run-command';
import { hasOwnBackground } from '../../../utils/challenge-html.util';
import { ChallengeDescriptionComponent } from '../../../ui/challenge-description/challenge-description.component';
import { AttemptLaunchBriefComponent } from '../attempt-launch-brief/attempt-launch-brief.component';
import { IntroFact } from '../../../../courses/data-access/challenge-intro-facts';
import { LaunchBriefChip } from '../../data-access/launch-brief';
import { LaunchShellOption } from '../../data-access/launch-brief';
import { LaunchHelpComponent } from '../launch-help/launch-help.component';
import { BugGuardComponent } from '../bug-guard/bug-guard.component';
import { LaunchOs } from '../launch-short-command/launch-short-command.component';

const LEVELS = [1, 2, 3] as const;
const LAST_STAGE = 3;
const OS_IDS: readonly LaunchOs[] = ['windows', 'macos', 'linux'];
const TICK_MS = 250;
const SLOW_MS = 25_000;
const SPIN_MS = 900;

/**
 * Presentational wizard of the practical challenge. It opens on the statement at full size; from
 * there the student enters three levels (the computer, the download of the app and the link with
 * the app) drawn as game levels, with the summary of the attempt beside them. It overlaps the
 * creation of the repository with reading: while it is being created a thin bar under the levels
 * and a rotating phrase in the summary keep the student company, and only the code waits for it.
 * It owns no data: the container decides the state, and the code request goes up as an output.
 * Every button the student presses plays a short click, and the ones that open the app play the
 * ready sound.
 */
@Component({
  selector: 'app-launch-wizard',
  imports: [
    AttemptLaunchBriefComponent,
    BugGuardComponent,
    ChallengeDescriptionComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericCountdownTimer,
    GenericDisclosure,
    GenericDrawer,
    GenericIcon,
    GenericProgress,
    GenericSegmented,
    GenericSkeleton,
    GenericSpinner,
    LaunchHelpComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <section
      class="wz"
      [class.opening]="opening()"
      [attr.data-step]="stage()"
      [attr.data-os]="os()"
      [attr.aria-label]="'attemptLaunch.wizard.label' | t"
    >
      <header class="wz-head">
        <div class="wz-titles">
          <p class="eyebrow">{{ 'attemptLaunch.eyebrow' | t }}</p>
          <div class="wz-titlerow">
            <h1 class="wz-h1">
              @if (titleLoading()) {
                <span class="tpi-sr-only">{{ 'attemptLaunch.title' | t }}</span>
                <generic-skeleton variant="title" />
              } @else {
                {{ heading() }}
              }
            </h1>
            @if (chips().length > 0) {
              <ul class="chips" [attr.aria-label]="'attemptLaunch.briefChipsLabel' | t">
                @for (chip of chips(); track chip.label) {
                  <li>
                    <generic-badge
                      [tone]="chip.tone"
                      [appearance]="chip.tone === 'neutral' ? 'outline' : 'soft'"
                    >
                      {{ chip.label }}
                    </generic-badge>
                  </li>
                }
              </ul>
            }
          </div>
        </div>
        <div class="wz-head-btns">
          <generic-button variant="ghost" size="sm" block (click)="openDrawer('readme')">
            <generic-icon name="book" [size]="16" />
            {{ 'attemptLaunch.wizard.readme' | t }}
          </generic-button>
          <generic-button
            variant="ghost"
            size="sm"
            block
            (click)="openDrawer('help')"
            data-testid="wizard-help"
          >
            <generic-icon name="chat" [size]="16" />
            {{ 'attemptLaunch.wizard.help' | t }}
          </generic-button>
        </div>
      </header>

      <generic-card class="wz-main" padding="none" fill>
        <div class="wz-inner">
          <nav class="wz-steps" [attr.aria-label]="'attemptLaunch.wizard.levels' | t">
            @for (level of levels; track level) {
              <!-- ui-kit#341: wizard hex step indicator -->
              <button
                type="button"
                class="ws"
                [class.cur]="level === stage()"
                [class.done]="level < stage()"
                [class.spin]="level === spinning()"
                [attr.aria-current]="level === stage() ? 'step' : null"
                [attr.title]="'attemptLaunch.wizard.levelHint.' + level | t"
                [attr.tabindex]="stage() === 0 ? -1 : null"
                (click)="goTo(level)"
                [attr.data-testid]="'level-' + level"
              >
                <span class="hexw" aria-hidden="true">
                  <span class="hex">
                    <span class="num">
                      @if (level < stage()) {
                        <svg viewBox="0 0 8 8" class="star">
                          <path
                            d="M0 4h1v1H0zM1 5h1v1H1zM2 6h1v1H2zM3 5h1v1H3zM4 4h1v1H4zM5 3h1v1H5zM6 2h1v1H6zM7 1h1v1H7zM1 4h1v1H1zM2 5h1v1H2zM3 4h1v1H3zM4 3h1v1H4zM5 2h1v1H5zM6 1h1v1H6z"
                          />
                        </svg>
                      } @else {
                        {{ level }}
                      }
                    </span>
                  </span>
                </span>
                <span class="wt">
                  <small class="lv">{{ 'attemptLaunch.wizard.level' | t: { n: level } }}</small>
                  <span class="nm">{{ 'attemptLaunch.wizard.stages.' + level | t }}</span>
                  <span class="st">
                    {{ 'attemptLaunch.wizard.levelState.' + levelState(level) | t }}
                  </span>
                </span>
                @if (level < levels.length) {
                  <span class="ws-seg" aria-hidden="true"><i class="ws-seg-fill"></i></span>
                }
              </button>
            }
          </nav>
          @if (forgeVisible()) {
            <generic-progress
              class="forge"
              [class.done]="repoReady()"
              size="sm"
              [tone]="repoReady() ? 'success' : 'gold'"
              [value]="forgeValue()"
              [max]="100"
              [ariaLabel]="'attemptLaunch.wizard.repoState.bar' | t"
              data-testid="forge-bar"
            />
          }

          <div class="wp" [class.framed]="framedStatement()">
            <header class="wp-head">
              <h2 id="wizard-title" class="wp-title" tabindex="-1">
                {{ 'attemptLaunch.wizard.titles.' + stage() | t }}
              </h2>
              @if (stage() > 0) {
                <generic-segmented
                  size="sm"
                  [options]="osOptions()"
                  [value]="os()"
                  (valueChange)="onOs($event)"
                  [label]="'attemptLaunch.wizard.computer.osLabel' | t"
                  data-testid="wizard-os"
                />
              }
            </header>

            <div
              class="wp-body"
              [class.s3]="stage() === lastStage"
              [class.framed]="framedStatement()"
            >
              @switch (stage()) {
                @case (0) {
                  @if (introStatement(); as assignment) {
                    <div
                      class="assignment"
                      data-testid="wizard-assignment"
                      [class.framed]="framedStatement()"
                    >
                      <app-challenge-description [description]="assignment" />
                    </div>
                  } @else if (loading()) {
                    <div class="statement-loading" role="status" data-testid="wizard-loading">
                      <generic-spinner size="sm" label="" />
                      <span>{{ 'attemptPreparing.statusTitle' | t }}</span>
                    </div>
                  } @else if (failed()) {
                    <generic-callout tone="danger" data-testid="wizard-detail-failed">
                      <p>{{ 'attemptLaunch.wizard.detailUnavailable' | t }}</p>
                    </generic-callout>
                  } @else {
                    <ng-content select="[wizardStatement]">
                      @if (introStatement(); as assignment) {
                        <!-- The professor's statement, as the introduction showed it. -->
                        <div
                          class="assignment"
                          data-testid="wizard-assignment"
                          [class.framed]="framedStatement()"
                        >
                          <app-challenge-description [description]="assignment" />
                        </div>
                      } @else {
                        <app-attempt-launch-brief
                          [deadlineText]="null"
                          [statement]="statement()"
                          [markdown]="markdown()"
                          [loading]="statementLoading()"
                          [failed]="statementFailed()"
                          [mandatoryKind]="mandatoryKind()"
                        />
                      }
                    </ng-content>
                  }
                }
                @case (1) {
                  <div class="s3c" data-testid="stage-computer">
                    <section class="s2-sec">
                      <h3>{{ 'attemptLaunch.wizard.computer.need' | t }}</h3>
                      <ul class="req">
                        @for (req of guide().requirements; track req.key) {
                          <li>
                            <generic-icon [name]="req.icon" [size]="16" />
                            <span>{{ 'attemptLaunch.' + req.key | t }}</span>
                          </li>
                        }
                      </ul>
                    </section>
                    <section class="s2-sec">
                      <h3>{{ 'attemptLaunch.wizard.computer.verify' | t }}</h3>
                      <p class="small">{{ 'attemptLaunch.wizard.computer.verifyIntro' | t }}</p>
                      <generic-code-block
                        appearance="terminal"
                        [code]="guide().diagnostics"
                        [filename]="guide().terminal"
                        [showCopyButton]="true"
                        data-testid="diagnostics"
                      />
                      <p class="small">
                        {{ 'attemptLaunch.wizard.computer.errorLead' | t }}
                        <generic-button variant="link" size="sm" (click)="openDrawer('help')">
                          {{ 'attemptLaunch.wizard.computer.errorLink' | t }}
                        </generic-button>
                      </p>
                    </section>
                    <generic-disclosure
                      class="s2-rec"
                      density="compact"
                      [title]="'attemptLaunch.wizard.computer.recordTitle' | t"
                    >
                      <p class="small">{{ 'attemptLaunch.wizard.computer.recordBody' | t }}</p>
                    </generic-disclosure>
                  </div>
                }
                @case (2) {
                  <div class="s3c" data-testid="stage-download">
                    @if (guide().note) {
                      <generic-callout tone="warning" density="compact">
                        <p>{{ osText('note') }}</p>
                      </generic-callout>
                    }
                    <div class="s3c-cmd">
                      <p class="small">{{ 'attemptLaunch.wizard.download.lead' | t }}</p>
                      @if (downloadCommand(); as command) {
                        <generic-code-block
                          appearance="terminal"
                          [code]="command"
                          [filename]="guide().terminal"
                          [showCopyButton]="true"
                          data-testid="pull-command"
                        />
                      } @else if (guide().launch === 'command') {
                        <generic-callout tone="info" density="compact" data-testid="download-later">
                          <p>{{ 'attemptLaunch.wizard.download.afterCode' | t }}</p>
                        </generic-callout>
                      } @else {
                        <generic-callout tone="info" density="compact" data-testid="no-download">
                          <p>{{ 'attemptLaunch.wizard.download.unavailable' | t }}</p>
                        </generic-callout>
                      }
                    </div>
                    <div class="s3c-cols">
                      <ol class="s3c-steps">
                        @for (step of downloadSteps; track step; let index = $index) {
                          <li>
                            <span class="n" aria-hidden="true">{{ index + 1 }}</span>
                            <div>
                              <b>{{ 'attemptLaunch.wizard.download.' + step | t }}</b>
                              <small>{{ osText(step) }}</small>
                            </div>
                          </li>
                        }
                      </ol>
                      <generic-code-block
                        class="term-sample"
                        appearance="terminal"
                        [code]="terminalSample()"
                        [filename]="'attemptLaunch.wizard.download.sample' | t"
                      />
                    </div>
                    <generic-callout tone="info" density="compact">
                      <p>{{ osText('dlAlert') }}</p>
                    </generic-callout>
                  </div>
                }
                @default {
                  @if (phase() === 'preparing') {
                    <div class="s3-pending">
                      @if (pendingFailed()) {
                        <ng-content select="[wizardPending]" />
                      } @else {
                        <div class="waiting" role="status" data-testid="link-pending">
                          <div class="pix" aria-hidden="true">
                            @for (cell of pixels; track cell) {
                              <i class="pix-cell"></i>
                            }
                          </div>
                          <p class="retro">{{ 'attemptPreparing.statusTitle' | t }}</p>
                          <p class="small">{{ 'attemptPreparing.statusBody' | t }}</p>
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="s3-left">
                      @if (guide().note) {
                        <generic-callout tone="warning" density="compact">
                          <p>{{ osText('note') }}</p>
                        </generic-callout>
                      }
                      @if (state() === 'closed') {
                        <generic-callout
                          tone="danger"
                          [title]="'attemptLaunch.closedTitle' | t"
                          data-testid="launch-closed"
                        >
                          <p>{{ 'attemptLaunch.closedBody' | t }}</p>
                        </generic-callout>
                      } @else if (state() === 'connected') {
                        <div class="genrow linked">
                          <generic-badge tone="success">
                            {{ 'attemptLaunch.wizard.link.linkedBadge' | t }}
                          </generic-badge>
                          <generic-button
                            variant="ghost"
                            size="sm"
                            [disabled]="!canRequest()"
                            (click)="requestCode.emit()"
                            data-testid="request-command"
                          >
                            {{ 'attemptLaunch.wizard.link.closedApp' | t }}
                          </generic-button>
                        </div>
                      } @else {
                        <div class="genrow">
                          <generic-button
                            variant="primary"
                            block
                            [disabled]="!canGenerate() || waitingForActivation()"
                            (click)="requestCode.emit()"
                            data-testid="request-command"
                            [attr.data-focus-target]="state() === 'expired' ? 'expired' : null"
                          >
                            {{
                              (waitingForActivation()
                                ? 'attemptLaunch.wizard.link.waitActivation'
                                : state() === 'expired' || codeForOtherSystem()
                                  ? 'attemptLaunch.requestAnother'
                                  : 'attemptLaunch.wizard.link.generate'
                              ) | t
                            }}
                            <generic-icon name="arrow-right" [size]="16" />
                          </generic-button>
                          @if (creating()) {
                            <p class="small gen-wait">
                              <generic-icon name="clock" [size]="14" />
                              {{ 'attemptLaunch.wizard.link.waitRepo' | t }}
                            </p>
                          } @else if (liveCode()) {
                            <p class="small gen-only">
                              <generic-icon name="check" [size]="14" />
                              {{ 'attemptLaunch.wizard.link.generated.' + guide().launch | t }}
                            </p>
                          } @else if (state() === 'expired') {
                            <generic-callout
                              tone="warning"
                              density="compact"
                              [title]="'attemptLaunch.codeExpiredTitle' | t"
                            >
                              <p>{{ 'attemptLaunch.codeExpiredBody' | t }}</p>
                            </generic-callout>
                          } @else {
                            <p class="small pre-gen">
                              {{ 'attemptLaunch.wizard.link.preGen' | t }}
                            </p>
                          }
                        </div>

                        <div class="cmdslot">
                          @if (liveCode(); as code) {
                            <div class="codebox" data-testid="pairing-code">
                              <div class="cb-row">
                                <span
                                  class="cb-code"
                                  [attr.title]="'attemptLaunch.wizard.link.codeLabel' | t"
                                >
                                  {{ code.code }}
                                </span>
                                <generic-countdown-timer
                                  [endsAt]="code.expiresAt"
                                  format="clock"
                                  [label]="'attemptLaunch.wizard.link.validity' | t"
                                  (expired)="codeExpired.emit()"
                                />
                                <generic-button
                                  variant="ghost"
                                  size="sm"
                                  [disabled]="!canGenerate()"
                                  (click)="requestCode.emit()"
                                  data-testid="request-another"
                                >
                                  {{ 'attemptLaunch.requestAnother' | t }}
                                </generic-button>
                              </div>
                              <div class="cb-row2">
                                @if (guide().launch === 'app') {
                                  <generic-button
                                    variant="primary"
                                    size="sm"
                                    data-sound="ready"
                                    (click)="openApp(code.launchUri)"
                                    data-testid="open-app"
                                  >
                                    <generic-icon name="play" [size]="14" />
                                    {{ 'attemptLaunch.wizard.link.openApp' | t }}
                                  </generic-button>
                                  <span class="small">
                                    {{ 'attemptLaunch.wizard.link.openAppHint' | t }}
                                  </span>
                                } @else if (shortCommand(); as command) {
                                  <generic-code-block
                                    class="launch-cmd"
                                    appearance="terminal"
                                    data-sound="ready"
                                    [code]="command"
                                    [filename]="guide().terminal"
                                    [showCopyButton]="true"
                                    data-testid="launch-command"
                                  />
                                  @if (shortCommandIsFallback()) {
                                    <p class="small" data-testid="short-fallback-note">
                                      {{
                                        'attemptLaunch.shortCommand.shown'
                                          | t: { os: fallbackOsLabel() }
                                      }}
                                    </p>
                                  }
                                  @if (runCommand(); as full) {
                                    @if (full.ok) {
                                      <generic-disclosure
                                        [title]="'attemptLaunch.fullCommand.title' | t"
                                        [summary]="'attemptLaunch.fullCommand.hint' | t"
                                        data-testid="full-command"
                                      >
                                        <p class="small">
                                          {{ 'attemptLaunch.fullCommand.intro' | t }}
                                        </p>
                                        @if (shells().length > 1) {
                                          <generic-segmented
                                            size="sm"
                                            [options]="shellOptions()"
                                            [value]="shell()"
                                            (valueChange)="onShell($event)"
                                            [label]="'attemptLaunch.terminalLabel' | t"
                                            data-testid="shell-picker"
                                          />
                                        }
                                        <generic-code-block
                                          appearance="terminal"
                                          [code]="full.value"
                                          [filename]="shellLabel()"
                                          [showCopyButton]="true"
                                          data-testid="run-command"
                                        />
                                      </generic-disclosure>
                                    }
                                  }
                                } @else if (runCommand(); as command) {
                                  @if (command.ok) {
                                    @if (shells().length > 1) {
                                      <generic-segmented
                                        size="sm"
                                        [options]="shellOptions()"
                                        [value]="shell()"
                                        (valueChange)="onShell($event)"
                                        [label]="'attemptLaunch.terminalLabel' | t"
                                        data-testid="shell-picker"
                                      />
                                    }
                                    <generic-code-block
                                      class="launch-cmd"
                                      appearance="terminal"
                                      data-sound="ready"
                                      [code]="command.value"
                                      [filename]="shellLabel()"
                                      [showCopyButton]="true"
                                      data-testid="run-command"
                                    />
                                  } @else {
                                    <generic-callout
                                      tone="danger"
                                      density="compact"
                                      [title]="'attemptLaunch.commandErrorTitle' | t"
                                    >
                                      <p>
                                        {{ 'attemptLaunch.commandError.' + command.error.code | t }}
                                        {{ 'attemptLaunch.contactTeacher' | t }}
                                      </p>
                                    </generic-callout>
                                  }
                                } @else {
                                  <generic-callout
                                    tone="warning"
                                    density="compact"
                                    [title]="'attemptLaunch.imageMissingTitle' | t"
                                  >
                                    <p>{{ 'attemptLaunch.imageMissingBody' | t }}</p>
                                  </generic-callout>
                                }
                              </div>
                            </div>
                          } @else {
                            <div class="cmd-empty">
                              <generic-icon name="terminal" [size]="16" />
                              {{ 'attemptLaunch.wizard.link.empty' | t }}
                            </div>
                          }
                        </div>
                      }
                      <ol class="s3-steps">
                        @for (index of [0, 1]; track index) {
                          <li>
                            <span class="n" aria-hidden="true">{{ index + 1 }}</span>
                            {{ 'attemptLaunch.wizard.link.steps.' + index | t }}
                          </li>
                        }
                      </ol>
                    </div>

                    <div class="s3-right">
                      @if (state() === 'connected') {
                        <div class="linked-panel" data-testid="app-linked">
                          <generic-callout tone="success" density="compact">
                            <p>{{ 'attemptLaunch.wizard.link.linkedBody' | t }}</p>
                          </generic-callout>
                          <ol class="mini3">
                            @for (index of [0, 1, 2]; track index) {
                              <li>
                                <span class="n" aria-hidden="true">{{ index + 1 }}</span>
                                <b>
                                  {{ 'attemptLaunch.wizard.link.next.' + index + '.title' | t }}
                                </b>
                                <small>
                                  {{ 'attemptLaunch.wizard.link.next.' + index + '.body' | t }}
                                </small>
                              </li>
                            }
                          </ol>
                          <generic-callout tone="info" density="compact">
                            <p>{{ 'attemptLaunch.wizard.link.reopen' | t }}</p>
                          </generic-callout>
                        </div>
                      } @else if (
                        state() === 'empty' || state() === 'live' || state() === 'preparing'
                      ) {
                        <div class="waiting waiting--game" data-testid="waiting">
                          <div
                            class="waiting-head"
                            role="status"
                            aria-describedby="waiting-game-foot"
                          >
                            <div class="pix" aria-hidden="true">
                              @for (cell of pixels; track cell) {
                                <i class="pix-cell"></i>
                              }
                            </div>
                            <p class="retro">{{ 'attemptLaunch.wizard.link.waiting' | t }}</p>
                          </div>
                          <app-bug-guard class="bug-guard" ratio="16 / 9" />
                          <p id="waiting-game-foot" class="small waiting-foot">
                            {{ 'attemptLaunch.wizard.link.waitingBody.' + guide().launch | t }}
                          </p>
                        </div>
                      }
                    </div>
                  }
                }
              }
            </div>
          </div>
        </div>
      </generic-card>

      <generic-card class="wz-side" padding="none" fill>
        <aside class="side" aria-labelledby="wizard-summary-title">
          <div class="side-head">
            <h2 id="wizard-summary-title" class="eyebrow">
              {{ 'attemptLaunch.wizard.summary' | t }}
            </h2>
            @if (deadlineLeft(); as left) {
              <div class="dl-mini" [attr.title]="'attemptLaunch.wizard.deadlineHint' | t">
                <span class="dl-row">
                  <generic-icon name="clock" [size]="14" />
                  <b data-testid="deadline">{{ left }}</b>
                </span>
                @if (deadlineClose(); as close) {
                  <small data-testid="deadline-close">
                    {{ 'attemptLaunch.wizard.closes' | t: { date: close } }}
                  </small>
                }
              </div>
            }
          </div>
          @if (opening()) {
            <!-- Waiting messages go in the summary: the stages never give way to a loading screen. -->
            <div class="side-wait" role="status" data-testid="wizard-waiting">
              <ng-content select="[wizardOpening]" />
            </div>
          }
          <dl class="facts">
            @if (phase() === 'attempt') {
              <div>
                <dt>{{ 'attemptLaunch.wizard.app' | t }}</dt>
                <dd><ng-content select="[launchStatus]" /></dd>
              </div>
            }
            @if (repoReady() || creating()) {
              <div>
                <dt>{{ 'attemptLaunch.wizard.repo' | t }}</dt>
                <dd>
                  <generic-badge [tone]="repoReady() ? 'success' : 'gold'" data-testid="repo-chip">
                    {{
                      (repoReady()
                        ? 'attemptLaunch.wizard.repoState.ready'
                        : 'attemptLaunch.wizard.repoState.creating'
                      ) | t
                    }}
                  </generic-badge>
                </dd>
              </div>
            }
          </dl>
          @if (phraseVisible()) {
            <p
              class="repo-phrase"
              [class.slow]="forgeSlow()"
              [class.done]="repoReady()"
              role="status"
              aria-live="polite"
              data-testid="forge-phrase"
            >
              {{ forgeText() }}
            </p>
          }
          <hr class="sep" />
          <div
            class="side-scroll"
            tabindex="0"
            [attr.aria-label]="'attemptLaunch.wizard.details' | t"
          >
            <dl class="facts">
              @if (language(); as value) {
                <div data-fact="language">
                  <dt>{{ 'attemptLaunch.wizard.language' | t }}</dt>
                  <dd>
                    <generic-badge appearance="outline">{{ value }}</generic-badge>
                  </dd>
                </div>
              }
              @if (modality(); as value) {
                <div data-fact="modality">
                  <dt>{{ 'attemptLaunch.wizard.modality' | t }}</dt>
                  <dd>{{ value }}</dd>
                </div>
              }
              @for (fact of facts(); track fact.key) {
                <div [attr.data-fact]="fact.key">
                  <dt>{{ fact.label }}</dt>
                  <dd>{{ fact.value }}</dd>
                </div>
              }
            </dl>
            @if (helpers().length > 0) {
              <ul class="helpers">
                @for (helper of helpers(); track helper) {
                  <li>{{ helper }}</li>
                }
              </ul>
            }
          </div>
          <div class="side-foot">
            <div class="wz-nav">
              <generic-button
                variant="ghost"
                [disabled]="stage() === 0"
                (click)="back()"
                data-testid="wizard-back"
              >
                <generic-icon name="arrow-left" [size]="16" />
                {{ 'attemptLaunch.wizard.back' | t }}
              </generic-button>
              <generic-button
                variant="primary"
                [disabled]="stage() === lastStage"
                (click)="next()"
                data-testid="wizard-next"
              >
                {{
                  (stage() === 0 ? 'attemptLaunch.wizard.start' : 'attemptLaunch.wizard.next') | t
                }}
                <generic-icon name="arrow-right" [size]="16" />
              </generic-button>
            </div>
            <generic-button
              variant="link"
              size="sm"
              [disabled]="stage() === lastStage"
              (click)="goTo(lastStage)"
              data-testid="wizard-skip"
            >
              {{ 'attemptLaunch.wizard.skip' | t }}
            </generic-button>
          </div>
        </aside>
      </generic-card>

      <generic-drawer
        [(open)]="drawerOpen"
        side="right"
        size="lg"
        [title]="
          (drawer() === 'help' ? 'attemptLaunch.helpTitle' : 'attemptLaunch.wizard.readme') | t
        "
        [closeLabel]="'attemptLaunch.wizard.drawerClose' | t"
      >
        @if (drawer() === 'help') {
          <div class="drawer-help">
            <app-launch-help
              [troubles]="troubles()"
              [diagnostics]="diagnostics()"
              [showPairing]="showPairing()"
              [pairingCode]="pairingCode()"
            />
            <generic-callout tone="info" density="compact">
              <p>
                {{ 'attemptLaunch.wizard.helpComputer' | t }}
                <generic-button variant="link" size="sm" (click)="goFromDrawer(1)">
                  {{ 'attemptLaunch.wizard.helpComputerLink' | t }}
                </generic-button>
              </p>
            </generic-callout>
          </div>
        } @else {
          <app-attempt-launch-brief
            [deadlineText]="null"
            [statement]="statement()"
            [markdown]="markdown()"
            [loading]="statementLoading()"
            [failed]="statementFailed()"
          />
        }
      </generic-drawer>
    </section>
  `,
  styleUrl: './launch-wizard.component.css',
  // Every button pressed inside the wizard clicks: a delegated listener, so no button forgets it.
  host: { '(click)': 'onClick($event)', 'data-editor-viewport': '' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchWizardComponent {
  protected readonly i18n = inject(I18nPort);
  protected readonly sounds = inject(LaunchSoundsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Screen the wizard is on. `preparing`: the attempt is being created, so the levels work and the
   * link stage shows what the container projects; `attempt`: the attempt exists and the link stage
   * generates the code.
   */
  readonly phase = input<'preparing' | 'attempt'>('attempt');
  /**
   * The attempt is being created and the kind of challenge is still unknown (an inline one never
   * shows the desktop launch): the stages stay on the statement and the page projects its waiting
   * message into the summary column, so nothing on screen gives way to a loading screen.
   */
  readonly opening = input(false);
  /** Title of the challenge, as the heading of the screen. */
  readonly heading = input('');
  readonly titleLoading = input(false);
  /**
   * Stage to open on when the student comes from an earlier screen of the same flow (the level they
   * were on while the attempt was being created). A code, a linked app or a closed attempt still
   * open the link stage.
   */
  readonly resumeStage = input<number | null>(null);
  /** While preparing: the attempt was refused, so the link stage shows the container's failure. */
  readonly pendingFailed = input(false);
  /** Statement of the challenge. */
  readonly statement = input<string | null>(null);
  /**
   * The statement the professor wrote, in HTML, as the introduction of the challenge showed it.
   * When known, the first stage shows it, so the student reads the same statement as on the
   * introduction; the README of the repository (`statement`) stays in the README drawer.
   */
  readonly introStatement = input<string | null>(null);
  /**
   * The statement is a styled page of the professor and the first stage shows it: it fills the
   * whole panel, so its background does not sit as a box inside the panel's own.
   */
  protected readonly framedStatement = computed(
    () => this.stage() === 0 && hasOwnBackground(this.introStatement()),
  );
  readonly markdown = input(false);
  readonly statementLoading = input(false);
  readonly statementFailed = input(false);
  /** Loading state of the challenge details while preparing the attempt. */
  readonly loading = input(false);
  /** Whether the challenge details could not be loaded. */
  readonly failed = input(false);
  /** The attempt is not activated yet, so the student cannot generate its pairing code. */
  readonly waitingForActivation = input(false);
  /** The requirement a new attempt of this challenge is pinned to, shown under the statement. */
  readonly mandatoryKind = input<MandatoryConditionKind | null>(null);
  /** Time left until the deadline ("6 días 23 h"), or null without one. */
  readonly deadlineLeft = input<string | null>(null);
  /** When the deadline falls ("04/11, 20:46"), or null without one. */
  readonly deadlineClose = input<string | null>(null);
  /** Facts of the challenge (language, difficulty, modality), beside the title. */
  readonly chips = input<readonly LaunchBriefChip[]>([]);
  /** The rules of the attempt the introduction showed (attempts, time, threshold, due date, rewards). */
  readonly facts = input<readonly IntroFact[]>([]);
  /** What the attempt allows besides the code (items, the AI assistant), in words. */
  readonly helpers = input<readonly string[]>([]);
  /** State of the repository of the attempt, or null when the backend does not say. */
  readonly repoStatus = input<WorkspaceStatus | null>(null);

  /** Moment of the link stage, decided by the container. */
  readonly state = input.required<LaunchState>();
  /** `docker pull` of the app for Windows and Linux. */
  readonly pullCommand = input<string | null>(null);
  /** Command that installs the macOS app, or null while none is published. */
  readonly macosInstallCommand = input<string | null>(null);
  /** Long `docker run` with the code, used when the backend sends no short command. */
  readonly runCommand = input<RunCommandResult<string> | null>(null);
  /** Terminal the long command is written for, and the ones the student can pick. */
  readonly shell = input<RunCommandShell>('powershell');
  readonly shells = input<readonly LaunchShellOption[]>([]);
  readonly code = input<PairingCode | null>(null);
  readonly canRequest = input(false);
  /** A live code exists but was issued for another system's runtime, so it is not shown. */
  readonly codeForOtherSystem = input(false);
  /** Help content. */
  readonly troubles = input<readonly DockerRunTrouble[]>([]);
  readonly diagnostics = input('');
  readonly showPairing = input(false);
  readonly pairingCode = input<string | null>(null);

  /** The student asks for a new pairing code. */
  readonly requestCode = output<void>();
  readonly codeExpired = output<void>();
  readonly shellChange = output<RunCommandShell>();
  /** The operating system of the launch instructions; the parent page owns it. */
  readonly selectedOs = input<LaunchOs>('linux');
  /** The student picked another operating system; the parent stores it and sends it back. */
  readonly osChange = output<LaunchOs>();
  /** The stage the student moved to, so the next screen of the flow can open on it. */
  readonly stageChange = output<number>();

  protected readonly language = computed(
    () => this.chips().find(chip => chip.kind === 'language')?.label ?? null,
  );
  protected readonly modality = computed(
    () => this.chips().find(chip => chip.kind === 'modality')?.label ?? null,
  );
  protected readonly levels = LEVELS;
  protected readonly lastStage = LAST_STAGE;
  protected readonly downloadSteps = ['open', 'paste', 'wait'] as const;
  protected readonly pixels = [0, 1, 2, 3, 4, 5, 6, 7];
  /** Stage shown: 0 is the statement, 1 to 3 the levels. */
  protected readonly stage = signal(0);
  /** Level whose hexagon plays the level-up animation. */
  protected readonly spinning = signal<number | null>(null);
  protected readonly drawer = signal<'readme' | 'help'>('help');
  protected readonly drawerOpen = signal(false);
  /** The system of the launch instructions, owned by the parent page. */
  protected readonly os = this.selectedOs;
  protected readonly guide = computed(() => LAUNCH_OS_GUIDE[this.os()]);
  protected readonly osOptions = computed(() => {
    this.i18n.lang();
    return OS_IDS.map(id => ({
      value: id,
      label: this.i18n.t(`attemptLaunch.wizard.computer.os.${id}`),
    }));
  });

  protected readonly downloadCommand = computed(() =>
    this.guide().launch === 'app' ? this.macosInstallCommand() : this.pullCommand(),
  );
  protected readonly terminalSample = computed(() => {
    this.i18n.lang();
    return `${this.osText('term')}\n${this.guide().prompt} ▌`;
  });
  protected readonly liveCode = computed(() => (this.state() === 'live' ? this.code() : null));
  /** Short command with the code for the terminal of the picked system, when the backend sends it. */
  protected readonly shortCommand = computed(() => {
    const code = this.code();
    if (this.os() === 'windows') {
      return code?.windowsLaunchCommand ?? this.unixFallback();
    }
    return code?.unixLaunchCommand ?? null;
  });
  /**
   * Windows with no PowerShell one-liner falls back to the unix one, as the old launch flow did.
   * Only for the container runtime: the code on screen always belongs to the runtime of the
   * selected system, and macOS (the VM runtime, whose unix command is the installer) never
   * reaches here.
   */
  private readonly unixFallback = computed(() => {
    const code = this.code();
    return this.os() === 'windows' && this.guide().launch !== 'app' && !code?.windowsLaunchCommand
      ? (code?.unixLaunchCommand ?? null)
      : null;
  });
  protected readonly shortCommandIsFallback = computed(() => this.unixFallback() !== null);
  protected readonly fallbackOsLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('attemptLaunch.shortCommand.os.linux');
  });
  protected readonly shellOptions = computed(() =>
    this.shells().map(option => ({ value: option.id, label: option.label })),
  );
  protected readonly shellLabel = computed(
    () => this.shells().find(option => option.id === this.shell())?.label ?? this.guide().terminal,
  );

  private moved = false;
  private focusPending = false;
  private spinTimer: ReturnType<typeof setTimeout> | undefined;

  // ---- Repository creation: a bar and rotating phrases while it lasts --------------------------
  private readonly elapsedMs = signal(0);
  private readonly phraseIndex = signal(0);
  private readonly readyShown = signal(false);
  protected readonly creating = computed(() => this.repoStatus() === 'PROVISIONING');
  protected readonly repoReady = computed(() => this.repoStatus() === 'READY');
  protected readonly phraseVisible = computed(() => this.creating() || this.readyShown());
  protected readonly forgeVisible = computed(() => this.stage() > 0 && this.phraseVisible());
  protected readonly canGenerate = computed(() => this.canRequest() && !this.creating());
  protected readonly forgeValue = computed(() =>
    this.repoReady() ? 100 : forgeProgress(this.elapsedMs()),
  );
  protected readonly forgeSlow = computed(() => this.creating() && this.elapsedMs() > SLOW_MS);
  protected readonly forgeText = computed(() => {
    this.i18n.lang();
    if (this.repoReady()) {
      return this.i18n.t('attemptLaunch.wizard.repoState.done');
    }
    if (this.forgeSlow()) {
      return this.i18n.t('attemptLaunch.wizard.repoState.slow');
    }
    return this.i18n.t(`attemptLaunch.wizard.phrases.${this.phraseIndex()}`);
  });

  constructor() {
    // The clock of the bar and the phrase only run while the repository is being created.
    effect(onCleanup => {
      if (!this.creating()) {
        return;
      }
      untracked(() => this.elapsedMs.set(0));
      const startedAt = Date.now();
      const tick = setInterval(() => this.elapsedMs.set(Date.now() - startedAt), TICK_MS);
      const rotate = setInterval(
        () => this.phraseIndex.update(index => nextPhraseIndex(index, FORGE_PHRASE_COUNT)),
        FORGE_PHRASE_MS,
      );
      onCleanup(() => {
        clearInterval(tick);
        clearInterval(rotate);
      });
    });
    // After creating, "ready" stays a few seconds and the bar goes away on its own.
    let wasCreating = false;
    effect(onCleanup => {
      const creating = this.creating();
      if (wasCreating && this.repoReady()) {
        untracked(() => this.readyShown.set(true));
        const timer = setTimeout(() => this.readyShown.set(false), FORGE_READY_VISIBLE_MS);
        onCleanup(() => clearTimeout(timer));
      }
      wasCreating = creating;
    });

    // A student who already has a code, a connected app or a closed attempt lands on the last
    // stage, where it all is; a new one starts at the statement. Once the student moves, only the
    // student moves it again.
    effect(() => {
      const state = this.state();
      const resume = this.resumeStage();
      untracked(() => {
        if (this.moved) {
          return;
        }
        if (this.phase() === 'attempt' && state !== 'preparing' && state !== 'empty') {
          this.stage.set(LAST_STAGE);
        } else if (resume !== null && resume >= 0 && resume <= LAST_STAGE) {
          this.stage.set(resume);
        }
      });
    });
    // A refused attempt is news the student has to see wherever they are: the wizard goes to the
    // link stage, where the container shows the reason and the retry.
    effect(() => {
      if (this.pendingFailed()) {
        untracked(() => this.stage.set(LAST_STAGE));
      }
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.spinTimer));

    // Focus follows the content that replaces what the student was using: the command and its copy
    // button disappear when the code expires or a new one arrives, and focus would drop to <body>.
    // Nothing moves on the first render or when the student is working outside the wizard.
    let previous: { state: LaunchState; code: string | null } | undefined;
    afterRenderEffect(() => {
      const state = this.state();
      const code = this.code()?.code ?? null;
      const before = previous;
      previous = { state, code };
      if (before === undefined || this.stage() !== LAST_STAGE) {
        return;
      }
      if (state === 'expired' && before.state !== 'expired') {
        this.focusInside('[data-focus-target="expired"] button');
      } else if (state === 'live' && (before.state !== 'live' || before.code !== code)) {
        this.focusInside('#wizard-title');
      }
    });

    // Focus follows the stage the student moved to, never a stage the page chose.
    afterRenderEffect(() => {
      this.stage();
      if (this.focusPending) {
        this.focusPending = false;
        this.host.nativeElement.querySelector<HTMLElement>('#wizard-title')?.focus();
      }
    });
  }

  /**
   * Text of the picked system for one part of the stages.
   * @param part the part under `attemptLaunch.wizard.os.<id>`
   * @returns the translated text
   */
  protected osText(part: string): string {
    return this.i18n.t(`attemptLaunch.wizard.os.${this.os()}.${part}`);
  }

  /**
   * State of a level as its badge says it.
   * @param level the level, 1 to 3
   * @returns done, current or pending
   */
  protected levelState(level: number): 'done' | 'current' | 'pending' {
    if (level < this.stage()) {
      return 'done';
    }
    return level === this.stage() ? 'current' : 'pending';
  }

  protected goTo(index: number): void {
    if (index < 0 || index > LAST_STAGE || index === this.stage()) {
      return;
    }
    if (index > this.stage()) {
      // Moving forward (to the next level or jumping ahead) levels up the new hexagon.
      this.spinning.set(index);
      clearTimeout(this.spinTimer);
      this.spinTimer = setTimeout(() => this.spinning.set(null), SPIN_MS);
    }
    this.moved = true;
    this.focusPending = true;
    this.stage.set(index);
    this.stageChange.emit(index);
  }

  protected next(): void {
    this.goTo(this.stage() + 1);
  }

  protected back(): void {
    this.goTo(this.stage() - 1);
  }

  protected onShell(value: string): void {
    const picked = this.shells().find(option => option.id === value);
    if (picked) {
      this.shellChange.emit(picked.id);
    }
  }

  protected onOs(value: string): void {
    const picked = OS_IDS.find(id => id === value);
    if (picked) {
      this.osChange.emit(picked);
    }
  }

  protected openDrawer(kind: 'readme' | 'help'): void {
    this.drawer.set(kind);
    this.drawerOpen.set(true);
  }

  protected goFromDrawer(index: number): void {
    this.drawerOpen.set(false);
    this.goTo(index);
  }

  /**
   * Moves focus to an element of the wizard, unless the student is focused on something outside it.
   * @param selector element to focus, inside this component
   */
  private focusInside(selector: string): void {
    const host = this.host.nativeElement;
    const focused = this.document.activeElement;
    if (focused && focused !== this.document.body && !host.contains(focused)) {
      return;
    }
    host.querySelector<HTMLElement>(selector)?.focus();
  }

  /**
   * Opens the installed app with the code already loaded, through its own link.
   * @param uri the link of the app, from the pairing code
   */
  protected openApp(uri: string): void {
    this.document.defaultView?.location.assign(uri);
  }

  /**
   * Every enabled button the student presses clicks; the ones that open the app (the macOS
   * button and the copy of the command with the code) play the ready sound.
   * @param event the click inside the wizard
   */
  protected onClick(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('button');
    if (!button || button.disabled || button.closest('app-bug-guard')) {
      return;
    }
    this.sounds.play(button.closest('[data-sound="ready"]') ? 'ready' : 'tab');
  }
}
