import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { rxResource } from '@angular/core/rxjs-interop';
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, catchError, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericCallout,
  GenericCountdownTimer,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericPageLoading,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  BreadcrumbService,
  PageCrumb,
  ParentCrumb,
} from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { CoursesService } from '../../../../courses/data-access/courses.service';
import { cohortDisplayName } from '../../../../courses/data-access/cohort-settings.models';

import {
  EMPTY_ANSWER,
  InlineAnswer,
  InlineAttemptView,
  InlineBlank,
  InlineResult,
  MAX_WRITTEN_ANSWER,
  addRange,
  linesOf,
  rangeLabel,
  toInlineResult,
} from '../../data-access/inline-attempt.models';
import { InlineAttemptService } from '../../data-access/inline-attempt.service';
import { isSqlUnsupported } from '../../data-access/sql-attempt.models';
import { writeHttpFailure } from '../../data-access/write-http-error';
import {
  AttemptDetail,
  ChallengeType,
  ResolutionMode,
} from '../../data-access/practical-challenges.models';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';
import { CodeLinePickerComponent } from '../../ui/code-line-picker/code-line-picker.component';
import { AttemptEntryComponent } from '../attempt-entry/attempt-entry.component';
import { SqlAttemptComponent } from '../sql-attempt/sql-attempt.component';
import { GradeReviewNoticeComponent } from '../../retest/ui/grade-review-notice/grade-review-notice.component';
import { AttemptItemsComponent } from '../../../../accounting/pages/attempt-items/attempt-items.component';

/**
 * Debounce of the autosave, in milliseconds: each edit restarts it, so the answer is saved once
 * the student stops changing it for this long.
 */
export const AUTOSAVE_DELAY_MS = 2000;

/** Poll at most thirty seconds for the backend deadline job, then offer a manual retry. */
export const RESULT_POLL_INTERVAL_MS = 2000;
/** Maximum automatic retries after the initial result read. */
export const MAX_RESULT_POLLS = 15;

/** Where the autosave of the answer stands. */
type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict' | 'closed';

/**
 * Reads the problem type slug of a failed request (the last segment of the
 * Problem Details `type`).
 * @param error the rejection of a request
 * @returns the slug, or undefined when the error carries none
 */
const problemSlug = (error: unknown): string | undefined =>
  writeHttpFailure(error)?.details.type?.split('/').pop();

/** A blank placeholder of the code the student reads, as the backend renders it. */
const BLANK_PLACEHOLDER = /\[\[(\d+)\]\]/g;

/** Narrowest and widest written blank, in characters. */
const MIN_BLANK_WIDTH = 10;
const MAX_BLANK_WIDTH = 40;

/** Characters an options blank keeps around its longest option, for the padding of the chip. */
const SELECT_ARROW_WIDTH = 5;

/** A piece of the code: plain text, or the place of a blank. */
interface CodeSegment {
  readonly text: string;
  readonly blank?: InlineBlank;
}

/**
 * Entry page of a practical attempt (`/challenges/practical/attempts/:attemptId`).
 * It first reads the attempt to learn how it is solved. An inline attempt (bug
 * hunting or code completion) is solved right here, in the browser: the answer
 * autosaves and, once it is submitted (or the deadline freezes it), the student goes
 * back to the unit of the course, without a grade screen. A workspace attempt
 * goes through the attempt entry: it pairs the attempt with the desktop app,
 * except the Sokoban minigame, which it sends to its browser screen.
 */
