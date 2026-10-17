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
  EMPTY,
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
  take,
  takeUntil,
  takeWhile,
  tap,
  throwError,
  timer,
} from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  challengeErrorMessage,
  challengeErrorStatus,
} from '../../../data-access/challenge-error-message';
import { isQuestionAnswered, unansweredCount } from '../../data-access/answer-completeness';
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
import { SyncChannelService } from '../../../../roadmap/data-access/roadmap/sync-channel.service';
import { ChallengeWorldService, DEFAULT_WORLD } from '../../data-access/roadmap-world';
import { StudentPetService } from '../../data-access/student-pet';
import { ModeChoiceDialogComponent } from '../../ui/mode-choice-dialog/mode-choice-dialog.component';
import { ToggleSwitchComponent } from '../../ui/toggle-switch/toggle-switch.component';
import { ArcadeWalkwayComponent } from '../../ui/arcade-walkway/arcade-walkway.component';
import { PresentationMode } from '../../data-access/content-catalog.models';
import { ARCADE_ENABLED } from '../../data-access/presentation-features';
import { QuestionOutcome } from '../../ui/arcade-walkway/question-outcome';
import { AttemptResultComponent } from '../../ui/attempt-result/attempt-result.component';
import { AttemptResultDialogComponent } from '../../ui/attempt-delivery/attempt-result-dialog.component';
import { SubmitConfirmDialogComponent } from '../../ui/attempt-delivery/submit-confirm-dialog.component';
import { SubmitSentDialogComponent } from '../../ui/attempt-delivery/submit-sent-dialog.component';
import {
  AttemptNavItem,
  AttemptQuestionNavComponent,
} from '../../ui/attempt-question-nav/attempt-question-nav.component';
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

/** HU102: how often the page asks for the result while the engine closes the attempt. */
export const ENGINE_CLOSE_POLL_MS = 5000;

/**
 * HU102: how many times it asks before giving up (3 minutes). The engine closes the attempt
 * about 30 seconds after the deadline; the student can always reload afterwards.
 */
export const ENGINE_CLOSE_POLL_LIMIT = 36;

/** Where the delivery stands: nothing going on, asking, on its way, done, or showing the result. */
export type DeliveryStep = 'idle' | 'confirm' | 'sending' | 'sent' | 'result';

/** Where the draft stands, for the status badge. */
type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/**
 * HU102: whether the engine already closed the attempt after the time ran out: it was handed in
 * (SUBMIT) or closed without a submission (CLOSE).
 * @param result the attempt's result
 * @returns true once it is no longer open
 */
