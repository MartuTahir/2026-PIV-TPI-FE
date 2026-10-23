import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Observable,
  Subject,
  catchError,
  defer,
  finalize,
  forkJoin,
  from,
  of,
  shareReplay,
  switchMap,
  takeUntil,
  tap,
  throwError,
} from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericIcon,
  GenericPageLoading,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTitle,
  GenericTooltip,
  GenericViewToggle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  challengeErrorMessage,
  challengeErrorStatus,
} from '../../../data-access/challenge-error-message';
import { isQuestionAnswered, unansweredCount } from '../../data-access/answer-completeness';
import {
  AttemptLayout,
  readAttemptLayout,
  storeAttemptLayout,
} from '../../data-access/attempt-layout';
import { reviewOutcomeOf } from '../../data-access/attempt-review';
import { formatInScale, gradeScaleOf } from '../../data-access/grade-scale';
import {
  DevAttemptsData,
  isDevAttempt,
  loadDevAttempts,
  loadedDevAttempts,
} from '../../data-access/dev-attempts';
import { FORWARD_ONLY_KEY, hasBackendProblem } from '../../data-access/theory-bank.models';
import {
  AttemptResult,
  DraftSaved,
  StudentAnswer,
  StudentContent,
  engineClosesAtTimeUp,
  isDeadlinePassed,
} from '../../data-access/student-attempt.models';
import { readPreferredMode, storePreferredMode } from '../../data-access/preferred-mode';
import { StudentAttemptService } from '../../data-access/student-attempt.service';
import { IntegrityTelemetryService } from '../../data-access/integrity-telemetry.service';
import { isClosedByEngine } from '../../data-access/engine-closure';
import { SyncChannelService } from '../../../../roadmap/data-access/roadmap/sync-channel.service';
import {
  ChallengeWorldService,
  DEFAULT_WORLD,
  isRoadmapWorld,
} from '../../data-access/roadmap-world';
import { devPetFrom, StudentPetService } from '../../data-access/student-pet';
import { ArcadeWalkwayComponent } from '../../ui/arcade-walkway/arcade-walkway.component';
import { PresentationMode } from '../../data-access/content-catalog.models';
import { ARCADE_ENABLED } from '../../data-access/presentation-features';
import { QuestionOutcome } from '../../ui/arcade-walkway/question-outcome';
import { AttemptResultComponent } from '../../ui/attempt-result/attempt-result.component';
import { PresentationModePickerComponent } from '../../ui/presentation-mode-picker/presentation-mode-picker.component';
import { SentCheckComponent } from '../../ui/sent-check/sent-check.component';
import {
  AttemptNavItem,
  AttemptQuestionNavComponent,
} from '../../ui/attempt-question-nav/attempt-question-nav.component';
import { AttemptLinesComponent } from '../../ui/attempt-lines/attempt-lines.component';
import { AttemptStepperComponent } from '../../ui/attempt-stepper/attempt-stepper.component';
import { AttemptTimerComponent } from '../../ui/attempt-timer/attempt-timer.component';

/** How long the page waits after the last change before autosaving (HU61). */
export const AUTOSAVE_DELAY_MS = 1000;

/** How long the "on its way" animation stays at least, so it can be seen even when the request is fast. */
export const MIN_SENDING_MS = 700;

/** How long the green tick stays before the result comes up by itself. */
export const SENT_MS = 1600;

/**
 * How long the green tick stays in the arcade before the tour back starts by itself: long enough
 * for the student to press "Ver resultado", since the tour is what comes next (HU74).
 */
export const ARCADE_SENT_MS = 10_000;

/**
 * HU102: how long before the deadline the last autosave has to leave, for the time the request
 * takes. The backend takes no draft after the deadline, so a change in the last second does not
 * wait the whole {@link AUTOSAVE_DELAY_MS}.
 */
export const DEADLINE_SAVE_MARGIN_MS = 300;

/**
 * Where the delivery stands: nothing going on, asking, on its way, or done. Once done, the result
 * shows in the page itself (the classic detail, or the arcade's tour back and its sign).
 */
export type DeliveryStep = 'idle' | 'confirm' | 'sending' | 'sent';

/** Where the draft stands, for the status badge. */
type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/** The longest the arcade waits for roadmap's world and pet before it draws the defaults, in ms. */
const SCENE_WAIT_MS = 3000;

/**
 * Reads the backend error message, if any.
 * @param error the failed request
 * @param fallback what to show otherwise
 * @returns the message
 */
const messageOf = (error: unknown, fallback: string): string =>
  challengeErrorMessage(error, fallback);

/** The view the student picked for this attempt, or null while they have not (HU97). */
type ChosenMode = PresentationMode | null;

/** The session key where the student's mode for one attempt is kept. */
const modeKey = (attemptId: string): string => `tc.attempt-mode.${attemptId}`;

/**
 * Reads the view the student picked in this attempt. Without storage (private window, blocked
 * site data) it is null and the student is asked again.
 * @param attemptId the attempt
 * @returns the picked view, or null when there is none
 */
const storedMode = (attemptId: string): ChosenMode => {
  try {
    const stored = sessionStorage.getItem(modeKey(attemptId));
    return stored === 'CLASSIC' || stored === 'ARCADE' ? stored : null;
  } catch {
    // Sin storage la elección queda solo en memoria: al recargar se vuelve a preguntar.
    return null;
  }
};

/**
 * Keeps the view the student picked in this attempt, so a reload stays on it. Without storage
 * the choice only lasts while the page is open.
 * @param attemptId the attempt
 * @param mode      the picked view, or null to forget it
 */
const storeMode = (attemptId: string, mode: ChosenMode): void => {
  try {
    if (mode) {
      sessionStorage.setItem(modeKey(attemptId), mode);
    } else {
      sessionStorage.removeItem(modeKey(attemptId));
    }
  } catch {
    // Sin storage no se guarda nada: ver storedMode.
  }
};

/**
 * The student solves a theoretical challenge (HU61) and sees the result (HU62).
 *
 * The engine opens the attempt and redirects here with its `attemptId`; the
 * attempt itself authorizes every call. Answers autosave shortly after each
 * change, and submitting first flushes the pending save. The student only
 * answers while the attempt is `OPEN`; once the deadline passed it can still be
 * submitted, with what was saved before the deadline.
 */