@Component({
  selector: 'app-practical-attempt-page',
  host: { '[attr.data-editor-viewport]': 'view() && !isSql() ? "" : null' },
  imports: [
    AttemptEntryComponent,
    GradeReviewNoticeComponent,
    CdkDrag,
    CdkDropList,
    CodeLinePickerComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericCallout,
    GenericCountdownTimer,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    GenericPageLoading,
    GenericTitle,
    SqlAttemptComponent,
    TPipe,
    AttemptItemsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-page-loading
      [title]="'inlineAttempt.loading' | t"
      [loading]="
        !launchJourney() &&
        ((!attemptDetail() && !attemptMissing()) ||
          (!notInline() && viewResource.isLoading() && !view()))
      "
    />
    <tpi-grade-review-notice [attemptId]="realAttemptId()" />
    <!-- With which equipped items the student entered, and once graded which were spent. -->
    @if (realAttemptId(); as id) {
      <app-attempt-items
        class="entry-items"
        [courseId]="entryCourseId"
        [challengeId]="entryChallengeId"
        [attemptId]="id"
        [settled]="settled()"
      />
    }
    @if (attemptResource.error() && !attemptMissing()) {
      <generic-callout tone="danger" [title]="'inlineAttempt.loadFailedTitle' | t">
        <p>{{ 'inlineAttempt.loadFailedBody' | t }}</p>
        <generic-button variant="ghost" size="sm" (click)="reload()">
          {{ 'inlineAttempt.retry' | t }}
        </generic-button>
      </generic-callout>
    } @else if (
      launchJourney() ||
      attemptMissing() ||
      notInline() ||
      (attemptDetail() && !inlineMode() && !modeUnknown())
    ) {
      <app-attempt-entry
        [attemptId]="realAttemptId()"
        [starting]="starting()"
        [keepLaunch]="launchJourney()"
      />
    } @else if (sqlUnsupported()) {
      <generic-callout tone="info" [title]="'sqlAttempt.unsupportedTitle' | t">
        <p>{{ 'sqlAttempt.unsupportedBody' | t }}</p>
      </generic-callout>
    } @else if (viewResource.error()) {
      <generic-callout tone="danger" [title]="'inlineAttempt.loadFailedTitle' | t">
        <p>{{ 'inlineAttempt.loadFailedBody' | t }}</p>
        <generic-button variant="ghost" size="sm" (click)="reload()">
          {{ 'inlineAttempt.retry' | t }}
        </generic-button>
      </generic-callout>
    } @else if (isSql()) {
      <!-- An SQL attempt reads its statement, schema and script from /sql, not from /inline. -->
      <app-sql-attempt #sql [attemptId]="attemptId()" />
    } @else if (view(); as attempt) {
      <section class="attempt" aria-labelledby="inline-title">
        <header class="attempt-header">
          <p class="attempt-kind">{{ 'inlineAttempt.kind.' + attempt.challengeType | t }}</p>
          <h1 id="inline-title">{{ attempt.title }}</h1>
          @if (showCountdown()) {
            <div class="attempt-deadline">
              <span>{{ 'inlineAttempt.timeLeft' | t }}</span>
              <generic-countdown-timer
                [label]="'kit.countdown.label' | t"
                [minuteUnit]="'kit.countdown.minuteUnit' | t"
                [expiredLabel]="'kit.countdown.expired' | t"
                [pauseLabel]="'kit.countdown.pause' | t"
                [resumeLabel]="'kit.countdown.resume' | t"
                [endsAt]="view()?.deadline ?? null"
                (expired)="onTimeUp()"
              />
            </div>
          }
        </header>

        <div class="attempt-layout attempt-layout-workspace">
          @if (isBugHunting()) {
            <aside class="attempt-sidebar">
              @if (attempt.statement) {
                <generic-card
                  stack
                  class="card attempt-statement-card"
                  tabindex="0"
                  role="region"
                  aria-labelledby="statement-title"
                >
                  <section class="card-content">
                    <h2 id="statement-title">{{ 'inlineAttempt.statement' | t }}</h2>
                    <p class="attempt-statement">{{ attempt.statement }}</p>
                  </section>
                </generic-card>
              }
              <generic-card fill stack class="card answer-list">
                <section class="card-content" aria-labelledby="marked-bugs-title">
                  <header>
                    <generic-title id="marked-bugs-title" [level]="2">
                      {{ 'inlineAttempt.bugs.marked' | t }}
                    </generic-title>
                    <generic-badge tone="gold" appearance="soft" size="sm">
                      {{ 'inlineAuthoring.bugCount' | t: { count: answer().bugRanges.length } }}
                    </generic-badge>
                  </header>
                  @if (answer().bugRanges.length === 0) {
                    <p class="hint">{{ 'inlineAttempt.bugs.none' | t }}</p>
                  } @else {
                    <ul class="ranges">
                      @for (range of answer().bugRanges; track range.from; let index = $index) {
                        <li class="ranges-item">
                          <span class="ranges-label">
                            <strong>{{ 'inlineAuthoring.bugNumber' | t: { n: index + 1 } }}</strong>
                            <span>
                              {{ 'inlineAuthoring.lines' | t: { lines: rangeText(range) } }}
                            </span>
                          </span>
                          @if (!locked()) {
                            <button
                              type="button"
                              genericIconButton
                              size="sm"
                              [attr.aria-label]="
                                'inlineAttempt.bugs.removeNamed' | t: { n: index + 1 }
                              "
                              [attr.title]="'inlineAttempt.bugs.remove' | t"
                              (click)="removeRange(index)"
                            >
                              <generic-icon name="close" [size]="16" />
                            </button>
                          }
                        </li>
                      }
                    </ul>
                  }
                </section>
              </generic-card>
            </aside>
            <generic-card fill stack class="card code-editor">
              <section class="card-content" aria-labelledby="bugs-title">
                <h2 id="bugs-title">{{ 'inlineAttempt.bugs.title' | t }}</h2>
                <p class="hint">{{ 'inlineAttempt.bugs.hint' | t }}</p>
                <app-code-line-picker
                  [lines]="lines()"
                  [ranges]="answer().bugRanges"
                  [pendingStart]="pendingStart()"
                  [readonly]="locked()"
                  [label]="'inlineAttempt.bugs.codeLabel' | t"
                  (pick)="pickLine($event)"
                />
                <!-- A range opened with one pick and not closed yet is not part of the answer:
                 the callout tells the student the selection is unfinished. -->
                @if (pendingStart(); as start) {
                  <generic-callout
                    tone="warning"
                    [title]="'inlineAttempt.bugs.pendingTitle' | t"
                    data-testid="pending-selection"
                  >
                    <p>{{ 'inlineAttempt.bugs.pending' | t: { line: start } }}</p>
                    <generic-button action variant="ghost" size="sm" (click)="cancelPending()">
                      {{ 'inlineAttempt.bugs.cancelPending' | t }}
                    </generic-button>
                  </generic-callout>
                }
              </section>
            </generic-card>
          } @else {
            <aside class="attempt-sidebar">
              @if (attempt.statement) {
                <generic-card
                  stack
                  class="card attempt-statement-card"
                  tabindex="0"
                  role="region"
                  aria-labelledby="statement-title"
                >
                  <section class="card-content">
                    <h2 id="statement-title">{{ 'inlineAttempt.statement' | t }}</h2>
                    <p class="attempt-statement">{{ attempt.statement }}</p>
                  </section>
                </generic-card>
              }

              <generic-card fill stack class="card answer-list">
                <section class="card-content" aria-labelledby="completion-answers-title">
                  <header>
                    <generic-title id="completion-answers-title" [level]="2">
                      {{ 'inlineAttempt.blanks.title' | t }}
                    </generic-title>
                  </header>
                  <!-- One pool per blank: its options only go to its own blank (the lists are connected
                 to that slot alone), by dragging them or with a click. -->
                  @if (!writtenBlanks()) {
                    <div class="pools">
                      @for (blank of view()?.blanks ?? []; track blank.blankId) {
                        <div class="pool">
                          <h3 class="pool-title" [id]="'pool-title-' + blank.blankId">
                            {{ 'inlineAttempt.blanks.label' | t: { n: blank.number } }}
                          </h3>
                          @if (answer().blanks[blank.blankId]; as chosen) {
                            <div class="ranges-item">
                              <span class="chosen-answer">{{ chosen }}</span>
                              @if (!locked()) {
                                <button
                                  type="button"
                                  genericIconButton
                                  size="sm"
                                  [attr.aria-label]="
                                    'inlineAttempt.blanks.removeChosen'
                                      | t: { option: chosen, n: blank.number }
                                  "
                                  (click)="chooseBlank(blank.blankId, '')"
                                >
                                  <generic-icon name="close" [size]="16" />
                                </button>
                              }
                            </div>
                          }
                          <div
                            class="pool-options"
                            cdkDropList
                            cdkDropListOrientation="mixed"
                            [id]="'pool-' + blank.blankId"
                            [cdkDropListConnectedTo]="['slot-' + blank.blankId]"
                            [cdkDropListDisabled]="locked()"
                            [attr.aria-labelledby]="'pool-title-' + blank.blankId"
                            role="group"
                            (cdkDropListDropped)="dropOnPool(blank.blankId, $event)"
                          >
                            @for (option of poolOf(blank); track option) {
                              <button
                                genericButton
                                variant="gold"
                                size="md"
                                type="button"
                                class="option-chip"
                                cdkDrag
                                [cdkDragData]="option"
                                [cdkDragDisabled]="locked()"
                                [disabled]="locked()"
                                [attr.aria-label]="
                                  'inlineAttempt.blanks.placeOption'
                                    | t: { option: option, n: blank.number }
                                "
                                (click)="chooseBlank(blank.blankId, option)"
                              >
                                {{ option }}
                              </button>
                            } @empty {
                              <span class="hint">{{ 'inlineAttempt.blanks.poolEmpty' | t }}</span>
                            }
                          </div>
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="pools">
                      @for (blank of view()?.blanks ?? []; track blank.blankId) {
                        <div class="pool">
                          <h3 class="pool-title">
                            {{ 'inlineAttempt.blanks.label' | t: { n: blank.number } }}
                          </h3>
                          <p class="chosen-answer">
                            {{
                              answer().blanks[blank.blankId] ||
                                ('inlineAttempt.blanks.hintWritten' | t)
                            }}
                          </p>
                        </div>
                      }
                    </div>
                  }
                </section>
              </generic-card>
            </aside>
            <generic-card fill stack class="card code-editor completion-editor">
              <section class="card-content" aria-labelledby="blanks-title">
                <h2 id="blanks-title">{{ 'inlineAttempt.bugs.codeLabel' | t }}</h2>
                <p class="hint">
                  {{
                    (writtenBlanks()
                      ? 'inlineAttempt.blanks.hintWritten'
                      : 'inlineAttempt.blanks.hint'
                    ) | t
                  }}
                </p>
                <!-- Each blank is answered in its place in the code: the control takes the placeholder.
                 Its label only names it for assistive technology; the placeholder shows which one. -->
                <pre
                  class="code-fill"
                ><code>@for (segment of codeSegments(); track $index) {@if (segment.blank; as blank) {@if (blank.kind === 'FREE_TEXT') {<generic-input
              class="code-fill-blank"
              inline
              labelHidden
              [chars]="blankWidth(blank.blankId)"
              [label]="'inlineAttempt.blanks.label' | t: { n: blank.number }"
              [placeholder]="'inlineAttempt.blanks.label' | t: { n: blank.number }"
              [maxlength]="maxWrittenAnswer"
              autocomplete="off"
              [value]="answer().blanks[blank.blankId] ?? ''"
              [disabled]="locked()"
              (valueChange)="chooseBlank(blank.blankId, $event)"
            />} @else {@let chosen = answer().blanks[blank.blankId];<span
              class="code-slot"
              cdkDropList
              [id]="'slot-' + blank.blankId"
              [cdkDropListConnectedTo]="['pool-' + blank.blankId]"
              [cdkDropListDisabled]="locked()"
              [class.code-slot-empty]="!chosen"
              [style.width.ch]="selectWidth(blank)"
              (cdkDropListDropped)="dropOnSlot(blank.blankId, $event)"
              >@if (chosen) {<button
                genericButton
                variant="gold"
                size="sm"
                type="button"
                class="option-chip"
                cdkDrag
                [cdkDragData]="chosen"
                [cdkDragDisabled]="locked()"
                [disabled]="locked()"
                [attr.aria-label]="
                  'inlineAttempt.blanks.removeChosen' | t: { option: chosen, n: blank.number }
                "
                (click)="chooseBlank(blank.blankId, '')"
              >{{ chosen }}</button>} @else {<span class="code-slot-label">{{
                'inlineAttempt.blanks.label' | t: { n: blank.number }
              }}</span>}</span>}} @else {<span>{{ segment.text }}</span>}}</code></pre>
              </section>
            </generic-card>
          }

          <div class="attempt-actions">
            @if ((frozen() || timeUp()) && !result() && !resultUnavailable()) {
              <generic-page-loading
                [title]="'inlineAttempt.result.loading' | t"
                [level]="2"
                [loading]="(frozen() || timeUp()) && !result() && !resultUnavailable()"
              />
            }
            @if (resultUnavailable()) {
              <generic-callout
                tone="warning"
                [title]="'inlineAttempt.result.failed' | t"
                role="alert"
              >
                <generic-button variant="secondary" size="sm" (click)="retryResult()">
                  {{ 'inlineAttempt.retry' | t }}
                </generic-button>
              </generic-callout>
            }
            @if (!frozen()) {
              <generic-card stack class="card submit">
                <section class="card-content" aria-labelledby="submit-title">
                  <h2 id="submit-title" class="visually-hidden">
                    {{ 'inlineAttempt.submit.title' | t }}
                  </h2>
                  <p class="hint" role="status" aria-live="polite">{{ saveStatus() }}</p>
                  @if (saveState() === 'conflict') {
                    <generic-callout tone="warning" [title]="'inlineAttempt.conflictTitle' | t">
                      <p>{{ 'inlineAttempt.conflictBody' | t }}</p>
                      <generic-button variant="ghost" size="sm" (click)="reloadView()">
                        {{ 'inlineAttempt.reload' | t }}
                      </generic-button>
                    </generic-callout>
                  }
                  @if (timeUp()) {
                    <generic-callout tone="warning" [title]="'inlineAttempt.timeUpTitle' | t">
                      <p>{{ 'inlineAttempt.timeUpBody' | t }}</p>
                    </generic-callout>
                  }
                  @if (submitError(); as message) {
                    <generic-callout tone="danger" [title]="'inlineAttempt.submit.failedTitle' | t">
                      <p>{{ message }}</p>
                    </generic-callout>
                  }
                  @if (confirmingSubmit()) {
                    <div class="submit-confirm" role="group" aria-labelledby="confirm-text">
                      <p id="confirm-text">{{ 'inlineAttempt.submit.confirm' | t }}</p>
                      @if (pendingStart(); as start) {
                        <p class="hint">
                          {{ 'inlineAttempt.submit.pendingSelection' | t: { line: start } }}
                        </p>
                      }
                      <div class="submit-actions">
                        <generic-button
                          variant="ghost"
                          size="md"
                          [disabled]="submitting()"
                          (click)="cancelSubmit()"
                        >
                          {{ 'inlineAttempt.submit.cancel' | t }}
                        </generic-button>
                        <generic-button
                          variant="primary"
                          size="md"
                          [disabled]="submitting()"
                          (click)="submit()"
                        >
                          {{
                            (submitting()
                              ? 'inlineAttempt.submit.submitting'
                              : 'inlineAttempt.submit.confirmAction'
                            ) | t
                          }}
                        </generic-button>
                      </div>
                    </div>
                  } @else {
                    <generic-button
                      variant="primary"
                      size="md"
                      [disabled]="locked()"
                      (click)="askSubmit()"
                    >
                      {{ 'inlineAttempt.submit.action' | t }}
                    </generic-button>
                  }
                </section>
              </generic-card>
            }
          </div>
        </div>
      </section>
    }
  `,
  styleUrl: './practical-attempt-page.component.css',
})
export class PracticalAttemptPageComponent {
  /** Attempt id from the route. */
  readonly attemptId = input<string>();
  private readonly handoff = inject(PracticalLaunchHandoff);
  readonly placeholder = computed(() => this.attemptId() === 'pending');
  readonly starting = computed(() => this.placeholder() && this.handoff.progress() !== null);
  readonly realAttemptId = computed(() => (this.placeholder() ? undefined : this.attemptId()));
  private readonly beganPending = signal(false);
  readonly launchJourney = computed(
    () =>
      (this.placeholder() || this.beganPending()) &&
      !this.inlineMode() &&
      !this.view() &&
      !this.sqlUnsupported(),
  );

  private readonly api = inject(InlineAttemptService);
  private readonly challenges = inject(PracticalChallengesService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly breadcrumbs = inject(BreadcrumbService);
  private readonly courses = inject(CoursesService);

  readonly courseCohortId = computed(() => this.route.snapshot.queryParamMap.get('courseId'));

  private readonly crumbCourse = rxResource({
    params: () => this.courseCohortId() ?? undefined,
    stream: ({ params }) =>
      this.courses.getCohortById(params).pipe(catchError(() => of(undefined))),
  });

  readonly parentCrumb = computed<ParentCrumb>(() => {
    const courseId = this.courseCohortId();
    if (courseId) {
      const course = this.crumbCourse.hasValue() ? this.crumbCourse.value() : undefined;
      const courseLabel = (course ? cohortDisplayName(course) : '') || null;
      const crumbs: PageCrumb[] = [
        { label: this.i18n.t('navbar.items.courses'), path: '/courses' },
      ];
      if (courseLabel) {
        crumbs.push({
          label: courseLabel,
          path: `/courses/${encodeURIComponent(courseId)}/general`,
        });
      }
      return crumbs;
    }
    return null;
  });

  /**
   * Detail of the attempt, which says how it is solved. It replaces the old
   * probe of the inline endpoint: asking it for a workspace attempt answered
   * 409 not-inline-attempt, an expected conflict that still showed up as a
   * failed request in the browser.
   */
  readonly attemptResource = this.challenges.attemptContextResource(() => this.realAttemptId());

  /**
   * Practical does not expose the attempt yet (or at all). The Motor already returned the
   * identity before this route, so a 404 is not a connectivity failure: the launch entry reads
   * Motor's projection and keeps the screen truthful while the row appears or the preparation
   * ends technically. Any other failure (401, 403, 5xx, network) keeps the existing callout.
   */
  readonly attemptMissing = computed(() => httpStatusOf(this.attemptResource.error()) === 404);

  /** Detail of the attempt, once the read matches the id on the screen. */
  readonly attemptDetail = computed<AttemptDetail | undefined>(() => {
    const value = this.attemptResource.hasValue() ? this.attemptResource.value() : undefined;
    return value?.id === this.attemptId() ? value : undefined;
  });

  /** Whether the attempt is solved in the browser. */
  readonly inlineMode = computed(
    () => this.attemptDetail()?.resolutionMode === ResolutionMode.Inline,
  );

  /**
   * Whether the attempt detail does not say how it is solved: practical does not send
   * `resolution_mode` yet. Then the inline endpoint decides, as before the field existed: it
   * answers the inline attempt, or `409 not-inline-attempt` for one solved in the desktop app.
   */
  readonly modeUnknown = computed(() => {
    const detail = this.attemptDetail();
    return !!detail && detail.resolutionMode == null;
  });

  /** The inline attempt, read when the attempt says it is solved here or does not say how. */
  readonly viewResource = this.api.viewResource(() =>
    this.inlineMode() || this.modeUnknown() ? this.attemptId() : undefined,
  );

  /** Whether the backend answered that the attempt is solved in the desktop app. */
  readonly notInline = computed(() => {
    const error = this.viewResource.error();
    return error !== undefined && problemSlug(error) === 'not-inline-attempt';
  });

  /** The inline attempt. */
  readonly view = computed<InlineAttemptView | undefined>(() => {
    const wire = this.viewResource.hasValue() ? this.viewResource.value() : undefined;
    return wire && wire.attempt_id === this.attemptId() ? this.api.toView(wire) : undefined;
  });

  /** Whether the attempt is an SQL one, which has its own workspace. */
  readonly isSql = computed(() => this.view()?.challengeType === ChallengeType.SqlQuery);

  /** Whether the inline read failed because SQL challenges are switched off. */
  readonly sqlUnsupported = computed(() => {
    const error = this.viewResource.error();
    return error !== undefined && isSqlUnsupported(error);
  });

  /** The answer being edited; reset when the attempt is read again. */
  readonly answer = linkedSignal<InlineAnswer>(() => this.view()?.answer ?? EMPTY_ANSWER);

  /** Revision of the stored answer. */
  readonly revision = linkedSignal(() => this.view()?.revision ?? 0);

  /** Where the autosave stands. */
  readonly saveState = linkedSignal<SaveState>(() => (this.view()?.savedAt ? 'saved' : 'idle'));

  /** Line picked as the start of a bug range not closed yet. */
  readonly pendingStart = signal<number | null>(null);

  /** Whether the submit confirmation is shown. */
  readonly confirmingSubmit = signal(false);

  /** Whether the submit request is running. */
  readonly submitting = signal(false);

  /** Message of a failed submit. */
  readonly submitError = signal<string | undefined>(undefined);

  /** Whether the deadline passed while the page was open. */
  readonly timeUp = signal(false);

  private readonly submittedResult = linkedSignal<InlineResult | undefined>(() => {
    this.attemptId();
    return undefined;
  });
  private readonly resultPolls = signal(0);

  /**
   * A result read follows the current attempt and is cancelled when its id changes. Quiet: its
   * failure is the "result failed" callout with Retry.
   */
  readonly resultResource = this.api.resultResource(() => {
    const id = this.attemptId();
    const attempt = this.view();
    if (
      !id ||
      attempt?.attemptId !== id ||
      this.isSql() ||
      this.submittedResult() ||
      this.submitting()
    )
      return undefined;
    return attempt.status === 'SUBMITTED' || this.timeUp() || this.saveState() === 'closed'
      ? id
      : undefined;
  }, true);

  /** Grade belonging to this attempt, from submission or the authoritative result resource. */
  readonly result = computed(() => {
    const submitted = this.submittedResult();
    const wire = this.resultResource.hasValue() ? this.resultResource.value() : undefined;
    return (
      submitted ??
      (wire && wire.attempt_id === this.attemptId() && wire.status === 'GRADED'
        ? toInlineResult(wire)
        : undefined)
    );
  });

  /** The SQL attempt, which reads its own result: the page leaves it to it. */
  private readonly sqlAttempt = viewChild<Pick<SqlAttemptComponent, 'result'>>('sql');

  /** Whether the attempt has its grade, read by the page or, for an SQL attempt, by its screen. */
  readonly settled = computed(
    () => this.result() !== undefined || this.sqlAttempt()?.result() !== undefined,
  );

  readonly resultUnavailable = computed(
    () =>
      !this.result() &&
      (!!this.resultResource.error() ||
        (!this.resultResource.isLoading() && this.resultPolls() >= MAX_RESULT_POLLS)),
  );

  readonly isBugHunting = computed(() => this.view()?.challengeType === ChallengeType.BugHunting);

  readonly lines = computed(() => linesOf(this.view()?.source ?? ''));

  /** Whether the attempt is frozen. */
  readonly frozen = computed(
    () => this.view()?.status === 'SUBMITTED' || this.result() !== undefined,
  );

  /** Longest answer a written blank accepts. */
  readonly maxWrittenAnswer = MAX_WRITTEN_ANSWER;

  /**
   * The code split at its blank placeholders, so each written blank is an
   * input in its place. A placeholder without its blank stays as text.
   */
  readonly codeSegments = computed<CodeSegment[]>(() => {
    const view = this.view();
    if (!view) {
      return [];
    }
    const byNumber = new Map(view.blanks.map(blank => [blank.number, blank]));
    const segments: CodeSegment[] = [];
    let last = 0;
    for (const match of view.source.matchAll(BLANK_PLACEHOLDER)) {
      const blank = byNumber.get(Number(match[1]));
      if (blank) {
        segments.push({ text: view.source.slice(last, match.index) }, { text: '', blank });
        last = match.index + match[0].length;
      }
    }
    segments.push({ text: view.source.slice(last) });
    return segments;
  });

  /** Whether the student writes the blanks instead of picking options. */
  readonly writtenBlanks = computed(
    () => this.view()?.blanks.some(blank => blank.kind === 'FREE_TEXT') ?? false,
  );

  /** Whether the answer can no longer change. */
  readonly locked = computed(
    () =>
      this.frozen() ||
      this.timeUp() ||
      this.submitting() ||
      this.saveState() === 'closed' ||
      this.saveState() === 'conflict',
  );

  readonly showCountdown = computed(() => !!this.view()?.deadline && !this.frozen());

  /** Sentence of the autosave state, announced politely. */
  readonly saveStatus = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`inlineAttempt.save.${this.saveState()}`);
  });

  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private saveInFlight = false;
  private dirtyDuringSave = false;
  private afterSave: (() => void) | undefined;

  private attemptRequests = new Subscription();

  constructor() {
    effect(() => {
      if (this.placeholder()) this.beganPending.set(true);
    });
    this.breadcrumbs.bindParentCrumb(() => this.parentCrumb());
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.saveTimer);
      this.attemptRequests.unsubscribe();
    });
    effect(onCleanup => {
      this.attemptId();
      // Undefined resource params leave the previous HTTP read running in Angular 22.
      onCleanup(() => this.resultResource.set(undefined));
      untracked(() => {
        this.attemptRequests.unsubscribe();
        this.attemptRequests = new Subscription();
        clearTimeout(this.saveTimer);
        this.saveTimer = undefined;
        this.saveInFlight = false;
        this.dirtyDuringSave = false;
        this.afterSave = undefined;
        this.pendingStart.set(null);
        this.confirmingSubmit.set(false);
        this.submitting.set(false);
        this.submitError.set(undefined);
        this.timeUp.set(false);
        this.resultPolls.set(0);
      });
    });
    effect(onCleanup => {
      if (this.resultResource.isLoading() || this.resultUnavailable() || this.result()) return;
      const wire = this.resultResource.hasValue() ? this.resultResource.value() : undefined;
      const id = this.attemptId();
      if (wire?.attempt_id !== id || wire?.status !== 'IN_PROGRESS') return;
      const timer = setTimeout(() => {
        if (this.attemptId() !== id) return;
        this.resultPolls.update(count => count + 1);
        this.resultResource.reload();
      }, RESULT_POLL_INTERVAL_MS);
      onCleanup(() => clearTimeout(timer));
    });
    // A graded attempt has nothing left to do here: the student goes back to the course, whether
    // they submitted it now, it was already submitted, or the deadline froze it.
    effect(() => {
      if (!this.result()) return;
      untracked(() => this.leaveToCourse());
    });
  }

  /**
   * Unit the attempt was opened from, when the entry point provided it.
   * @returns the roadmap link of the unit, or null when the course or the unit is unknown
   */
  get roadmapLink(): readonly string[] | null {
    const courseId = this.route.snapshot.queryParamMap.get('courseId');
    const sectionId = this.route.snapshot.queryParamMap.get('sectionId');
    return courseId && sectionId ? ['/roadmap/play', courseId, sectionId] : null;
  }

  /** Course the attempt was opened from, when the entry point provided it. */
  protected readonly entryCourseId = this.route.snapshot.queryParamMap.get('courseId');
  /** Challenge of the attempt, as the roadmap opens it. */
  protected readonly entryChallengeId = this.route.snapshot.queryParamMap.get('desafioId');

  /** Options still in the pool, without the chosen one. */
  poolOf(blank: InlineBlank): readonly string[] {
    const chosen = this.answer().blanks[blank.blankId];
    return blank.options.filter(option => option !== chosen);
  }

  /**
   * An option dragged from its pool into its slot: it is placed there, sending the one there back
   * to the pool. The slot only accepts the options of its own blank.
   * @param blankId the blank of the slot
   * @param event the drop
   */
  dropOnSlot(blankId: string, event: CdkDragDrop<unknown, unknown, string>): void {
    if (event.previousContainer !== event.container) {
      this.chooseBlank(blankId, event.item.data);
    }
  }

  /**
   * The option of a slot dragged back to its pool: the blank is left empty.
   * @param blankId the blank of the pool
   * @param event the drop
   */
  dropOnPool(blankId: string, event: CdkDragDrop<unknown, unknown, string>): void {
    if (event.previousContainer !== event.container) {
      this.chooseBlank(blankId, '');
    }
  }

  /**
   * Readable lines of a range.
   * @param range the range
   * @returns its label
   */
  rangeText(range: { from: number; to: number }): string {
    return rangeLabel(range);
  }

  /**
   * Picks a line: the first pick opens a range, the second one closes it.
   * @param line the picked line
   */
  pickLine(line: number): void {
    if (this.locked()) return;
    const start = this.pendingStart();
    if (start === null) {
      this.pendingStart.set(line);
      return;
    }
    this.pendingStart.set(null);
    this.updateAnswer({
      ...this.answer(),
      bugRanges: addRange(this.answer().bugRanges, {
        from: Math.min(start, line),
        to: Math.max(start, line),
      }),
    });
  }

  cancelPending(): void {
    this.pendingStart.set(null);
  }

  /**
   * Removes a marked range.
   * @param index position of the range
   */
  removeRange(index: number): void {
    this.updateAnswer({
      ...this.answer(),
      bugRanges: this.answer().bugRanges.filter((_, position) => position !== index),
    });
  }

  /**
   * Width of a written blank: it grows with what the student types, so it
   * never hints at the length of the answer.
   * @param blankId the blank
   * @returns the width in characters
   */
  blankWidth(blankId: string): number {
    const typed = this.answer().blanks[blankId]?.length ?? 0;
    return Math.min(MAX_BLANK_WIDTH, Math.max(MIN_BLANK_WIDTH, typed + 2));
  }

  /**
   * Width of an options blank: room for its longest option, so every option
   * reads whole and none stands out.
   * @param blank the blank
   * @returns the width in characters
   */
  selectWidth(blank: InlineBlank): number {
    const longest = Math.max(0, ...blank.options.map(option => option.length));
    return Math.min(MAX_BLANK_WIDTH, Math.max(MIN_BLANK_WIDTH, longest + SELECT_ARROW_WIDTH));
  }

  /**
   * Picks the option of a blank, or writes its answer.
   * @param blankId the blank
   * @param option the option or the written answer, empty to clear it
   */
  chooseBlank(blankId: string, option: string): void {
    const blanks = { ...this.answer().blanks };
    if (option) {
      blanks[blankId] = option;
    } else {
      delete blanks[blankId];
    }
    this.updateAnswer({ ...this.answer(), blanks });
  }

  askSubmit(): void {
    this.submitError.set(undefined);
    this.confirmingSubmit.set(true);
  }

  cancelSubmit(): void {
    this.confirmingSubmit.set(false);
  }

  /** Submits the attempt, flushing a pending autosave first. */
  submit(): void {
    const id = this.attemptId();
    if (!id || this.submitting() || this.frozen() || this.saveState() === 'conflict') {
      return;
    }
    this.submitting.set(true);
    this.submitError.set(undefined);
    const send = (): void => {
      this.attemptRequests.add(
        this.api.submit(id, true).subscribe({
          next: graded => {
            if (id !== this.attemptId()) return;
            this.submitting.set(false);
            this.confirmingSubmit.set(false);
            this.submittedResult.set(graded);
          },
          error: (error: unknown) => {
            if (id !== this.attemptId()) return;
            this.submitting.set(false);
            this.submitError.set(
              this.i18n.t(
                problemSlug(error) === 'attempt-conflict'
                  ? 'inlineAttempt.submit.alreadySubmitted'
                  : 'inlineAttempt.submit.failedBody',
              ),
            );
            this.viewResource.reload();
          },
        }),
      );
    };
    if (this.saveTimer !== undefined || this.saveInFlight || this.saveState() === 'error') {
      this.afterSave = send;
      this.flushSave();
    } else {
      send();
    }
  }

  onTimeUp(): void {
    // Let the server deadline decide whether the last debounced edits are accepted.
    if (this.saveTimer !== undefined) this.flushSave();
    this.timeUp.set(true);
    this.pendingStart.set(null);
  }

  retryResult(): void {
    this.resultPolls.set(0);
    this.resultResource.reload();
  }

  /** Retries the attempt and inline reads after a failure. */
  reload(): void {
    this.attemptResource.reload();
    this.viewResource.reload();
  }

  reloadView(): void {
    this.viewResource.reload();
  }

  /**
   * Goes back to the unit the attempt was opened from, or to the courses when it is unknown. The
   * attempt is replaced in the history: back must not return to a frozen attempt.
   */
  private leaveToCourse(): void {
    if (this.submittedResult()) {
      this.toast.success(this.i18n.t('inlineAttempt.submit.done'));
    } else {
      this.toast.info(this.i18n.t('inlineAttempt.submit.alreadySubmitted'));
    }
    void this.router.navigate(this.roadmapLink ?? ['/courses'], { replaceUrl: true });
  }

  private updateAnswer(answer: InlineAnswer): void {
    if (this.locked()) {
      return;
    }
    this.answer.set(answer);
    this.saveState.set('pending');
    clearTimeout(this.saveTimer);
    const id = this.attemptId();
    this.saveTimer = setTimeout(() => {
      if (id === this.attemptId()) this.flushSave();
    }, AUTOSAVE_DELAY_MS);
  }

  private flushSave(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    const id = this.attemptId();
    if (!id) {
      return;
    }
    if (this.saveInFlight) {
      this.dirtyDuringSave = true;
      return;
    }
    this.saveInFlight = true;
    this.saveState.set('saving');
    this.attemptRequests.add(
      this.api.saveAnswer(id, this.revision(), this.answer(), true).subscribe({
        next: saved => {
          if (id !== this.attemptId()) return;
          this.saveInFlight = false;
          this.revision.set(saved.revision);
          this.saveState.set('saved');
          if (this.dirtyDuringSave) {
            this.dirtyDuringSave = false;
            this.flushSave();
            return;
          }
          const next = this.afterSave;
          this.afterSave = undefined;
          next?.();
        },
        error: (error: unknown) => {
          if (id !== this.attemptId()) return;
          this.saveInFlight = false;
          this.dirtyDuringSave = false;
          const slug = problemSlug(error);
          this.saveState.set(
            slug === 'stale-answer'
              ? 'conflict'
              : slug === 'attempt-frozen' || slug === 'deadline-passed'
                ? 'closed'
                : 'error',
          );
          const next = this.afterSave;
          this.afterSave = undefined;
          if (next && this.saveState() === 'closed') {
            next();
          } else {
            this.submitting.set(false);
            if (next) {
              this.submitError.set(this.i18n.t('inlineAttempt.submit.saveFailed'));
            }
          }
        },
      }),
    );
  }
}