const isClosedByEngine = (result: AttemptResult): boolean =>
  result.submitted || result.status === 'CLOSED_BY_ENGINE';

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
    ModeChoiceDialogComponent,
    AttemptResultComponent,
    AttemptResultDialogComponent,
    AttemptQuestionNavComponent,
    AttemptStepperComponent,
    AttemptTimerComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    SubmitConfirmDialogComponent,
    SubmitSentDialogComponent,
    ToggleSwitchComponent,
    TPipe,
    NgTemplateOutlet,
  ],
  host: { '[class.arcade]': 'arcade()' },
  template: `
    <section class="attempt-page" [class.wide]="arcade()">
      @if (arcade()) {
        <!-- The arcade has no title bar, but the page keeps its heading for the outline and for readers. -->
        <h1 class="visually-hidden">{{ 'theoretical.attempt.header.title' | t }}</h1>
      }
      <!-- The time and the save status: in the header, or over the scene in the arcade. -->
      <ng-template #status>
        @if ((view() && !submitted()) || showSaveBadge()) {
          <div class="header-status">
            @if (view() && !submitted()) {
              <!-- Counts against the backend's deadline: a reload does not start it over. -->
              <app-attempt-timer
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

      @if (!arcade()) {
        <header class="attempt-header">
          <div class="titles">
            <generic-title [level]="1">
              {{ 'theoretical.attempt.header.title' | t }}
            </generic-title>
            <generic-subtitle>{{ 'theoretical.attempt.header.subtitle' | t }}</generic-subtitle>
            @if (forward()) {
              <generic-subtitle>
                {{ 'theoretical.attempt.header.forwardOnly' | t }}
              </generic-subtitle>
            }
          </div>
          @if (roadmapLink) {
            <generic-button variant="ghost" size="sm" (click)="backToRoadmap()">
              {{ 'theoretical.attempt.header.backToRoadmap' | t }}
            </generic-button>
          }
          @if (canSwitchMode()) {
            <!-- HU97: the student can go to the arcade, and come back, while answering. In the arcade the
               switch lives inside the scene. -->
            <app-toggle-switch
              class="mode-switch"
              [label]="'theoretical.attempt.modeSwitch.arcadeLabel' | t"
              [checked]="false"
              (checkedChange)="switchMode($event ? 'ARCADE' : 'CLASSIC')"
            />
          }
          <ng-container [ngTemplateOutlet]="status" />
        </header>
      }

      @if (loading()) {
        <generic-spinner [label]="'theoretical.attempt.loading' | t" />
      } @else if (loadError(); as message) {
        <generic-callout tone="red" [title]="'theoretical.attempt.loadErrorTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      } @else if (needsModeChoice()) {
        <!-- The questions wait for the choice made in the modal below. -->
      } @else {
        @if (arcade()) {
          <!-- HU74: the walkway's door asks to confirm itself, so "Sí" submits right away.
               Tracking the run makes "Jugar de nuevo" start a fresh walkway. -->
          @for (run of [run()]; track run) {
            <!-- HU74: levelKind (TOWER) has no layout yet: pass [levelLayout] here when the tower exists. -->
            <app-arcade-walkway
              [questions]="view()?.questions ?? []"
              [world]="worlds.world()"
              [answers]="answers()"
              [pet]="pets.pet()"
              [disabled]="!canAnswer()"
              [submitted]="submitted()"
              [outcomes]="walkwayOutcomes()"
              [gradeLabel]="gradeLabel()"
              [navigation]="view()?.navigation ?? 'FREE'"
              [lockedQuestions]="lockedQuestions()"
              [startIndex]="currentIndex()"
              (current)="arcadeIndex.set($event)"
              (answer)="answer($event.itemVersionId, $event.response)"
              (committed)="fixAt($event)"
              (exit)="submit()"
              (detail)="openResult()"
            >
              <!-- HU74: the controls of the page are over the scene itself, not in a bar above it. -->
              <div sceneCorner class="scene-controls">
                @if (roadmapLink) {
                  <generic-button variant="ghost" size="sm" (click)="backToRoadmap()">
                    {{ 'theoretical.attempt.header.backToRoadmap' | t }}
                  </generic-button>
                }
                @if (canSwitchMode()) {
                  <app-toggle-switch
                    [label]="'theoretical.attempt.modeSwitch.label' | t"
                    [checked]="false"
                    (checkedChange)="switchMode($event ? 'CLASSIC' : 'ARCADE')"
                  />
                }
              </div>
              <div sceneCornerEnd class="scene-controls">
                <ng-container [ngTemplateOutlet]="status" />
              </div>
            </app-arcade-walkway>
          }
          <!-- The detail comes below the walkway once the student asks for it, or at once when there is no grade. -->
          @if (arcadeDetail(); as attempt) {
            <div #detail class="attempt-detail" tabindex="-1">
              <app-attempt-result [result]="attempt" [questions]="view()?.questions ?? []" />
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
                  @if (engineWaitTimedOut() && waitingForEngine()) {
                    <generic-callout
                      tone="neutral"
                      [title]="'theoretical.attempt.engineWait.timeoutTitle' | t"
                    >
                      <p>{{ 'theoretical.attempt.engineWait.timeoutText' | t }}</p>
                      <generic-button variant="secondary" (click)="retryEngineWait()">
                        {{ 'theoretical.attempt.engineWait.retry' | t }}
                      </generic-button>
                    </generic-callout>
                  }
                  @if (attempt.submitted && !showDetail()) {
                    <div class="detail-actions">
                      <generic-button variant="ghost" (click)="openResult()">
                        {{ 'theoretical.attempt.result.title' | t }}
                      </generic-button>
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
          @if (currentQuestion(); as question) {
            <!-- HU102: while the engine closes the attempt, and once it closed it, its notice replaces the questions. -->
            @if (
              (!submitted() && !waitingForEngine() && !closedByEngine()) || delivery() !== 'idle'
            ) {
              <!-- One question at a time, in the middle of the screen, whatever the navigation is. -->
              <div class="stage">
                <app-attempt-question-nav
                  class="stage-nav"
                  [items]="navItems()"
                  [current]="currentIndex()"
                  [free]="!forward()"
                  (go)="goTo($event)"
                />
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
              </div>
            }
          }
        }

        <footer class="attempt-footer">
          @if (saveError(); as message) {
            <generic-callout tone="red" [title]="'theoretical.attempt.saveErrorTitle' | t">
              <p>{{ message }}</p>
            </generic-callout>
          }
          @if (submitError(); as message) {
            <generic-callout tone="red" [title]="'theoretical.attempt.submitErrorTitle' | t">
              <p>{{ message }}</p>
            </generic-callout>
          }
        </footer>
      }

      <!-- HU97: the student picks the view when the attempt opens; the professor does not. -->
      <app-mode-choice-dialog
        [open]="needsModeChoice()"
        [(value)]="pendingMode"
        [world]="worlds.world()"
        (chosen)="chooseMode($event)"
      />

      <!-- Delivery: confirm, on its way, done, and the result. The arcade uses the same ones. -->
      <app-submit-confirm-dialog
        [open]="delivery() === 'confirm'"
        [unanswered]="unanswered()"
        [note]="lateNote()"
        [busy]="submitting()"
        (cancelled)="cancelSubmit()"
        (confirmed)="submit()"
      />
      <app-submit-sent-dialog
        [open]="delivery() === 'sending' || delivery() === 'sent'"
        [phase]="delivery() === 'sent' ? 'sent' : 'sending'"
        (skip)="showResultNow()"
      />
      @if (result(); as attempt) {
        <app-attempt-result-dialog
          [open]="delivery() === 'result'"
          [result]="attempt"
          (closed)="closeResult()"
          (viewAnswers)="openReview()"
          (viewDetail)="openDetail()"
        />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      /*
       * HU74: the arcade scene takes the whole width: its edges are the sidebar and the top bar, so
       * the page cancels the padding of the shell's content area and the scene loses its own frame.
       */
      :host(.arcade) {
        /*
         * The content area of the shell is centered and capped at 1600px: on a wide screen the page
         * reaches both edges anyway, from the rail to the right edge, by taking the difference
         * between its box and the space right of the rail. The rail and the padding are the shell's
         * own variables, so the page follows them if the shell changes.
         */
        margin: calc(-1 * var(--shell-pad-top, 22px))
          calc((100% - 100vw + var(--shell-rail-width, 64px)) / 2 - var(--shell-pad-inline, 32px))
          calc(-1 * var(--shell-pad-bottom, 32px));
        padding: 0;
        /* The scene fills the window below the top bar, whose height the shell measures. */
        --walk-height: calc(100dvh - var(--shell-header-height, 3.5rem));
        --walk-frame: 0px;
        --walk-chrome: 0px;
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

      .attempt-page {
        display: grid;
        gap: 1.25rem;
        max-width: 56rem;
        margin-inline: auto;
      }

      .attempt-page.wide {
        max-width: none;
        gap: 0;
      }

      /*
       * The classic header is a panel: the titles on the left, the time and the save status on
       * the right. At 200% zoom it wraps instead of cutting anything off the right edge.
       */
      .attempt-header {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem 1rem;
        padding: 1rem 1.25rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--tpi-radius-lg);
        background: var(--tpi-surface);
      }

      .titles {
        display: grid;
        gap: 0.2rem;
        min-width: 0;
      }

      .header-status {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        align-items: center;
        margin-inline-start: auto;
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
        grid-template-columns: minmax(11rem, 14rem) minmax(0, 1fr);
        grid-template-areas: 'nav question';
        align-items: stretch;
        min-height: 55vh;
        border: 1px solid var(--tpi-border);
        border-radius: var(--tpi-radius-lg);
        background: var(--tpi-surface);
      }

      .stage-nav {
        grid-area: nav;
        padding: 1.25rem;
        border-inline-end: 1px solid var(--tpi-border);
        border-start-start-radius: inherit;
        border-end-start-radius: inherit;
        background: color-mix(in srgb, var(--tpi-bg) 45%, var(--tpi-surface));
      }

      .stage-question {
        grid-area: question;
        width: 100%;
        padding: 1.25rem 1.5rem 1.5rem;
      }

      /* Narrow screens: the numbers go in a band above the question. */
      @media (width <= 720px) {
        .stage {
          grid-template-columns: minmax(0, 1fr);
          grid-template-areas:
            'nav'
            'question';
        }

        .stage-nav {
          border-inline-end: 0;
          border-block-end: 1px solid var(--tpi-border);
          border-end-start-radius: 0;
          border-start-end-radius: inherit;
        }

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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptPageComponent {
  private readonly attempts = inject(StudentAttemptService);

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
   * The card selected in the modal, before the student starts: it begins on the last view the
   * student used in any attempt, and on the classic one the first time (HU97).
   */
  readonly pendingMode = signal<PresentationMode>('CLASSIC');

  /** Whether this is a local test attempt, graded in the front. */
  readonly dev = computed(() => isDevAttempt(this.attemptId()));

  /** The question the student is on in the classic view of a free navigation, from 0. */
  readonly freeStep = signal(0);

  /** Bumped by "Jugar de nuevo", to start the walkway over. */
  readonly run = signal(0);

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

  /** How each question went, once graded: the marks of the walkway's characters. */
  readonly outcomes = computed<Record<number, QuestionOutcome> | null>(() => {
    const result = this.result();
    if (result?.status !== 'GRADED') {
      return null;
    }
    const outcomes: Record<number, QuestionOutcome> = {};
    for (const item of result.items) {
      outcomes[item.itemVersionId] = reviewOutcomeOf(item);
    }
    return outcomes;
  });

  /**
   * The outcomes the walkway gets: none while the delivery dialog is up. They start its tour
   * back, and the tour must wait until the dialog goes away by itself or with "Ver resultado".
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

  /** Whether the walkway is shown: the student picked the arcade view (HU97). */
  readonly arcade = computed(() => this.arcadeEnabled && this.chosenMode() === 'ARCADE');

  /** Whether the answers are fixed once the student moves past them (HU74). */
  readonly forward = computed(() => this.view()?.navigation === 'FORWARD_ONLY');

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
      return 'red';
    }
    return state === 'saved' ? 'green' : 'gold';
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
    }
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
   * SUBMIT it arrives graded (or under review) and the result dialog opens; with CLOSE it arrives
   * as CLOSED_BY_ENGINE. A failed request is skipped, the next one tries again. When the asking
   * runs out with the attempt still open, the page says so instead of waiting forever.
   */
  private awaitEngineClosure(): void {
    const attemptId = this.attemptId();
    this.engineClosing.set(true);
    this.engineWaitTimedOut.set(false);
    timer(0, ENGINE_CLOSE_POLL_MS)
      .pipe(
        take(ENGINE_CLOSE_POLL_LIMIT),
        switchMap(() => this.attempts.result(attemptId).pipe(catchError(() => EMPTY))),
        takeWhile(result => !isClosedByEngine(result), true),
        takeUntil(this.attemptChanged),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: result => {
          this.result.set(result);
          if (!isClosedByEngine(result)) return;
          this.engineClosing.set(false);
          if (result.submitted) {
            this.delivery.set('result');
          }
        },
        complete: () => {
          const current = this.result();
          if (attemptId !== this.attemptId() || (current && isClosedByEngine(current))) return;
          this.engineWaitTimedOut.set(true);
        },
      });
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
      AUTOSAVE_DELAY_MS,
    );
  }

  /**
   * The text of a failed call. The 409 of `FORWARD_ONLY` (HU74) is translated by its key; any
   * other error shows what the backend said.
   * @param error the failed call
   * @param fallback what to show when the backend said nothing
   * @returns the message
   */
  private errorText(error: unknown, fallback: string): string {
    return hasBackendProblem(error, 'answers', FORWARD_ONLY_KEY)
      ? this.i18n.t('theoretical.attempt.errors.forwardOnly')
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
   * "Ver mis respuestas" of the result dialog: goes to the review screen of this attempt
   * (`.../attempts/:attemptId/review`), which is its own page.
   */
  openReview(): void {
    this.delivery.set('idle');
    void this.router.navigate(['review'], { relativeTo: this.route });
  }

  /** The result dialog, from the arcade sign or from the summary of the classic view. */
  openResult(): void {
    this.delivery.set('result');
  }

  /** The student closed the result dialog. */
  closeResult(): void {
    if (this.delivery() === 'result') {
      this.delivery.set('idle');
    }
  }

  /** Opens the inline detail from the result actions and moves focus to it (HU74). */
  openDetail(): void {
    this.showDetail.set(true);
    this.delivery.set('idle');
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
    if (this.submitting() || this.submitted() || this.loading() || !this.view()) return;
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
        switchMap(() => submit$),
        takeUntil(this.attemptChanged),
      )
      .subscribe({
        next: result => {
          this.submitting.set(false);
          this.result.set(result);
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
   * Leaves the green tick for what comes next: the result dialog, or, in the arcade with a grade,
   * the walkway's own tour back, which ends in its sign.
   */
  showResultNow(): void {
    clearTimeout(this.phaseTimer);
    this.delivery.set(this.arcadeTourNext() ? 'idle' : 'result');
  }

  /** Whether the walkway's tour back comes after the green tick: the arcade, with a grade. */
  private arcadeTourNext(): boolean {
    return this.arcade() && this.result()?.status === 'GRADED';
  }

  private load(attemptId: string): void {
    this.attemptEpoch++;
    this.attemptChanged.next();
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
    if (isDevAttempt(attemptId)) {
      this.loadDevAttempt(attemptId);
      return;
    }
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

  private showDevAttempt(data: DevAttemptsData, attemptId: string): void {
    this.answers.set({});
    this.committed.set(new Set());
    const content = data.devContent(attemptId);
    this.viewReceivedAt.set(Date.now());
    this.view.set(content);
    // The test attempts of the arcade open with the arcade card selected, to save a click.
    if (content.presentationMode === 'ARCADE') this.pendingMode.set('ARCADE');
    this.worlds.use(data.devWorld(attemptId) ?? DEFAULT_WORLD);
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