@Component({
  selector: 'app-attempt-page',
  imports: [
    ArcadeWalkwayComponent,
    AttemptResultComponent,
    AttemptLinesComponent,
    AttemptQuestionNavComponent,
    AttemptStepperComponent,
    AttemptTimerComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericIcon,
    GenericSegmented,
    GenericPageLoading,
    GenericTitle,
    GenericTooltip,
    GenericViewToggle,
    PresentationModePickerComponent,
    SentCheckComponent,
    TPipe,
    NgTemplateOutlet,
  ],
  host: {
    '[class.arcade]': 'arcade()',
    '[class.with-side]': 'stageShown()',
    '[class.side-folded]': '!sideOpen()',
  },
  template: `
    <ng-template #monitoringNotice>
      <div role="status" aria-live="polite">
        <generic-callout tone="info" title="{{ 'theoretical.attempt.monitoring.title' | t }}">
          <p>{{ 'theoretical.attempt.monitoring.body' | t }}</p>
        </generic-callout>
      </div>
    </ng-template>
    <section class="attempt-page" [class.wide]="arcade()">
      @if (arcade()) {
        <!-- The arcade has no title bar, but the page keeps its heading for the outline and for readers. -->
        <h1 class="visually-hidden">{{ title() }}</h1>
      }
      <!-- The time and the save status: in the header, or over the scene in the arcade. -->
      <ng-template #status>
        @if ((view() && !submitted()) || showSaveBadge()) {
          <div class="header-status">
            @if (view() && !submitted()) {
              <!-- The eye shows or hides the time; hidden, it keeps counting and still ends the attempt. -->
              <button
                genericButton
                variant="quiet"
                size="sm"
                type="button"
                class="eye-toggle"
                [class.is-off]="!timerShown()"
                [attr.aria-pressed]="timerShown()"
                [title]="'theoretical.attempt.timer.toggle' | t"
                (click)="timerShown.set(!timerShown())"
              >
                <span class="eye-icon"><generic-icon name="eye" [size]="18" /></span>
                {{ 'theoretical.attempt.timer.show' | t }}
              </button>
              <!-- Counts against the backend's deadline: a reload does not start it over. -->
              <app-attempt-timer
                [class.visually-hidden]="!timerShown()"
                [closesAt]="view()?.closesAt ?? null"
                [serverTime]="view()?.serverTime ?? null"
                [receivedAt]="viewReceivedAt()"
                [stopped]="submitting()"
                (expired)="timeUp()"
              />
            }
            @if (showSaveBadge()) {
              <generic-badge [tone]="saveTone()" appearance="outline">
                {{ saveLabel() }}
              </generic-badge>
            }
          </div>
        }
      </ng-template>
      <!-- HU97: Clásico or Arcade while answering, the same control in the header and over the scene.
           The pressed option moves at once, so the click is seen before the view changes. -->
      <ng-template #modeControl>
        @if (canSwitchMode()) {
          <span class="mode-tool">
            <!-- The same small "?" as "Repartir parejo" in the composer, left of the control: what
                 each view is. -->
            <generic-tooltip
              [text]="'theoretical.attempt.modeSwitch.helpText' | t"
              position="bottom"
            >
              <button
                genericButton
                variant="quiet"
                size="sm"
                iconOnly
                type="button"
                class="help-dot"
                [attr.aria-label]="'theoretical.attempt.modeSwitch.help' | t"
              >
                ?
              </button>
            </generic-tooltip>
            <generic-segmented
              class="mode-switch"
              size="sm"
              [label]="'theoretical.attempt.modeSwitch.label' | t"
              [options]="modeOptions()"
              [value]="chosenMode() ?? 'CLASSIC'"
              (valueChange)="pickMode($event)"
            />
          </span>
        }
      </ng-template>
      <!-- The delivery on its way and done, in the page: a status the screen reader announces,
           and "Ver resultado" to skip the wait. In the arcade it sits over the scene. -->
      <ng-template #deliveryStatus>
        @if (delivering()) {
          <generic-callout
            class="delivery-status"
            [tone]="delivery() === 'sent' ? 'success' : 'info'"
            [title]="
              (delivery() === 'sent'
                ? 'theoretical.attempt.sent.title'
                : 'theoretical.attempt.sent.sendingTitle'
              ) | t
            "
          >
            <div class="delivery-stage">
              @if (delivery() === 'sending') {
                <svg class="plane" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                  <path d="M4 22 L44 4 L32 44 L23 28 Z M23 28 L44 4" />
                </svg>
                <p>{{ 'theoretical.attempt.sent.sending' | t }}</p>
              } @else {
                <app-sent-check size="2.5rem" />
                <p>{{ 'theoretical.attempt.sent.text' | t }}</p>
              }
            </div>
            @if (delivery() === 'sent') {
              <generic-button action variant="primary" size="sm" (click)="showResultNow()">
                {{ 'theoretical.attempt.sent.seeResult' | t }}
              </generic-button>
            }
          </generic-callout>
        }
      </ng-template>

      @if (!arcade()) {
        <!-- No panel: one row under the navbar with the way back, the challenge's title in the middle
             and the time and the view on the right, all at the same height. -->
        <header class="attempt-header">
          <div class="header-start">
            @if (roadmapLink) {
              <!-- In the top left corner, right by the sidebar and the navbar. -->
              <generic-button
                class="corner-back"
                variant="ghost"
                size="lg"
                (click)="backToRoadmap()"
              >
                {{ 'theoretical.attempt.header.backToRoadmap' | t }}
              </generic-button>
            }
          </div>
          <div class="titles">
            <generic-title [level]="1">{{ title() }}</generic-title>
            @if (forward()) {
              <p class="forward-note">{{ 'theoretical.attempt.header.forwardOnly' | t }}</p>
            }
          </div>
          <div class="header-side">
            <ng-container [ngTemplateOutlet]="status" />
            <ng-container [ngTemplateOutlet]="modeControl" />
          </div>
        </header>
      }

      <generic-page-loading
        [title]="'theoretical.attempt.loading' | t"
        [level]="2"
        [loading]="loading()"
      />
      @if (loading()) {
        <!-- The page loading above covers the first load. -->
      } @else if (loadError(); as message) {
        <generic-callout tone="danger" [title]="'theoretical.attempt.loadErrorTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      } @else if (needsModeChoice()) {
        <ng-container [ngTemplateOutlet]="monitoringNotice" />
        <!-- HU97: the student picks the view in the page itself; the questions come after it. -->
        <section class="mode-choice" aria-labelledby="mode-choice-title">
          <generic-card padding="md">
            <div class="mode-choice-body">
              <h2 id="mode-choice-title" class="mode-choice-title">
                {{ 'theoretical.attempt.modeChoice.title' | t }}
              </h2>
              <p class="mode-choice-hint">{{ 'theoretical.attempt.modeChoice.hint' | t }}</p>
              <app-presentation-mode-picker [(value)]="pendingMode" [world]="worlds.world()" />
              <div class="mode-choice-actions">
                <generic-button variant="primary" (click)="chooseMode(pendingMode())">
                  {{ 'theoretical.attempt.modeChoice.start' | t }}
                </generic-button>
              </div>
            </div>
          </generic-card>
        </section>
      } @else {
        @if (!submitted() && !waitingForEngine() && !closedByEngine()) {
          <ng-container [ngTemplateOutlet]="monitoringNotice" />
        }
        <!-- HU102: the wait for the engine's closure, in both modes and whatever the result says,
             so a failed request at the deadline never leaves the student without a way out. -->
        @if (engineNotice(); as attempt) {
          <app-attempt-result [result]="attempt" [onTimeLimit]="view()?.onTimeLimit ?? null" />
        }
        @if (engineWaitTimedOut() && waitingForEngine()) {
          <generic-callout tone="info" [title]="'theoretical.attempt.engineWait.timeoutTitle' | t">
            <p>{{ 'theoretical.attempt.engineWait.timeoutText' | t }}</p>
            <generic-button variant="secondary" (click)="retryEngineWait()">
              {{ 'theoretical.attempt.engineWait.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        @if (arcade()) {
          <!-- HU74: the walkway's door asks to confirm itself, so "Entregar" submits right away.
               Tracking the run makes "Jugar de nuevo" start a fresh walkway. -->
          <!-- The scene waits for roadmap's world and pet, so the student never sees the meadow and
               the drone first and the real ones swap in under their feet. -->
          @if (!sceneReady()) {
            <generic-page-loading
              [title]="'theoretical.attempt.loading' | t"
              [level]="2"
              [loading]="true"
            />
          }
          @for (run of sceneReady() ? [run()] : []; track run) {
            <!-- HU74: levelKind (TOWER) has no layout yet: pass [levelLayout] here when the tower exists. -->
            <app-arcade-walkway
              [questions]="view()?.questions ?? []"
              [world]="worlds.world()"
              [answers]="answers()"
              [pet]="pets.pet()"
              [disabled]="!canAnswer()"
              [submitted]="submitted()"
              [outcomes]="walkwayOutcomes()"
              [awaitingReview]="result()?.status === 'UNDER_REVIEW'"
              [canGoBack]="roadmapLink !== null"
              [gradeLabel]="gradeLabel()"
              [navigation]="view()?.navigation ?? 'FREE'"
              [lockedQuestions]="lockedQuestions()"
              [startIndex]="currentIndex()"
              (current)="arcadeIndex.set($event)"
              (answer)="answer($event.itemVersionId, $event.response)"
              (committed)="fixAt($event)"
              (exit)="submit()"
              (detail)="openDetail()"
              (backToRoadmap)="backToRoadmap()"
            >
              <!-- HU97: the controls of the page are over the scene itself, not in a bar above it. -->
              <div sceneCorner class="scene-controls">
                @if (roadmapLink) {
                  <generic-button variant="ghost" size="sm" (click)="backToRoadmap()">
                    {{ 'theoretical.attempt.header.backToRoadmap' | t }}
                  </generic-button>
                }
                <ng-container [ngTemplateOutlet]="modeControl" />
              </div>
              <div sceneCornerEnd class="scene-controls">
                <ng-container [ngTemplateOutlet]="status" />
              </div>
              @if (delivering()) {
                <div sceneCornerEnd class="scene-delivery">
                  <ng-container [ngTemplateOutlet]="deliveryStatus" />
                </div>
              }
            </app-arcade-walkway>
          }
          <!-- The detail comes below the walkway once the student asks for it, or at once when there is no grade. -->
          @if (arcadeDetail(); as attempt) {
            <div #detail class="attempt-detail" tabindex="-1">
              <app-attempt-result [result]="attempt" [questions]="view()?.questions ?? []" />
              @if (attempt.items.length > 0) {
                <div class="detail-actions">
                  <generic-button variant="primary" (click)="openReview()">
                    {{ 'theoretical.attempt.result.viewAnswers' | t }}
                  </generic-button>
                </div>
              }
              @if (dev()) {
                <generic-button variant="ghost" (click)="restart()">
                  {{ 'theoretical.attempt.dev.restart' | t }}
                </generic-button>
              }
            </div>
          }
        } @else {
          @if (delivery() === 'idle') {
            @if (result(); as attempt) {
              @if (attempt.status !== 'OPEN') {
                <div #detail class="attempt-detail" tabindex="-1">
                  <app-attempt-result
                    [result]="attempt"
                    [questions]="view()?.questions ?? []"
                    [detail]="showDetail()"
                    [onTimeLimit]="view()?.onTimeLimit ?? null"
                  />
                  @if (attempt.submitted && !showDetail()) {
                    <div class="detail-actions">
                      <generic-button variant="primary" (click)="openReview()">
                        {{ 'theoretical.attempt.result.viewAnswers' | t }}
                      </generic-button>
                      <generic-button variant="ghost" (click)="openDetail()">
                        {{ 'theoretical.attempt.result.showDetail' | t }}
                      </generic-button>
                    </div>
                  }
                  @if (dev() && attempt.submitted) {
                    <generic-button variant="ghost" (click)="restart()">
                      {{ 'theoretical.attempt.dev.restart' | t }}
                    </generic-button>
                  }
                </div>
              }
            }
          }
          <ng-container [ngTemplateOutlet]="deliveryStatus" />
          @if (currentQuestion(); as question) {
            <!-- HU102: while the engine closes the attempt, and once it closed it, its notice replaces
                 the questions. On its way, the delivery status above takes their place. -->
            @if (!submitted() && !waitingForEngine() && !closedByEngine() && !delivering()) {
              <!-- One question at a time in the middle of the screen, or all of them in lines (HU101). -->
              <div class="stage">
                <!-- The questions as a left sidebar, next to the platform's own, folded to a strip. -->
                <aside
                  id="attempt-questions"
                  class="stage-nav"
                  [class.is-folded]="!sideOpen()"
                  [attr.aria-label]="'theoretical.attempt.side.label' | t"
                >
                  <button
                    genericButton
                    variant="quiet"
                    size="sm"
                    type="button"
                    class="side-toggle"
                    aria-controls="attempt-questions"
                    [attr.aria-expanded]="sideOpen()"
                    [attr.aria-label]="
                      (sideOpen()
                        ? 'theoretical.attempt.side.fold'
                        : 'theoretical.attempt.side.unfold'
                      ) | t
                    "
                    (click)="toggleSide()"
                  >
                    <span
                      class="chevron"
                      [class.points-left]="sideOpen()"
                      [class.points-right]="!sideOpen()"
                    >
                      <generic-icon name="chevron" [size]="16" />
                    </span>
                    {{
                      (sideOpen()
                        ? 'theoretical.attempt.side.foldShort'
                        : 'theoretical.attempt.side.unfoldShort'
                      ) | t
                    }}
                  </button>
                  @if (sideOpen()) {
                    <app-attempt-question-nav
                      [items]="navItems()"
                      [current]="currentIndex()"
                      [free]="!forward()"
                      (go)="goTo($event)"
                    />
                  }
                  @if (sideOpen() && canChooseLayout()) {
                    <!-- HU101: next to the questions it lays out; only visual, the answers stay. -->
                    <generic-view-toggle
                      class="layout-switch"
                      [mode]="layout()"
                      [groupLabel]="'theoretical.attempt.layout.label' | t"
                      [cardsLabel]="'theoretical.attempt.layout.cards' | t"
                      [cardsTitle]="'theoretical.attempt.layout.cardsTitle' | t"
                      [listLabel]="'theoretical.attempt.layout.list' | t"
                      [listTitle]="'theoretical.attempt.layout.listTitle' | t"
                      (modeChange)="setLayout($event)"
                    />
                  }
                </aside>
                @if (lines()) {
                  <app-attempt-lines
                    class="stage-question"
                    [questions]="view()?.questions ?? []"
                    [answers]="answers()"
                    [gradeScale]="gradeScale()"
                    [disabled]="!canAnswer()"
                    (responseChange)="answer($event.itemVersionId, $event.response)"
                    (deliver)="askToSubmit()"
                  />
                } @else {
                  <app-attempt-stepper
                    class="stage-question"
                    [question]="question"
                    [position]="currentIndex() + 1"
                    [total]="view()?.questions?.length ?? 1"
                    [response]="answers()[question.itemVersionId]"
                    [gradeScale]="gradeScale()"
                    [disabled]="!canAnswer() || isFixed(question.itemVersionId)"
                    [canGoBack]="canGoBack()"
                    (responseChange)="answer(question.itemVersionId, $event)"
                    (back)="back()"
                    (next)="next()"
                    (deliver)="askToSubmit()"
                  />
                }
              </div>
            }
          }
        }

        <footer class="attempt-footer">
          @if (saveError(); as message) {
            <generic-callout tone="danger" [title]="'theoretical.attempt.saveErrorTitle' | t">
              <p>{{ message }}</p>
            </generic-callout>
          }
          @if (submitError(); as message) {
            <generic-callout tone="danger" [title]="'theoretical.attempt.submitErrorTitle' | t">
              <p>{{ message }}</p>
            </generic-callout>
          }
        </footer>
      }

      <!-- Delivery: the kit's confirmation, irreversible, so the focus starts on "Seguir respondiendo".
           It closes before the delivery runs; the arcade asks at its own door instead. -->
      <generic-confirm-modal
        destructive
        [open]="delivery() === 'confirm'"
        [title]="'theoretical.attempt.confirm.title' | t"
        [message]="lateNote() ?? ('theoretical.attempt.confirm.note' | t)"
        [confirmLabel]="'theoretical.attempt.confirm.confirm' | t"
        [cancelLabel]="'theoretical.attempt.confirm.keep' | t"
        (confirmed)="submit()"
        (cancelled)="cancelSubmit()"
      >
        @if (unanswered() > 0) {
          <p class="unanswered">
            @if (unanswered() === 1) {
              {{ 'theoretical.attempt.confirm.unansweredOne' | t }}
            } @else {
              {{ 'theoretical.attempt.confirm.unansweredMany' | t: { count: unanswered() } }}
            }
          </p>
        }
      </generic-confirm-modal>
    </section>
  `,
  styles: [
    `
      :host {
        /* HU101: the questions' sidebar, open or folded to a strip. */
        --side-width: 15rem;
        /* The page's own top and bottom margin: the classic height below takes it off too. */
        --page-pad-block: 1.5rem;
        display: block;
        padding: var(--page-pad-block) 1rem;
      }

      :host(.side-folded) {
        --side-width: 3rem;
      }

      /* With the questions' sidebar on screen, the page starts right after it. */
      :host(.with-side:not(.arcade)) {
        padding-inline-start: calc(var(--side-width) + 1rem);
      }

      /*
       * HU74: the arcade scene takes the whole width: its edges are the sidebar and the top bar, so
       * the page cancels the padding of the shell's content area and the scene loses its own frame.
       */
      :host(.arcade) {
        /*
         * The content area of the shell is centered and capped at 1600px: on a wide screen the page
         * reaches both edges anyway, from the rail to the right edge, by taking the difference
         * between its box and the space right of the rail (the padding is already inside that
         * difference: taking it off again left the scene 32px under the rail and past the right
         * edge). The rail and the padding are the shell's own variables, so the page follows them
         * if the shell changes.
         */
        margin: calc(-1 * var(--shell-pad-top, 22px))
          calc((100% - 100vw + var(--shell-rail-width, 64px)) / 2)
          calc(-1 * var(--shell-pad-bottom, 32px));
        padding: 0;
        /* The scene fills the window below the top bar, whose height the shell measures. */
        --walk-height: calc(100dvh - var(--shell-header-height, 3.5rem));
        --walk-frame: 0px;
        --walk-chrome: 0px;
        --walk-ratio: auto;
      }

      /* The switch over the scene: a plate that reads on any backdrop. */
      .scene-controls {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.35rem 0.6rem;
        border-radius: 0.5rem;
        background: color-mix(in srgb, var(--tpi-bg) 82%, transparent);
        color: var(--tpi-text);
      }

      @media (width <= 820px) {
        :host(.arcade) {
          margin: calc(-1 * var(--shell-pad-top, 18px)) calc(-1 * var(--shell-pad-inline, 16px)) 0;
        }
      }

      /* HU101: the attempt takes the whole width of the content area; the host padding is its margin. */
      /*
       * The classic attempt takes exactly the window under the navbar and scrolls inside itself, so
       * its header row (way back, title, time, view) never leaves the screen. The shell's padding and
       * the page's own come off the height, or the whole page would scroll a little.
       */
      .attempt-page {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr);
        gap: 2rem;
        height: calc(
          100dvh - var(--shell-header-height, 3.5rem) - var(--shell-pad-top, 22px) - var(
              --shell-pad-bottom,
              32px
            ) -
            2 * var(--page-pad-block)
        );
        overflow-y: auto;
        /* Reaching its end does not hand the wheel over to the window. */
        overscroll-behavior: contain;
      }

      .attempt-page.wide {
        grid-template-rows: none;
        gap: 0;
        height: auto;
        overflow: visible;
      }

      /*
       * The classic header, without a panel: the way back on the left, the title in the middle and
       * the time and the view on the right, on one row. At 200% zoom it wraps instead of cutting
       * anything off the right edge.
       */
      .attempt-header {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 0.75rem 3rem;
        /* Always in sight: it stays under the navbar while the rest of the page scrolls. */
        position: sticky;
        top: 0;
        z-index: 2;
        padding-block: 1rem 1.25rem;
        border-block-end: 1px solid var(--tpi-border);
        background: var(--tpi-bg);
      }

      /* Its button lives in the window's corner, so it takes no column of the row. */
      .header-start {
        display: contents;
      }

      /*
       * Out of the row and into the window's corner, just right of the sidebar and under the navbar
       * (the shell's own sizes), without widening anything.
       */
      .corner-back {
        position: fixed;
        top: calc(var(--shell-header-height, 3.5rem) + 0.5rem);
        left: calc(var(--shell-rail-width, 64px) + 0.5rem);
        z-index: 3;
      }

      :host(.with-side) .corner-back {
        left: calc(var(--shell-rail-width, 64px) + var(--side-width) + 0.5rem);
      }

      .titles {
        display: grid;
        gap: 0.2rem;
        min-width: 0;
        justify-self: start;
      }

      .forward-note {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .header-status {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        align-items: center;
      }

      @media (width <= 900px) {
        .attempt-header {
          grid-template-columns: minmax(0, 1fr);
          justify-items: start;
        }

        .header-side {
          justify-self: stretch;
        }
      }

      /* Clásico / Arcade with its small "?", as "Repartir parejo" in the composer. */
      .mode-tool {
        display: inline-flex;
        gap: 0.35rem;
        align-items: center;
      }

      .help-dot {
        display: grid;
        place-items: center;
        width: 1.15rem;
        height: 1.15rem;
        padding: 0;
        border: 1px solid var(--tpi-border);
        border-radius: 50%;
        background: transparent;
        color: var(--tpi-text-secondary);
        cursor: help;
        font: inherit;
        font-size: var(--fs-micro);
        font-weight: 700;
        line-height: 1;
      }

      .help-dot:hover,
      .help-dot:focus-visible {
        border-color: var(--tpi-primary);
        color: var(--tpi-text);
      }

      .help-dot:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      /* The right of the header: the time and, next to it, the view. */
      .header-side {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem 1.5rem;
        align-items: center;
        justify-content: flex-end;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      /*
       * The classic attempt: one panel, the questions in a side column and the question on screen
       * beside them, split by a line.
       */
      .stage {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas: 'question';
        align-items: stretch;
        /*
         * The panel fills the window down to its bottom and scrolls inside, so the row above (way back,
         * title, time and view) stays in place.
         */
        min-height: 22rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--tpi-radius-lg);
        background: var(--tpi-surface);
      }

      /* The side column: the grid of questions and, under it, how they are laid out (HU101). */
      /*
       * A left sidebar of its own: from the navbar down to the bottom of the window, right of the
       * platform's sidebar (the shell's sizes). Folded, only the strip with its button remains.
       */
      .stage-nav {
        position: fixed;
        top: var(--shell-header-height, 3.5rem);
        bottom: 0;
        left: var(--shell-rail-width, 64px);
        z-index: 2;
        display: grid;
        gap: 1.25rem;
        align-content: center;
        width: var(--side-width);
        overflow: visible;
        padding: 1.25rem;
        border-inline-end: 1px solid var(--tpi-border);
        background: color-mix(in srgb, var(--tpi-bg) 45%, var(--tpi-surface));
      }

      .stage-nav.is-folded {
        justify-items: center;
        padding-inline: 0.5rem;
      }

      /* A tab hanging off the sidebar's edge, at mid height, out of the content: it folds and unfolds it. */
      .side-toggle {
        position: absolute;
        /* Centred without a transform: the button's own press transform would make it jump away. */
        top: calc(50% - 1.75rem);
        left: 100%;
        z-index: 1;
        /* Vertical text keeps the tab narrow while it names its action. */
        writing-mode: vertical-rl;
        gap: var(--space-1);
        min-height: 3.5rem;
        padding: var(--space-2) var(--space-1);
        border: 1px solid var(--tpi-border);
        border-inline-start: 0;
        border-radius: 0 var(--tpi-radius-md, 8px) var(--tpi-radius-md, 8px) 0;
        background: color-mix(in srgb, var(--tpi-bg) 45%, var(--tpi-surface));
        color: var(--tpi-text-secondary);
        transition:
          color 0.15s,
          background 0.15s;
      }

      .side-toggle:active {
        transform: none;
      }

      .side-toggle:hover {
        background: var(--tpi-surface);
        color: var(--tpi-primary);
      }

      /* The kit's chevron points right (unfold): its wrapper turns it left to fold. */
      .chevron {
        display: inline-flex;
        transition: transform 0.2s;
      }

      .points-left {
        transform: rotate(180deg);
      }

      /* The eye of the time, crossed out while the time is hidden. */
      .eye-icon {
        position: relative;
        display: inline-flex;
      }

      .eye-toggle.is-off .eye-icon::after {
        position: absolute;
        inset: 50% 15%;
        height: 2px;
        border-radius: 1px;
        background: currentcolor;
        transform: rotate(-35deg);
        content: '';
      }

      .stage-question {
        /*
         * The box of anything absolute inside (the kit's hidden radio legends): without it they hang
         * from the page, slip past this scroll's clip and stretch the window in Líneas.
         */
        position: relative;
        grid-area: question;
        width: 100%;
        min-height: 0;
        overflow-y: auto;
        /* At the last question the wheel stops here: it never scrolls the page around the panel. */
        overscroll-behavior: contain;
        padding: 1.25rem 1.5rem 0;
      }

      /* Narrow screens: the numbers go in a band above the question. */
      @media (width <= 720px) {
        .stage-question {
          padding: 1rem;
        }
      }

      .attempt-footer {
        display: grid;
        gap: 0.75rem;
        justify-items: start;
      }

      .attempt-footer:empty {
        display: none;
      }

      .attempt-detail {
        display: grid;
        gap: 1rem;
      }

      .attempt-detail:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 0.25rem;
      }

      .attempt-page.wide .attempt-detail {
        padding: 1.5rem;
      }

      .detail-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
      }

      /* HU97: the view picker, in the page before the questions. */
      .mode-choice {
        width: min(100%, 56rem);
        justify-self: center;
      }

      .mode-choice-body {
        display: grid;
        gap: 1rem;
      }

      .mode-choice-title,
      .mode-choice-hint {
        margin: 0;
      }

      .mode-choice-hint {
        color: var(--tpi-text-secondary);
      }

      .mode-choice-actions {
        display: flex;
        justify-content: flex-end;
      }

      /* What is missing, under the delivery confirmation's warning. */
      .unanswered {
        margin: 0.75rem 0 0;
        font-weight: 600;
      }

      /* The delivery on its way: a paper plane, and then the green tick. */
      .delivery-stage {
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }

      .delivery-stage p {
        margin: 0;
      }

      .plane {
        flex: none;
        width: 2.5rem;
        height: 2.5rem;
        fill: none;
        stroke: var(--tpi-primary);
        stroke-width: 3;
        stroke-linejoin: round;
        stroke-linecap: round;
      }

      @media (prefers-reduced-motion: no-preference) {
        .plane {
          animation: fly 0.9s ease-in-out infinite alternate;
        }
      }

      @keyframes fly {
        from {
          transform: translate(-0.4rem, 0.25rem) rotate(-6deg);
        }

        to {
          transform: translate(0.4rem, -0.25rem) rotate(6deg);
        }
      }

      /* Over the arcade scene, under its time and save status. */
      .scene-delivery {
        margin-top: 0.5rem;
        max-width: 22rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptPageComponent {
  private readonly attempts = inject(StudentAttemptService);
  private readonly integrity = inject(IntegrityTelemetryService);

  /** Broadcasts a roadmap progress refresh once the attempt is delivered. */
  private readonly syncChannel = inject(SyncChannelService);

  /** The student's pet, which plays them in the arcade modes (roadmap, spike). */
  protected readonly pets = inject(StudentPetService);

  /** The challenge's roadmap world, which gives the arcade scene (roadmap, spike). */
  protected readonly worlds = inject(ChallengeWorldService);

  /** The attempt the engine opened, bound from `/attempts/:attemptId`. */
  readonly attemptId = input.required<string>();

  /** The questions and the saved draft. */
  readonly view = signal<StudentContent | null>(null);

  /**
   * HU102: the computer's clock when the view arrived, so the timer pairs it with the view's
   * `serverTime`. The timer is created again when the mode changes (it moves into the scene) and
   * without this it would take the server's time as current and start the count over.
   */
  readonly viewReceivedAt = signal<number | null>(null);

  /** The title of the challenge, from the engine; null until it arrives or when it does not. */
  readonly challengeTitle = signal<string | null>(null);

  /** The heading of the page: the challenge's own title, or a generic one while there is none. */
  readonly title = computed(
    () => this.challengeTitle() ?? this.i18n.t('theoretical.attempt.header.title'),
  );

  /** Whether and how the attempt was submitted. */
  readonly result = signal<AttemptResult | null>(null);

  /** Current answers, by question version. */
  readonly answers = signal<Record<number, unknown>>({});

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saveState = signal<SaveState>('idle');
  readonly savedAt = signal<string | null>(null);
  /** Where the delivery stands (confirmation, animation, result); the arcade shares it. */
  readonly delivery = signal<DeliveryStep>('idle');
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);

  /**
   * Questions whose answer is fixed, by question version. Only used in `FORWARD_ONLY`: the draft
   * sends these answers and no others, and the back refuses to change them. A saved answer was
   * fixed already, so a reload rebuilds this from the draft.
   */
  readonly committed = signal<ReadonlySet<number>>(new Set());

  /** The question the player reached on the walkway, from 0: the classic view opens on it (HU97). */
  readonly arcadeIndex = signal(0);

  /** The view the student picked when the attempt opened; null until they do (HU97). */
  readonly chosenMode = signal<ChosenMode>(null);

  /**
   * The card selected in the picker, before the student starts: it begins on the last view the
   * student used in any attempt, and on the classic one the first time (HU97).
   */
  readonly pendingMode = signal<PresentationMode>('CLASSIC');

  /** Whether this is a local test attempt, graded in the front. */
  readonly dev = computed(() => isDevAttempt(this.attemptId()));

  /** The question the student is on in the classic view of a free navigation, from 0. */
  readonly freeStep = signal(0);

  /**
   * How the classic view lays the questions out (HU101): one at a time or in lines. It starts on the
   * one picked in this attempt, else on the last one used, else one at a time.
   */
  readonly layout = signal<AttemptLayout>('cards');

  /** Whether the questions' sidebar is open; folded it leaves only its strip (HU101). */
  readonly sideOpen = signal(true);

  /** Whether the time shows; the student can hide it with the eye and it keeps counting. */
  readonly timerShown = signal(true);

  /** Opens or folds the questions' sidebar. */
  toggleSide(): void {
    this.sideOpen.update(open => !open);
  }

  /** Whether the classic stage (sidebar and question) is on screen. */
  readonly stageShown = computed(
    () =>
      !this.arcade() &&
      !this.loading() &&
      !this.needsModeChoice() &&
      !!this.currentQuestion() &&
      !this.submitted() &&
      !this.delivering(),
  );

  /** Whether the delivery is on its way or just done, with its status on screen. */
  readonly delivering = computed(() => {
    const step = this.delivery();
    return step === 'sending' || step === 'sent';
  });

  private readonly linesView = viewChild(AttemptLinesComponent);

  /** Bumped by "Jugar de nuevo", to start the walkway over. */
  readonly run = signal(0);

  /** Whether roadmap answered (or the wait ran out) for the world and the pet the walkway draws. */
  readonly sceneReady = signal(true);

  /**
   * Whether the detail per question shows: when the student asked for it ("Ver mis respuestas"),
   * and from the start in an attempt that was already submitted when the page opened.
   */
  readonly showDetail = signal(false);

  private readonly detailBox = viewChild<ElementRef<HTMLElement>>('detail');
  private readonly injector = inject(Injector);

  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /**
   * Unit the attempt was opened from, when the entry point provided it: the attempt then offers a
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

  /**
   * How each question went, once graded: the marks of the walkway's characters. An attempt under
   * review has them too: what was corrected shows its mark and the open answers wait with `…`.
   */
  readonly outcomes = computed<Record<number, QuestionOutcome> | null>(() => {
    const result = this.result();
    if (result?.status !== 'GRADED' && result?.status !== 'UNDER_REVIEW') {
      return null;
    }
    const outcomes: Record<number, QuestionOutcome> = {};
    for (const item of result.items) {
      outcomes[item.itemVersionId] = reviewOutcomeOf(item);
    }
    return outcomes;
  });

  /**
   * The outcomes the walkway gets: none while the delivery status is up. They start its tour
   * back, and the tour must wait until the status goes away by itself or with "Ver resultado".
   */
  readonly walkwayOutcomes = computed(() => (this.delivery() === 'idle' ? this.outcomes() : null));

  /** Whether the arcade view is offered at all (HU97). */
  private readonly arcadeEnabled = inject(ARCADE_ENABLED);

  /**
   * Whether the student still has to pick how to play: the view is the student's to choose, so
   * the attempt opens on the picker, once, and the questions come after (HU97).
   */
  readonly needsModeChoice = computed(
    () =>
      this.arcadeEnabled &&
      !this.loading() &&
      this.view() !== null &&
      !this.submitted() &&
      this.chosenMode() === null,
  );

  /** Whether the student can switch views while answering: after the first pick (HU97). */
  readonly canSwitchMode = computed(
    () => this.arcadeEnabled && this.chosenMode() !== null && !this.submitted(),
  );

  /** The two views of the mode control, in the language of the page (HU97). */
  readonly modeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'CLASSIC', label: this.i18n.t('theoretical.attempt.modeSwitch.classic') },
      { value: 'ARCADE', label: this.i18n.t('theoretical.attempt.modeSwitch.arcade') },
    ];
  });

  /** Whether the walkway is shown: the student picked the arcade view (HU97). */
  readonly arcade = computed(() => this.arcadeEnabled && this.chosenMode() === 'ARCADE');

  /** Whether the answers are fixed once the student moves past them (HU74). */
  readonly forward = computed(() => this.view()?.navigation === 'FORWARD_ONLY');

  /**
   * Whether the student can pick the layout of the classic view (HU101): while answering, and only
   * in a free navigation. A sequential one fixes each answer on "Continuar", so it stays one at a time.
   */
  readonly canChooseLayout = computed(
    () => !!this.view() && !this.arcade() && !this.forward() && !this.submitted(),
  );

  /** Whether the classic view shows every question in lines (HU101). */
  readonly lines = computed(() => this.layout() === 'list' && !this.forward());

  /**
   * The index of the question the student is on in the classic `FORWARD_ONLY` list: the first one
   * not fixed yet, or the last one when all are.
   */
  readonly forwardStep = computed(() => {
    const questions = this.view()?.questions ?? [];
    const first = questions.findIndex(question => !this.committed().has(question.itemVersionId));
    return first === -1 ? Math.max(questions.length - 1, 0) : first;
  });

  /**
   * The indexes, on the walkway, of the questions already fixed. The walkway is created again when
   * the student comes back from the list or reloads, so it gets them to keep those characters locked.
   */
  readonly lockedQuestions = computed<ReadonlySet<number>>(() => {
    const questions = this.view()?.questions ?? [];
    return new Set(
      questions.flatMap((question, index) =>
        this.committed().has(question.itemVersionId) ? [index] : [],
      ),
    );
  });

  /**
   * The question on screen in the classic view, from 0. Always one: in `FORWARD_ONLY` the first one
   * not fixed yet, otherwise the one the student moved to with "Continuar" and "Volver".
   */
  readonly currentIndex = computed(() => {
    const last = Math.max((this.view()?.questions.length ?? 1) - 1, 0);
    const index = this.forward() ? this.forwardStep() : this.freeStep();
    return Math.min(Math.max(index, 0), last);
  });

  /** The question on screen in the classic view, or undefined while nothing is loaded. */
  readonly currentQuestion = computed(() => this.view()?.questions[this.currentIndex()]);

  /** Whether "Volver" shows: free navigation only, and not on the first question (HU74). */
  readonly canGoBack = computed(() => !this.forward() && this.currentIndex() > 0);

  /** The side grid: whether each question has its whole answer and whether it is fixed. */
  readonly navItems = computed<AttemptNavItem[]>(() =>
    (this.view()?.questions ?? []).map(question => ({
      answered: isQuestionAnswered(question, this.answers()[question.itemVersionId]),
      fixed: this.isFixed(question.itemVersionId),
    })),
  );

  /** How many questions have no whole answer, for the warning before delivering. */
  readonly unanswered = computed(() =>
    unansweredCount(this.view()?.questions ?? [], this.answers()),
  );

  /** The grade as the walkway's sign shows it, such as `60,00 / 100`; null until it is graded. */
  readonly gradeLabel = computed(() => {
    const result = this.result();
    if (result?.status !== 'GRADED') {
      return null;
    }
    const scale = gradeScaleOf(result.gradeScale);
    return `${formatInScale(result.grade ?? 0, scale)} / ${scale}`;
  });

  /**
   * The result to show under the arcade walkway: once submitted, after the student
   * asks for the detail, or at once when there is no grade to wait for. Null otherwise.
   */
  readonly arcadeDetail = computed(() => {
    const result = this.result();
    if (!result?.submitted || this.delivery() !== 'idle') {
      return null;
    }
    return this.showDetail() || result.status !== 'GRADED' ? result : null;
  });

  /** The scale the student reads the points in (HU71); 100 until the view arrives. */
  readonly gradeScale = computed(() => gradeScaleOf(this.view()?.gradeScale));

  /** True once the attempt is frozen. */
  readonly submitted = computed(() => this.result()?.submitted ?? false);

  /**
   * Whether the student can still answer: only while the attempt is open. Once
   * the deadline passed the backend rejects new saves, although it still takes
   * the submission.
   */
  readonly canAnswer = computed(
    () => !this.loading() && !this.submitting() && this.result()?.status === 'OPEN',
  );

  /**
   * What the confirmation says when the deadline passed, instead of its usual note: what counts
   * is what was saved before it. Null while the student can still answer.
   */
  readonly lateNote = computed(() =>
    this.canAnswer() ? null : this.i18n.t('theoretical.attempt.confirm.noteLate'),
  );

  /**
   * Whether the save status shows: only once there is something to say (saving, saved, failed).
   * There is no "Sin cambios" badge.
   */
  readonly showSaveBadge = computed(
    () => this.canAnswer() && !!this.view() && this.saveState() !== 'idle',
  );

  /** Status badge text. */
  readonly saveLabel = computed(() => {
    this.i18n.lang();
    switch (this.saveState()) {
      case 'pending':
      case 'saving':
        return this.i18n.t('theoretical.attempt.save.saving');
      case 'saved':
        return this.i18n.t('theoretical.attempt.save.saved', {
          time: new Date(this.savedAt() ?? '').toLocaleTimeString(this.i18n.lang()),
        });
      case 'error':
        return this.i18n.t('theoretical.attempt.save.failed');
      default:
        return this.i18n.t('theoretical.attempt.save.idle');
    }
  });

  /** Status badge tone. */
  readonly saveTone = computed(() => {
    const state = this.saveState();
    if (state === 'error') {
      return 'danger';
    }
    return state === 'saved' ? 'success' : 'gold';
  });

  private timer: ReturnType<typeof setTimeout> | undefined;

  /** The timer that moves the delivery from the plane to the tick and to the result. */
  private phaseTimer: ReturnType<typeof setTimeout> | undefined;

  /** When the delivery started, for the minimum time of the plane. */
  private sendingSince = 0;

  /** Bumped on every change, so a save that finishes late never hides a newer one. */
  private changes = 0;

  /** Cancels work belonging to the previous attempt, including a restart of a dev attempt. */
  private readonly attemptChanged = new Subject<void>();
  private attemptEpoch = 0;

  /** One draft write at a time; delivery waits for it before sending the latest answers. */
  private draftSave: Observable<DraftSaved> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.timer);
      clearTimeout(this.phaseTimer);
      this.integrity.stop();
    });
    effect(() => {
      const attemptId = this.attemptId();
      untracked(() => this.load(attemptId));
    });
  }

  /**
   * Records an answer and schedules the autosave.
   * @param itemVersionId the question
   * @param response      the answer, or undefined to clear it
   */
  answer(itemVersionId: number, response: unknown): void {
    if (!this.canAnswer() || this.isFixed(itemVersionId)) {
      return;
    }
    this.answers.update(current => ({ ...current, [itemVersionId]: response }));
    this.scheduleSave();
  }

  /**
   * Whether an answer is fixed for good: only in `FORWARD_ONLY`, once the student moved past it.
   * @param itemVersionId the question
   * @returns true when the answer can no longer change
   */
  isFixed(itemVersionId: number): boolean {
    return this.forward() && this.committed().has(itemVersionId);
  }

  /**
   * The walkway fixed a question's answer (`FORWARD_ONLY`, by its index on the walkway).
   * @param index the question, from 0
   */
  fixAt(index: number): void {
    const question = this.view()?.questions[index];
    if (question) {
      this.fix(question.itemVersionId);
    }
  }

  /**
   * "Continuar" in the classic view. In `FORWARD_ONLY` it fixes the current question, which shows
   * the next one; in a free navigation it only moves to the next question.
   */
  next(): void {
    if (this.forward()) {
      const question = this.view()?.questions[this.forwardStep()];
      if (question) {
        this.fix(question.itemVersionId);
      }
      return;
    }
    const last = Math.max((this.view()?.questions.length ?? 1) - 1, 0);
    this.freeStep.set(Math.min(this.currentIndex() + 1, last));
  }

  /**
   * A square of the side grid: jumps to that question. Only a free navigation moves this way; a
   * sequential one keeps going with "Continuar".
   * @param index the question, from 0
   */
  goTo(index: number): void {
    const last = Math.max((this.view()?.questions.length ?? 1) - 1, 0);
    if (!this.forward() && index >= 0 && index <= last) {
      this.freeStep.set(index);
      // In lines every question is on screen: the square takes the student to it.
      if (this.lines()) this.linesView()?.reveal(index);
    }
  }

  /**
   * The student picked how the classic view lays the questions out (HU101). Only visual: the
   * answers and the pending autosave stay as they are.
   * @param layout the picked layout
   */
  setLayout(layout: AttemptLayout): void {
    this.layout.set(layout);
    storeAttemptLayout(this.attemptId(), layout);
  }

  /** "Volver" in the classic view: only a free navigation has it (HU74). */
  back(): void {
    if (this.canGoBack()) {
      this.freeStep.set(this.currentIndex() - 1);
    }
  }

  /** "Entregar" on the last question: asks first, and tells how many are left unanswered. */
  askToSubmit(): void {
    this.delivery.set('confirm');
  }

  /** "Seguir respondiendo": the student does not deliver yet. */
  cancelSubmit(): void {
    this.delivery.set('idle');
  }

  /**
   * The time is up: what is pending is saved and the attempt is submitted without asking. The
   * confirmation, if it was open, gives way to the delivery.
   *
   * HU102: when the engine closes the attempt itself (SUBMIT or CLOSE), the page does not submit
   * (the backend would reject it): it stops answering and waits for the engine's closure.
   */
  timeUp(): void {
    if (this.submitted() || this.submitting()) return;
    if (engineClosesAtTimeUp(this.view()?.onTimeLimit)) {
      clearTimeout(this.timer);
      this.delivery.set('idle');
      this.awaitEngineClosure();
      return;
    }
    this.submit();
  }

  /**
   * HU102: the time is up and the engine closes the attempt (SUBMIT or CLOSE). The questions give
   * way to a notice of what happens, until the result says the attempt was closed.
   */
  readonly waitingForEngine = computed(
    () =>
      engineClosesAtTimeUp(this.view()?.onTimeLimit) &&
      (this.result()?.status === 'DEADLINE_PASSED' || this.engineClosing()),
  );

  /** HU102: set at zero, before the result comes back as DEADLINE_PASSED. */
  private readonly engineClosing = signal(false);

  /** HU102: the engine closed the attempt without a submission (CLOSE): the questions stay hidden. */
  readonly closedByEngine = computed(() => this.result()?.status === 'CLOSED_BY_ENGINE');

  /**
   * HU102: the result whose notice tells what the engine does at time up. The classic view shows
   * it in its own detail once the result says so; before that (the result still reads OPEN, for
   * instance when every request failed) and in the arcade, which has no such detail, it comes here.
   */
  readonly engineNotice = computed<AttemptResult | null>(() => {
    const result = this.result();
    if (!result || result.submitted || (!this.waitingForEngine() && !this.closedByEngine())) {
      return null;
    }
    if (result.status === 'OPEN') return { ...result, status: 'DEADLINE_PASSED' };
    return this.arcade() ? result : null;
  });

  /**
   * HU102: the page asked for the result for the whole wait and the engine has not closed the
   * attempt yet. The student is told so and can ask again.
   */
  readonly engineWaitTimedOut = signal(false);

  /** HU102: asks again for the engine's closure after the wait ran out. */
  retryEngineWait(): void {
    this.awaitEngineClosure();
  }

  /**
   * HU102: asks for the result every few seconds until the engine closes the attempt: with
   * SUBMIT it arrives graded (or under review) and the result shows in the page; with CLOSE it arrives
   * as CLOSED_BY_ENGINE. A failed request is skipped, the next one tries again. When the asking
   * runs out with the attempt still open, the page says so instead of waiting forever.
   */
  private awaitEngineClosure(): void {
    const attemptId = this.attemptId();
    this.integrity.flushOnExit();
    const epoch = this.attemptEpoch;
    this.engineClosing.set(true);
    this.engineWaitTimedOut.set(false);
    this.attempts
      .awaitEngineClosure(attemptId)
      .pipe(takeUntil(this.attemptChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.result.set(result);
          if (isClosedByEngine(result)) {
            this.closedAtTimeUp(attemptId, result);
          }
        },
        complete: () => {
          // A wait cut by a change of attempt, a restart included, is not a timeout.
          const current = this.result();
          if (epoch !== this.attemptEpoch || (current && isClosedByEngine(current))) return;
          this.engineWaitTimedOut.set(true);
        },
      });
  }

  /**
   * HU102: the engine closed the attempt at time up. It ends like a delivery of the student: the
   * roadmap refreshes, FORWARD_ONLY fixes every answer and, when it was handed in, the result comes
   * up (in the arcade with a grade, after the walkway's tour back).
   * @param attemptId the attempt
   * @param result    the closing result
   */
  private closedAtTimeUp(attemptId: string, result: AttemptResult): void {
    this.engineClosing.set(false);
    if (!isDevAttempt(attemptId)) {
      this.syncChannel.broadcast({ type: 'roadmap_updated' });
    }
    if (!result.submitted) return;
    this.integrity.stop();
    if (this.forward()) {
      this.committed.set(new Set((this.view()?.questions ?? []).map(q => q.itemVersionId)));
    }
    this.showResultNow();
  }

  /**
   * Fixes a question's answer, so the draft sends it from now on and it cannot change.
   * @param itemVersionId the question
   */
  private fix(itemVersionId: number): void {
    if (!this.canAnswer() || this.committed().has(itemVersionId)) {
      return;
    }
    this.committed.update(current => new Set(current).add(itemVersionId));
    this.scheduleSave();
  }

  /** Marks a change and schedules the autosave after the last one. */
  private scheduleSave(): void {
    this.changes++;
    this.saveState.set('pending');
    clearTimeout(this.timer);
    // The autosave and the mode switch are not cancelled on destroy: aborting a draft that is
    // already on its way could drop the student's last answers.
    this.timer = setTimeout(
      () => this.flush().subscribe({ error: (error: unknown) => this.failSave(error) }),
      this.autosaveDelay(),
    );
  }

  /**
   * HU102: how long the autosave waits. Close to the deadline it leaves earlier, so an answer given
   * within the time is saved before the backend stops taking the draft.
   * @returns the wait in ms
   */
  private autosaveDelay(): number {
    const view = this.view();
    const received = this.viewReceivedAt();
    const deadline = view?.closesAt ? Date.parse(view.closesAt) : Number.NaN;
    const server = view?.serverTime ? Date.parse(view.serverTime) : Number.NaN;
    if (Number.isNaN(deadline) || Number.isNaN(server) || received === null) {
      return AUTOSAVE_DELAY_MS;
    }
    const left = deadline - (server + Date.now() - received);
    return Math.max(0, Math.min(AUTOSAVE_DELAY_MS, left - DEADLINE_SAVE_MARGIN_MS));
  }

  /**
   * The text of a failed call. The 409 of `FORWARD_ONLY` (HU74) and the one of the deadline
   * (HU102) are translated by their key; any other error shows what the backend said.
   * @param error the failed call
   * @param fallback what to show when the backend said nothing
   * @returns the message
   */
  private errorText(error: unknown, fallback: string): string {
    if (hasBackendProblem(error, 'answers', FORWARD_ONLY_KEY)) {
      return this.i18n.t('theoretical.attempt.errors.forwardOnly');
    }
    // The backend's text for the deadline is for logs ("el plazo del intento ya paso"): the
    // student reads ours, which also says what counts (HU102).
    return isDeadlinePassed(error)
      ? this.i18n.t('theoretical.attempt.errors.deadlinePassed')
      : messageOf(error, fallback);
  }

  private failSave(error: unknown): void {
    this.saveState.set('error');
    this.saveError.set(this.errorText(error, this.i18n.t('theoretical.attempt.errors.save')));
  }

  /**
   * Moves between the arcade and the list inside the attempt (HU97). The pending answers are
   * saved first; the answers stay the same in both modes.
   * @param mode the presentation to show
   */
  switchMode(mode: 'ARCADE' | 'CLASSIC'): void {
    if (!this.canAnswer()) return;
    // The classic view opens on the question the player reached (the free navigation can go there).
    if (mode === 'CLASSIC' && this.arcade()) {
      this.goTo(this.arcadeIndex());
    }
    const epoch = this.attemptEpoch;
    clearTimeout(this.timer);
    this.flush()
      .pipe(
        takeUntil(this.attemptChanged),
        finalize(() => {
          if (epoch === this.attemptEpoch) this.setMode(mode);
        }),
      )
      .subscribe({ error: (error: unknown) => this.failSave(error) });
  }

  /**
   * The student pressed a view in the mode control (HU97). Pressing the one already shown does nothing.
   * @param value the pressed option, `CLASSIC` or `ARCADE`
   */
  pickMode(value: string): void {
    if ((value === 'CLASSIC' || value === 'ARCADE') && value !== this.chosenMode()) {
      this.switchMode(value);
    }
  }

  /**
   * The student picked a view in the picker that opens the attempt.
   * @param mode the picked view
   */
  chooseMode(mode: PresentationMode): void {
    this.setMode(mode);
  }

  private setMode(mode: ChosenMode): void {
    this.chosenMode.set(mode);
    storeMode(this.attemptId(), mode);
    if (mode) storePreferredMode(mode);
  }

  /** Starts a test attempt over, with no answers. */
  restart(): void {
    loadedDevAttempts()?.resetDevDeadline(this.attemptId());
    this.showDetail.set(false);
    this.delivery.set('idle');
    this.freeStep.set(0);
    this.run.update(run => run + 1);
    this.load(this.attemptId());
  }

  /**
   * "Ver mis respuestas": goes to the review screen of this attempt
   * (`.../attempts/:attemptId/review`), which is its own page.
   */
  openReview(): void {
    this.delivery.set('idle');
    void this.router.navigate(['review'], { relativeTo: this.route });
  }

  /**
   * Opens the inline detail, from the result actions or the arcade's sign, and moves focus to it
   * (HU74).
   */
  openDetail(): void {
    this.showDetail.set(true);
    this.delivery.set('idle');
    this.revealDetail();
  }

  /** Scrolls the result in the page into view and moves the focus to it, once it is rendered. */
  private revealDetail(): void {
    afterNextRender(
      () => {
        const element = this.detailBox()?.nativeElement;
        element?.scrollIntoView?.({
          behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
        element?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Whether the student asked the system for less motion. */
  private prefersReducedMotion(): boolean {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  /**
   * Saves what is pending, if anything, and then submits (HU65 CA3). Past the
   * deadline nothing is saved: the backend freezes what was saved before it.
   */
  submit(): void {
    const blocked =
      this.submitting() ||
      this.submitted() ||
      this.loading() ||
      !this.view() ||
      // HU102: the engine hands in or closes this attempt itself; a submission would get a 409.
      this.waitingForEngine() ||
      this.closedByEngine();
    if (blocked) {
      // The kit already closed the confirmation: leaving 'confirm' would hide the questions and
      // keep the next "Entregar" from opening it again.
      if (this.delivery() === 'confirm') this.delivery.set('idle');
      return;
    }
    const canSave = this.canAnswer();
    const attemptId = this.attemptId();
    this.submitting.set(true);
    this.submitError.set(null);
    clearTimeout(this.timer);
    this.delivery.set('sending');
    this.sendingSince = Date.now();
    // Include the final answer without freezing it locally before the backend confirms the save.
    if (canSave && this.forward()) {
      this.saveState.set('pending');
    }
    // The test attempts grade in the front, once the pending answers are in.
    const devData = isDevAttempt(attemptId) ? loadedDevAttempts() : null;
    const submit$ = defer(() =>
      devData
        ? of(devData.gradeDevAttempt(attemptId, this.answers()))
        : this.attempts.submit(attemptId),
    );
    // HU102: a save that arrives after the deadline is rejected, but the delivery still goes:
    // what was saved before the deadline is what counts.
    const saved$ = canSave
      ? this.flush(true).pipe(
          catchError((error: unknown) => {
            if (!isDeadlinePassed(error)) return throwError(() => error);
            this.saveState.set('idle');
            return of(null);
          }),
        )
      : of(null);

    // Not cancelled when the page is destroyed: aborting the request could lose the student's
    // delivery, and the callbacks only write signals of a component that is gone.
    saved$
      .pipe(
        // The last events are confirmed before the delivery closes the attempt to telemetry.
        switchMap(() => this.integrity.drain()),
        switchMap(() => submit$),
        takeUntil(this.attemptChanged),
      )
      .subscribe({
        next: result => {
          this.submitting.set(false);
          this.result.set(result);
          if (result.submitted) this.integrity.stop();
          if (this.forward() && result.submitted) {
            this.committed.set(new Set((this.view()?.questions ?? []).map(q => q.itemVersionId)));
          }
          // A real delivery may complete its roadmap node: let the roadmap refresh its progress
          // without a manual reload. A local test attempt grades in the front and completes nothing.
          if (!devData) {
            this.syncChannel.broadcast({ type: 'roadmap_updated' });
          }
          this.finishSending();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.delivery.set('idle');
          if (this.saveState() === 'saving') {
            this.saveState.set('error');
          }
          this.submitError.set(
            this.errorText(error, this.i18n.t('theoretical.attempt.errors.submit')),
          );
        },
      });
  }

  /**
   * The delivery arrived: the plane keeps flying a moment if it was too fast to see, then the
   * green tick shows, and then the result. Under reduced motion there is no wait before the tick.
   * Before the arcade's tour back the tick stays longer, so "Ver resultado" can be pressed.
   */
  private finishSending(): void {
    const wait = this.prefersReducedMotion()
      ? 0
      : Math.max(0, MIN_SENDING_MS - (Date.now() - this.sendingSince));
    const sentMs = this.arcadeTourNext() ? ARCADE_SENT_MS : SENT_MS;
    clearTimeout(this.phaseTimer);
    this.phaseTimer = setTimeout(() => {
      this.delivery.set('sent');
      this.phaseTimer = setTimeout(() => this.showResultNow(), sentMs);
    }, wait);
  }

  /**
   * Leaves the green tick for what comes next: the result in the page, which gets the focus, or,
   * in the arcade with a grade, the walkway's own tour back, which ends in its sign.
   */
  showResultNow(): void {
    clearTimeout(this.phaseTimer);
    const tourNext = this.arcadeTourNext();
    this.delivery.set('idle');
    if (!tourNext) {
      this.revealDetail();
    }
  }

  /** Whether the walkway's tour back comes after the green tick: the arcade, with a grade. */
  private arcadeTourNext(): boolean {
    return this.arcade() && this.result()?.status === 'GRADED';
  }

  private load(attemptId: string): void {
    this.attemptEpoch++;
    this.attemptChanged.next();
    this.engineClosing.set(false);
    this.engineWaitTimedOut.set(false);
    this.draftSave = null;
    clearTimeout(this.timer);
    clearTimeout(this.phaseTimer);
    this.changes = 0;
    this.sendingSince = 0;
    this.view.set(null);
    this.result.set(null);
    this.answers.set({});
    this.committed.set(new Set());
    this.showDetail.set(false);
    this.saveState.set('idle');
    this.savedAt.set(null);
    this.submitting.set(false);
    this.submitError.set(null);
    this.loading.set(true);
    this.delivery.set('idle');
    this.freeStep.set(0);
    this.loadError.set(null);
    this.saveError.set(null);
    this.chosenMode.set(storedMode(attemptId));
    this.pendingMode.set(readPreferredMode() ?? 'CLASSIC');
    this.layout.set(readAttemptLayout(attemptId));
    this.challengeTitle.set(null);
    if (isDevAttempt(attemptId)) {
      this.loadDevAttempt(attemptId);
      return;
    }
    // The title is only the heading: when the engine cannot say it, the generic one stays.
    this.attempts
      .challengeTitle(attemptId)
      .pipe(
        catchError(() => of(null)),
        takeUntil(this.attemptChanged),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(title => this.challengeTitle.set(title));
    forkJoin({
      view: this.attempts.view(attemptId),
      result: this.attempts.result(attemptId),
    })
      .pipe(takeUntil(this.attemptChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ view, result }) => {
          const saved: Record<number, unknown> = {};
          for (const answer of view.draft?.answers ?? []) {
            saved[answer.itemVersionId] = answer.response;
          }
          this.answers.set(saved);
          // Whatever the draft already holds was fixed when it was saved (FORWARD_ONLY).
          this.committed.set(new Set(Object.keys(saved).map(Number)));
          this.savedAt.set(view.draft?.savedAt ?? null);
          this.saveState.set(view.draft ? 'saved' : 'idle');
          this.viewReceivedAt.set(Date.now());
          this.view.set(view);
          // A delivered attempt only opens on its detail: the back rejects its events, so none are sent.
          if (result.submitted) {
            this.integrity.stop();
          } else {
            this.integrity.start(attemptId, () => {
              const index = this.arcade() ? this.arcadeIndex() : this.currentIndex();
              return this.view()?.questions[index]?.itemVersionId ?? null;
            });
          }
          this.loadWorldAndPet(view.challengeId);
          this.result.set(result);
          // An attempt that was already submitted opens on its detail; the arcade has its sign.
          this.showDetail.set(result.submitted && !this.arcade());
          this.loading.set(false);
          // HU102: opened in the seconds between the deadline and the engine's closure.
          if (engineClosesAtTimeUp(view.onTimeLimit) && result.status === 'DEADLINE_PASSED') {
            this.awaitEngineClosure();
          }
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(
            challengeErrorStatus(error) === 404
              ? this.i18n.t('theoretical.attempt.errors.notFound')
              : challengeErrorStatus(error) === 403
                ? this.i18n.t('theoretical.attempt.errors.forbidden')
                : messageOf(error, this.i18n.t('theoretical.attempt.errors.generic')),
          );
        },
      });
  }

  /**
   * Opens a local test attempt. The quizzes are loaded on demand, in development mode only,
   * so the answer key never reaches a production bundle.
   * @param attemptId the test attempt from the route
   */
  private loadDevAttempt(attemptId: string): void {
    const ready = loadedDevAttempts();
    if (ready) {
      this.showDevAttempt(ready, attemptId);
      return;
    }
    from(loadDevAttempts())
      .pipe(takeUntil(this.attemptChanged), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // A slower load must not paint over the attempt the route moved to meanwhile.
        next: data => {
          if (this.attemptId() === attemptId) {
            this.showDevAttempt(data, attemptId);
          }
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set(this.i18n.t('theoretical.attempt.errors.notFound'));
        },
      });
  }

  /**
   * Asks roadmap for the world of the challenge and then for the student's pet in its course
   * (HU74). Both are decoration: when roadmap does not answer, the meadow and the drone stay.
   */
  private loadWorldAndPet(challengeId: string | null | undefined): void {
    this.sceneReady.set(false);
    // Decoration must never hold the attempt: past this wait the walkway opens with what it has.
    const giveUp = setTimeout(() => this.sceneReady.set(true), SCENE_WAIT_MS);
    this.worlds
      .resolve(challengeId)
      .pipe(
        switchMap(courseId => this.pets.load(courseId)),
        takeUntil(this.attemptChanged),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          clearTimeout(giveUp);
          this.sceneReady.set(true);
        }),
      )
      .subscribe();
  }

  private showDevAttempt(data: DevAttemptsData, attemptId: string): void {
    this.answers.set({});
    this.committed.set(new Set());
    const content = data.devContent(attemptId);
    this.viewReceivedAt.set(Date.now());
    this.view.set(content);
    // The test attempts of the arcade open with the arcade card selected, to save a click.
    if (content.presentationMode === 'ARCADE') this.pendingMode.set('ARCADE');
    // A test attempt can try any scene: `?devWorld=SNOW&devPet=PENGUIN` (or `CHICKEN:B`, or
    // `NONE` for the scene's character). Without them it plays the quiz's world and the default
    // pet, and never keeps the pet of an earlier attempt: the pet service outlives the page.
    const query = this.route.snapshot.queryParamMap;
    const devWorld = query.get('devWorld')?.trim().toUpperCase();
    this.worlds.use(
      isRoadmapWorld(devWorld) ? devWorld : (data.devWorld(attemptId) ?? DEFAULT_WORLD),
    );
    this.pets.use(devPetFrom(query.get('devPet')));
    this.sceneReady.set(true);
    this.result.set(data.devOpenResult(attemptId));
    this.saveState.set('idle');
    this.loading.set(false);
  }

  /** Sends the latest draft after an earlier write finishes; delivery also includes the final answer. */
  private flush(includeUncommitted = false): Observable<DraftSaved | null> {
    return defer(() => {
      if (this.draftSave) {
        return this.draftSave.pipe(switchMap(() => this.flush(includeUncommitted)));
      }
      const finalAnswer =
        includeUncommitted &&
        this.forward() &&
        Object.entries(this.answers()).some(
          ([id, response]) => response !== undefined && !this.committed().has(Number(id)),
        );
      if (this.saveState() !== 'pending' && this.saveState() !== 'error' && !finalAnswer) {
        return of(null);
      }
      const answers: StudentAnswer[] = Object.entries(this.answers())
        .filter(
          ([id, response]) =>
            response !== undefined &&
            (includeUncommitted || !this.forward() || this.committed().has(Number(id))),
        )
        .map(([id, response]) => ({ itemVersionId: Number(id), response }));
      const sent = this.changes;
      const attemptId = this.attemptId();
      this.saveState.set('saving');
      const write$ = isDevAttempt(attemptId)
        ? of({ savedAt: new Date().toISOString() })
        : this.attempts.saveDraft(attemptId, answers);
      const request: Observable<DraftSaved> = write$.pipe(
        takeUntil(this.attemptChanged),
        tap(saved => {
          this.draftSave = null;
          // FORWARD_ONLY fixes a persisted answer in the backend, even if delivery then fails.
          if (includeUncommitted && this.forward()) {
            this.committed.update(
              current => new Set([...current, ...answers.map(answer => answer.itemVersionId)]),
            );
          }
          this.savedAt.set(saved.savedAt);
          this.saveError.set(null);
          this.saveState.set(sent === this.changes ? 'saved' : 'pending');
        }),
        finalize(() => {
          if (this.draftSave === request) this.draftSave = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.draftSave = request;
      return request;
    });
  }
}
