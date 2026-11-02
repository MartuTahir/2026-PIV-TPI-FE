import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericDrawer,
  GenericDisclosure,
  GenericProgress,
  GenericSectionCard,
  GenericFitPage,
  type GenericPageCapacity,
  GenericPagination,
  GenericSpinner,
  GenericViewToggle,
  type ViewMode,
} from '@2026-p4-fe/ui';
import {
  StatementTextPipe,
  StatementViewComponent,
} from '../../ui/statement-view/statement-view.component';

import {
  formatCents,
  formatInScale,
  GradeScale,
  toScaleCents,
  toStoredCents,
} from '../../data-access/grade-scale';
import { formatTimeLeft, isCorrectionExpired } from '../../data-access/correction-deadline';
import { pollEvery } from '../../../../../core/utils/poll-every';
import {
  correctionFailure,
  isAlreadySettled,
  reasonError,
} from '../../data-access/correction-grading';
import { gradeError, typedCents } from '../../data-access/grade-input';
import {
  GradedAnswer,
  QueueAnswer,
  QueueGroup,
  groupQueue,
  nextToGrade,
} from '../../data-access/correction-queue';
import {
  CorrectionHistoryEntry,
  PendingCorrection,
  SettledCorrection,
} from '../../data-access/manual-correction.models';
import {
  SuggestionView,
  canAcceptSuggestion,
  isSuspectAnswer,
  suggestionView,
} from '../../data-access/correction-suggestion.rules';
import {
  CorrectionGradeFormComponent,
  GradePreset,
} from '../../ui/correction-grade-form/correction-grade-form.component';
import {
  CorrectionGroupCard,
  CorrectionGroupCardComponent,
} from '../../ui/correction-group-card/correction-group-card.component';
import { CorrectionGroupTableComponent } from '../../ui/correction-group-table/correction-group-table.component';
import { CorrectionSuggestionComponent } from '../../ui/correction-suggestion/correction-suggestion.component';
import { windowFitHeight } from '../../ui/window-fit';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { THEORY_HELP_TOPICS } from '../../help-topics';
import {
  CORRECTION_HISTORY_AVAILABLE,
  ManualCorrectionService,
} from '../../data-access/manual-correction.service';
import { MiniProfileService, sameIds } from '../../../../../core/services/mini-profile.service';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';
import { IntegrityFlagsBadgeComponent } from '../../ui/integrity-flags-badge.component';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PageComponent } from '../../../../../core/layout/page/page.component';
import { OpenAnswerTextPipe } from '../../ui/open-answer-text.pipe';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';

/** HU121: the longest feedback the service keeps. */
export const MAX_FEEDBACK_LENGTH = 2000;

/** HU96: how often the page moves its clock, so the deadlines and the handoff do not go stale. */
const CLOCK_TICK_MS = 60_000;

/** HU96: the service marks the handoff on its sweep, once a minute: read the queue again after it. */
const HANDOFF_SWEEP_LAG_MS = 120_000;

/** UI preference: the view of the list of challenges the professor chose last (`list-views` skill). */
export const CORRECTIONS_VIEW_KEY = 'tpi.view.challenges.corrections';

/** The view saved last; the compact list is the default for daily correction. */
const savedCorrectionsView = (): ViewMode => {
  try {
    return localStorage.getItem(CORRECTIONS_VIEW_KEY) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
  }
};

/** How one challenge card is measured: as many columns as fit, the pager below them. */
const GROUP_CARDS_FIT = {
  itemWidth: 352,
  itemHeight: 200,
  gap: 16,
  // The pager below the cards, with its gap and a little slack.
  footerHeight: 76,
  maxColumns: 4,
} as const;

/** How one challenge row is measured: one per line, under the header row of the table. */
const GROUP_LIST_FIT = {
  itemWidth: 1,
  itemHeight: 58,
  gap: 0,
  // The header row of the table, and the pager below it.
  footerHeight: 52 + 76,
  maxColumns: 1,
} as const;

/** Under this much time left, the card of a group marks its closest deadline as urgent. */
const URGENT_DEADLINE_MS = 24 * 60 * 60 * 1000;

/** HU96: while answers wait for a deadline, how often the queue is read again. */
const HANDOFF_REREAD_MS = 300_000;

/** The answers to one question of a challenge, with the question's own data shown once. */
/**
 * Whether two answers are to the same question: the statement alone is not enough, two questions
 * of one content can repeat it with a different rubric or worth.
 * @param a one answer
 * @param b another answer
 * @returns true when statement, instructions, rubric and points all match
 */
const sameQuestion = (a: PendingCorrection, b: PendingCorrection): boolean =>
  a.statement === b.statement &&
  a.instructions === b.instructions &&
  a.rubric === b.rubric &&
  a.points === b.points;

interface QuestionBlock {
  readonly statement: string;
  /** The first answer: statement, instructions, rubric and worth are the same for all of them. */
  readonly first: PendingCorrection;
  readonly answers: QueueAnswer[];
}

/** A deadline of a group as the page shows it: the instant, how long is left and the local date. */
interface GroupDeadline {
  readonly dueAt: string;
  readonly timeLeft: string;
  readonly when: string;
}

/**
 * The professor's manual correction queue (HU36): the open answers of their
 * contents, oldest first, one answer at a time. Student names appear only when provided by the service.
 */
@Component({
  selector: 'app-manual-correction-page',
  imports: [
    NgTemplateOutlet,
    OpenAnswerTextPipe,
    StatementTextPipe,
    StatementViewComponent,
    OverlayFocusDirective,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericDrawer,
    GenericDisclosure,
    GenericProgress,
    GenericSectionCard,
    GenericFitPage,
    GenericPagination,
    GenericSpinner,
    GenericViewToggle,
    TheoryNavComponent,
    IntegrityFlagsBadgeComponent,
    CorrectionGradeFormComponent,
    CorrectionGroupCardComponent,
    CorrectionGroupTableComponent,
    PageComponent,
    CorrectionSuggestionComponent,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <!-- The list fits the window and pages; the correction of one challenge uses the page scroll. -->
    <section
      class="correction-page"
      [class.is-focus]="!!selectedGroup()"
      [style.height.px]="selectedGroup() ? null : pageHeight()"
    >
      <!-- The tabs move between the two lists; the answer workspace has its own way back. -->
      @if (showTheoryNav() && !selectedGroup()) {
        <app-theory-nav />
      }
      @if (!selectedGroup()) {
        <!-- The page header draws the way back (check-back-links): to the gradebook inside a course. -->
        <app-page
          class="page-header"
          [title]="'manualCorrection.title' | t"
          [backLink]="listBack().link"
          [backLabel]="listBack().labelKey | t"
        >
          <app-help-hint titleAside [topic]="helpTopic" />
          <div class="page-actions" actions>
            @if (courseId(); as cohort) {
              <a
                genericButton
                variant="secondary"
                size="sm"
                [routerLink]="['/challenges/theoretical/integrity']"
                [queryParams]="{ cohortId: cohort }"
              >
                {{ 'theoryNav.integrity' | t }}
              </a>
            }
            <ng-container [ngTemplateOutlet]="refreshButton" />
            <generic-view-toggle
              size="control"
              [mode]="viewMode()"
              (modeChange)="setViewMode($event)"
              [groupLabel]="'manualCorrection.view.label' | t"
              [cardsLabel]="'manualCorrection.view.cards' | t"
              [cardsTitle]="'manualCorrection.view.cardsTitle' | t"
              [listLabel]="'manualCorrection.view.list' | t"
              [listTitle]="'manualCorrection.view.listTitle' | t"
            />
          </div>
        </app-page>
      }

      <!-- One refresh button, drawn in the header of whichever view is on screen. -->
      <ng-template #refreshButton>
        <generic-button
          variant="ghost"
          size="sm"
          [disabled]="pending.isLoading()"
          (click)="service.reload()"
        >
          {{
            (pending.isLoading()
              ? 'manualCorrection.refreshingState'
              : 'manualCorrection.refreshState'
            ) | t
          }}
        </generic-button>
      </ng-template>
      <!-- The settled grade shows as a ✓ in its row; screen readers hear it here. -->
      <p class="visually-hidden" role="status">{{ notice() }}</p>
      @if (expired()) {
        <div class="expired-notice" tabindex="-1" #expiredNotice>
          <generic-callout tone="danger" [title]="'manualCorrection.expiredTitle' | t">
            <p>{{ 'manualCorrection.expiredBody' | t }}</p>
          </generic-callout>
        </div>
      }

      @if (pending.isLoading() && !pending.value()) {
        <generic-spinner [label]="'manualCorrection.searching' | t" />
      } @else if (pending.error()) {
        <generic-empty-state
          role="status"
          [title]="'manualCorrection.loadErrorTitle' | t"
          [description]="'manualCorrection.loadErrorDescription' | t"
        >
          <generic-button action variant="ghost" (click)="service.reload()">
            {{ 'manualCorrection.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (items().length === 0 && !selectedGroup()) {
        <!-- Nothing to grade, unless an open challenge just ran out: that one keeps its done notice. -->
        <generic-empty-state
          [title]="'manualCorrection.emptyTitle' | t"
          [description]="'manualCorrection.emptyDescription' | t"
        />
      } @else if (selectedGroup(); as group) {
        <section class="focus" aria-labelledby="focus-title">
          <div class="focus-body">
            <!-- Back, name and deadlines in one compact header: the answer gets the height. -->
            <header class="focus-header">
              <div class="focus-heading">
                <div class="focus-title-row">
                  <a genericButton variant="ghost" size="sm" [routerLink]="backLink()">
                    <generic-icon name="arrow-left" [size]="14" label="" />
                    {{ 'manualCorrection.focus.back' | t }}
                  </a>
                  <h2 id="focus-title">{{ titleOf(group) }}</h2>
                </div>
                @if (teacherDueOf(group) || dueOf(group)) {
                  <p class="group-due">
                    @if (teacherDueOf(group); as teacher) {
                      <span>
                        {{
                          'manualCorrection.group.teacherDue' | t: { timeLeft: teacher.timeLeft }
                        }}
                        <time [attr.datetime]="teacher.dueAt">({{ teacher.when }})</time>
                      </span>
                    }
                    @if (dueOf(group); as due) {
                      <span>
                        {{ 'manualCorrection.group.closes' | t: { timeLeft: due.timeLeft } }}
                        <time [attr.datetime]="due.dueAt">({{ due.when }})</time>
                      </span>
                    }
                  </p>
                }
              </div>
              <div class="focus-tools">
                <!-- The one counter of the page: where you are, what is done and what is left. -->
                <div class="status-block">
                  <p class="status-line">
                    @if (activePosition(); as position) {
                      {{
                        'manualCorrection.focus.status'
                          | t
                            : {
                                position,
                                total: group.answers.length,
                                done: group.gradedCount,
                                left: group.pending.length,
                              }
                      }}
                    } @else {
                      {{
                        'manualCorrection.group.progress'
                          | t: { done: group.gradedCount, total: group.answers.length }
                      }}
                    }
                  </p>
                  <generic-progress
                    class="group-progress"
                    tone="success"
                    size="sm"
                    [value]="group.gradedCount"
                    [max]="group.answers.length"
                    [ariaLabel]="'manualCorrection.group.progressLabel' | t"
                    [valueText]="
                      'manualCorrection.group.progress'
                        | t: { done: group.gradedCount, total: group.answers.length }
                    "
                    [showValue]="false"
                  />
                </div>
                <ng-container [ngTemplateOutlet]="refreshButton" />
              </div>
            </header>

            <!-- Every answer of the challenge in order: jump to one, or step with Previous / Next. -->
            <nav class="answer-strip" [attr.aria-label]="'manualCorrection.focus.stripLabel' | t">
              <button
                genericButton
                type="button"
                variant="ghost"
                size="sm"
                data-answer-prev
                [disabled]="!previousId()"
                [attr.aria-label]="'manualCorrection.focus.previousLabel' | t"
                (click)="select(previousId())"
              >
                <generic-icon name="arrow-left" [size]="14" label="" />
                {{ 'manualCorrection.focus.previous' | t }}
              </button>
              <ol class="answer-chips" role="list">
                @for (entry of group.answers; track entry.item.correctionId; let i = $index) {
                  @let current = entry.item.correctionId === activeAnswer()?.item?.correctionId;
                  <li>
                    <button
                      genericButton
                      type="button"
                      size="sm"
                      data-answer-chip
                      [variant]="current ? 'secondary' : 'quiet'"
                      [attr.aria-current]="current ? 'true' : null"
                      [attr.aria-label]="
                        entry.graded
                          ? ('manualCorrection.focus.chipGradedLabel'
                            | t
                              : {
                                  position: i + 1,
                                  points: entry.graded.points,
                                  scale: entry.item.gradeScale,
                                })
                          : ('manualCorrection.focus.chipPendingLabel' | t: { position: i + 1 })
                      "
                      (click)="select(entry.item.correctionId)"
                    >
                      @if (entry.graded; as done) {
                        <generic-icon name="check" [size]="14" label="" />
                        {{
                          'manualCorrection.focus.chipGraded'
                            | t
                              : {
                                  position: i + 1,
                                  points: done.points,
                                  scale: entry.item.gradeScale,
                                }
                        }}
                      } @else {
                        {{ i + 1 }}
                      }
                    </button>
                  </li>
                }
              </ol>
              <button
                genericButton
                type="button"
                variant="ghost"
                size="sm"
                data-answer-next
                [disabled]="!nextId()"
                [attr.aria-label]="'manualCorrection.focus.nextLabel' | t"
                (click)="select(nextId())"
              >
                {{ 'manualCorrection.focus.next' | t }}
                <generic-icon name="arrow-right" [size]="14" label="" />
              </button>
            </nav>

            <!-- Polite confirmation of the last save; the region stays in the page so it is announced. -->
            <div class="save-confirmation" role="status">
              @if (confirmation(); as message) {
                <generic-icon name="check" [size]="16" label="" />
                <span>{{ message }}</span>
              }
            </div>

            @for (question of questions(); track question.first.correctionId) {
              <section
                class="question"
                [attr.aria-label]="question.first.statement | statementText"
              >
                @for (answer of question.answers; track answer.item.correctionId) {
                  <article
                    class="correction-workspace"
                    [attr.data-correction]="answer.item.correctionId"
                  >
                    <div class="correction-content" data-correction-content>
                      @if (allQuestions().length > 1) {
                        <p class="question-position">
                          {{
                            'manualCorrection.focus.questionPosition'
                              | t
                                : {
                                    position: activeQuestionPosition(),
                                    total: allQuestions().length,
                                  }
                          }}
                        </p>
                      }
                      <!-- The statement on one line; open it to read it whole, with its code and instructions. -->
                      <generic-disclosure
                        class="question-disclosure"
                        density="compact"
                        [flush]="true"
                        [title]="question.first.statement | statementText"
                      >
                        <div class="question-detail">
                          <generic-badge tone="neutral" appearance="outline" size="sm">
                            {{
                              'manualCorrection.worth'
                                | t
                                  : { max: maxOf(question.first), scale: question.first.gradeScale }
                            }}
                          </generic-badge>
                          <app-statement-view
                            [statement]="question.first.statement"
                            [showText]="false"
                          />
                          @if (hasOwnInstructions(question.first)) {
                            <p class="instructions">
                              {{ 'manualCorrection.instructions' | t }}
                              {{ question.first.instructions }}
                            </p>
                          }
                        </div>
                      </generic-disclosure>

                      <header class="answer-header">
                        <div class="answer-header-main">
                          @if (studentOf(answer.item); as student) {
                            <span class="student">
                              {{ 'manualCorrection.focus.student' | t: { name: student } }}
                            </span>
                          }
                        </div>
                        <div class="answer-header-actions">
                          @if (answer.graded) {
                            <generic-badge tone="success" appearance="soft" size="sm">
                              {{ 'manualCorrection.focus.gradedBadge' | t }}
                            </generic-badge>
                          } @else {
                            @if (isSuspect(answer.item)) {
                              <generic-badge tone="gold" appearance="soft" size="sm">
                                {{ 'manualCorrection.row.suspect' | t }}
                              </generic-badge>
                            }
                            <!-- HU96: once handed to the AI, that says more than "due soon". -->
                            @if (answer.item.handedToAi) {
                              <generic-badge tone="gold" appearance="soft" size="sm">
                                {{ 'manualCorrection.handoff.badge' | t }}
                              </generic-badge>
                            } @else if (answer.item.dueSoon) {
                              <generic-badge tone="gold" appearance="soft" size="sm">
                                {{ 'manualCorrection.dueSoon' | t }}
                              </generic-badge>
                            }
                            @if ((answer.item.integrityFlags ?? 0) > 0) {
                              <app-integrity-flags-badge
                                [count]="answer.item.integrityFlags ?? 0"
                              />
                            }
                            @if (isSettled(answer.item)) {
                              <generic-badge tone="neutral" appearance="outline" size="sm">
                                {{
                                  'manualCorrection.previousScore'
                                    | t: { score: previousScoreOf(answer.item) }
                                }}
                              </generic-badge>
                            }
                          }
                        </div>
                      </header>

                      <!-- What the student wrote, highlighted so it stands out from the statement. -->
                      <generic-card class="answer-box" padding="md">
                        <h3 class="block-label" [id]="'answer-label-' + answer.item.correctionId">
                          {{ 'manualCorrection.focus.studentAnswer' | t }}
                        </h3>
                        @if (answer.item.answer | openAnswerText; as answerText) {
                          <!-- A very long answer scrolls inside its own region, reachable by keyboard. -->
                          <p
                            class="answer-text"
                            tabindex="0"
                            role="region"
                            [attr.aria-labelledby]="'answer-label-' + answer.item.correctionId"
                          >
                            {{ answerText }}
                          </p>
                        } @else {
                          <p class="answer-empty">{{ 'manualCorrection.noAnswer' | t }}</p>
                        }
                      </generic-card>

                      <!-- HU96: the AI suggestion under the answer, with what can be done with it. -->
                      @if (aiNoteOf(answer); as note) {
                        <p class="ai-note">
                          <generic-icon name="bot" [size]="16" label="" />
                          <span>
                            {{ note | t }}
                          </span>
                        </p>
                      } @else if (hasAiBlock(answer)) {
                        <generic-section-card
                          [title]="'manualCorrection.suggestion.title' | t"
                          [headingLevel]="5"
                        >
                          <div class="ai-block">
                            <app-correction-suggestion
                              [view]="viewOf(answer.item)"
                              [scale]="answer.item.gradeScale"
                              [suspect]="isSuspect(answer.item)"
                            />
                            <!-- HU96: no date per answer (HU56); the group header has it. -->
                            @if (answer.item.handedToAi && !answer.graded) {
                              @if (answer.item.suggestionSettleable) {
                                <generic-callout
                                  tone="info"
                                  density="compact"
                                  [live]="false"
                                  [title]="'manualCorrection.handoff.settleableTitle' | t"
                                >
                                  <p>{{ 'manualCorrection.handoff.settleableBody' | t }}</p>
                                </generic-callout>
                              } @else {
                                <generic-callout
                                  tone="warning"
                                  density="compact"
                                  [live]="false"
                                  [title]="'manualCorrection.handoff.manualTitle' | t"
                                >
                                  <p>{{ handoffBodyOf(answer.item) | t }}</p>
                                </generic-callout>
                              }
                            }
                            @if (!answer.graded) {
                              @let points = acceptablePoints(answer.item);
                              @if (points || justificationOf(answer.item)) {
                                <div class="ai-actions">
                                  @if (points && canCorrect()) {
                                    <generic-button
                                      variant="secondary"
                                      [disabled]="submitting() !== null"
                                      [ariaLabel]="
                                        'manualCorrection.feedback.acceptLabel' | t: { points }
                                      "
                                      (click)="accept(answer.item)"
                                    >
                                      {{
                                        submitting() === answer.item.correctionId
                                          ? ('manualCorrection.saving' | t)
                                          : ('manualCorrection.feedback.accept' | t)
                                      }}
                                    </generic-button>
                                  }
                                  @if (justificationOf(answer.item)) {
                                    <generic-button
                                      variant="ghost"
                                      size="sm"
                                      (click)="useAsBase(answer.item)"
                                    >
                                      {{ 'manualCorrection.feedback.useAsBase' | t }}
                                    </generic-button>
                                  }
                                </div>
                              }
                            }
                          </div>
                        </generic-section-card>
                      }
                    </div>
                    <div class="correction-editor" data-grading-panel>
                      <!-- The rubric by the grade, open on a wide screen; folded below the form on a narrow one. -->
                      @if (hasCriteria(question.first)) {
                        <generic-disclosure
                          class="rubric-card"
                          density="compact"
                          [open]="rubricOpen"
                          [title]="'manualCorrection.focus.rubric' | t"
                        >
                          <p class="rubric-text">{{ question.first.rubric }}</p>
                        </generic-disclosure>
                      }
                      @if (answer.graded?.challengeGraded) {
                        <p class="graded-note">
                          {{ 'manualCorrection.row.challengeGraded' | t }}
                        </p>
                      }
                      <!-- A graded answer opens in the same form, with what was saved; changing it needs a reason (HU34). -->
                      <app-correction-grade-form
                        [submitLabel]="submitLabelOf(group, answer)"
                        [max]="maxOf(answer.item)"
                        [settled]="isSettled(answer.item) || !!answer.graded"
                        [grade]="gradeOf(answer)"
                        [gradeError]="errors()[answer.item.correctionId] ?? ''"
                        [feedback]="feedbackOf(answer)"
                        [maxFeedbackLength]="maxFeedbackLength"
                        [reason]="reasons()[answer.item.correctionId] ?? ''"
                        [reasonError]="reasonErrors()[answer.item.correctionId] ?? ''"
                        [presets]="presetsOf(answer.item)"
                        [saving]="submitting() === answer.item.correctionId"
                        [busy]="submitting() !== null"
                        [historyAvailable]="historyAvailable"
                        [canSettle]="canCorrect()"
                        (gradeChange)="type(answer.item.correctionId, $event)"
                        (feedbackChange)="typeFeedback(answer.item.correctionId, $event)"
                        (reasonChange)="typeReason(answer.item.correctionId, $event)"
                        (settle)="settle(answer.item)"
                        (historyRequested)="openHistory(answer.item)"
                      />
                    </div>
                  </article>
                }
              </section>
            }

            @if (group.pending.length === 0 && !selectedCorrectionId()) {
              <generic-empty-state
                #doneNotice
                tabindex="-1"
                [title]="'manualCorrection.focus.doneTitle' | t"
              >
                <!-- The next challenge with answers waiting, so the professor does not go back to the list. -->
                <div action class="done-actions">
                  <a
                    genericButton
                    [variant]="nextGroup() ? 'secondary' : 'primary'"
                    [routerLink]="backLink()"
                  >
                    {{ 'manualCorrection.focus.back' | t }}
                  </a>
                  @if (nextGroup(); as next) {
                    <a
                      genericButton
                      variant="primary"
                      [routerLink]="[]"
                      [queryParams]="{ content: next.contentId }"
                    >
                      {{ 'manualCorrection.focus.nextChallenge' | t: { title: titleOf(next) } }}
                    </a>
                  }
                </div>
              </generic-empty-state>
            }
          </div>
        </section>
      } @else {
        <!-- What the window leaves holds as many challenges as fit: the page never scrolls, the rest pages. -->
        <section
          class="list-area"
          genericFitPage
          [itemWidth]="listFit().itemWidth"
          [itemHeight]="listFit().itemHeight"
          [gap]="listFit().gap"
          [footerHeight]="listFit().footerHeight"
          [maxColumns]="listFit().maxColumns"
          (capacityChange)="onListCapacity($event)"
        >
          @if (viewMode() === 'list') {
            <app-correction-group-table
              [caption]="'manualCorrection.title' | t"
              [groups]="pagedCards()"
            />
          } @else {
            <ul
              class="challenge-cards"
              [style.grid-template-columns]="'repeat(' + listColumns() + ', minmax(0, 1fr))'"
            >
              @for (card of pagedCards(); track card.contentId) {
                <li>
                  <app-correction-group-card [card]="card" />
                </li>
              }
            </ul>
          }
          <!-- Always there, at the bottom of the area, however many challenges the page holds. -->
          @if (groupCards().length > 0) {
            <div class="list-pagination">
              <generic-pagination
                [page]="currentListPage()"
                (pageChange)="listPage.set($event)"
                [pageSize]="listPageSize()"
                [pageSizeOptions]="[]"
                [total]="groupCards().length"
                [noun]="'manualCorrection.listNoun' | t"
                [navLabel]="'manualCorrection.listPagination' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
              />
            </div>
          }
        </section>
      }

      @if (baseTarget(); as target) {
        <generic-confirm-modal
          destructive
          [open]="true"
          [title]="'manualCorrection.feedback.replaceTitle' | t"
          [message]="'manualCorrection.feedback.replaceMessage' | t"
          [confirmLabel]="'manualCorrection.feedback.replaceConfirm' | t"
          [cancelLabel]="'manualCorrection.feedback.replaceCancel' | t"
          (confirmed)="replaceWithBase(target)"
          (cancelled)="baseTarget.set(null)"
        />
      }

      @if (leaveOpen()) {
        <generic-confirm-modal
          destructive
          [open]="leaveOpen()"
          [title]="'manualCorrection.leave.title' | t"
          [message]="'manualCorrection.leave.message' | t"
          [confirmLabel]="'manualCorrection.leave.confirm' | t"
          [cancelLabel]="'manualCorrection.leave.cancel' | t"
          (confirmed)="confirmLeave()"
          (cancelled)="cancelLeave()"
        />
      }

      <!-- HU96: accepting settles the AI grade, so it asks first. -->
      @if (acceptTarget(); as target) {
        <generic-confirm-modal
          [open]="true"
          [title]="'manualCorrection.feedback.acceptConfirmTitle' | t"
          [message]="
            'manualCorrection.feedback.acceptConfirmMessage'
              | t: { points: acceptablePoints(target) ?? '', scale: target.gradeScale }
          "
          [confirmLabel]="'manualCorrection.feedback.acceptConfirm' | t"
          [cancelLabel]="'manualCorrection.feedback.acceptCancel' | t"
          (confirmed)="confirmAccept(target)"
          (cancelled)="acceptTarget.set(null)"
        />
      }

      @if (selectedHistoryItem(); as selectedItem) {
        <generic-drawer
          [closeLabel]="'common.actions.close' | t"
          [open]="true"
          [title]="'manualCorrection.historyTitle' | t"
          [subtitle]="selectedItem.statement | statementText"
          size="lg"
          (closed)="closeHistory()"
        >
          @if (historyLoading()) {
            <generic-spinner [label]="'manualCorrection.historyLoading' | t" />
          } @else if (historyError()) {
            <generic-callout tone="danger" [title]="'manualCorrection.historyErrorTitle' | t">
              <p>{{ 'manualCorrection.historyLoadError' | t }}</p>
            </generic-callout>
            <generic-button variant="secondary" (click)="openHistory(selectedItem)">
              {{ 'manualCorrection.retry' | t }}
            </generic-button>
          } @else if (historyEntries().length === 0) {
            <generic-empty-state
              [title]="'manualCorrection.historyEmptyTitle' | t"
              [description]="'manualCorrection.historyEmptyDescription' | t"
            />
          } @else {
            <ol class="history-list">
              @for (entry of historyEntries(); track $index) {
                <li class="history-entry">
                  <header class="history-entry-header">
                    <span class="history-entry-date">
                      {{ formatHistoryDate(entry.createdAt ?? entry.registeredAt) }}
                    </span>
                    @if (entry.previousScore === null) {
                      <generic-badge tone="primary" appearance="outline" size="sm">
                        {{ 'manualCorrection.firstCorrection' | t }}
                      </generic-badge>
                    }
                  </header>

                  <div class="history-entry-scores">
                    <span class="history-score-label">
                      {{ 'manualCorrection.historyScore' | t }}
                    </span>
                    @if (entry.previousScore !== null) {
                      <span class="history-score-prev">
                        {{ formatHistoryScore(entry.previousScore, selectedItem.gradeScale) }}
                      </span>
                      <span class="history-score-arrow" aria-hidden="true">→</span>
                    }
                    <span class="history-score-new">
                      {{ formatHistoryScore(entry.newScore, selectedItem.gradeScale) }}
                    </span>
                    <span class="history-score-scale">/ {{ selectedItem.gradeScale }}</span>
                  </div>

                  @if (entry.reason) {
                    <div class="history-entry-reason">
                      <strong>{{ 'manualCorrection.historyReason' | t }}</strong>
                      {{ entry.reason }}
                    </div>
                  }
                </li>
              }
            </ol>
          }

          <generic-button footer variant="ghost" (click)="closeHistory()">
            {{ 'manualCorrection.close' | t }}
          </generic-button>
        </generic-drawer>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      /* Exactly the height the window leaves; the list or the answer takes what is left in it. */
      .correction-page {
        display: flex;
        flex-direction: column;
        gap: var(--page-gap);
        min-height: 0;
        /* A fallback: on a low window or at 200 % zoom, what does not fit is still reachable. */
        overflow-y: auto;
        /* The kit tabs bleed past the page edges; without this, overflow-y turns on a sideways scroll. */
        overflow-x: hidden;
      }

      /* Grading one challenge: no fixed height and no inner scroll, the page scroll does it. */
      .correction-page.is-focus {
        overflow: visible;
      }

      .page-header {
        display: block;
      }

      .page-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-3);
      }

      /* The empty state lays its actions inline with no spacing: keep the two links apart. */
      .done-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        width: 100%;
        gap: var(--space-3);
      }

      .queue {
        display: grid;
        gap: 1rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .answer-card {
        display: grid;
        gap: var(--space-2);
      }

      .answer-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-2) var(--space-4);
      }

      .answer-header-main {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
      }

      h3 {
        margin: 0;
      }

      .answer-label {
        font-size: 0.8rem;
        text-transform: uppercase;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .answer-text {
        margin: 0;
        white-space: pre-wrap;
      }

      .answer-empty {
        margin: 0;
        font-style: italic;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .deadline {
        margin: 0.5rem 0 0;
        color: var(--tpi-text-secondary);
      }

      .expired-notice:focus {
        outline: none;
      }

      /* HU96: a suggestion with nothing to act on takes one quiet line, not a whole card. */
      .ai-note {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        margin: 0;
        font-size: var(--fs-small);
        color: var(--tpi-text-secondary);
      }

      .ai-note generic-icon {
        flex: none;
      }

      /* HU96: the AI suggestion, then what can be done with it. */
      .ai-block {
        display: grid;
        gap: var(--space-3);
        min-width: 0;
      }

      .ai-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      /* One card per challenge: as many per row as fit, one on a phone. */
      /* Exactly the height the window leaves: the challenges that fit on top, the pager at the bottom. */
      .list-area {
        flex: 1 1 auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        min-height: 0;
      }

      .list-pagination {
        flex: none;
        margin-top: auto;
        padding-block: var(--space-2);
        border-top: 1px solid var(--tpi-border);
      }

      .list-pagination > generic-pagination {
        display: block;
        width: 100%;
        min-width: 0;
      }

      .challenge-cards {
        display: grid;
        gap: var(--space-4);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      /* The answer grows with its content; only the bar below sticks to the window. */
      .focus {
        display: flex;
        flex-direction: column;
      }

      .focus-body {
        display: grid;
        align-content: start;
        gap: var(--space-5);
        min-width: 0;
        padding-bottom: var(--space-2);
      }

      /* The name and the deadline on the left, the progress on the right; stacked on a phone. */
      .focus-header {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        justify-content: space-between;
        gap: var(--space-2) var(--space-4);
      }

      .focus-header h2,
      .answer-header h3 {
        margin: 0;
      }

      .answer-header-main {
        flex-direction: column;
        align-items: flex-start;
      }

      /* Same size as the course name above it, not bigger. */
      .focus-header h2 {
        font-size: var(--fs-h3);
      }

      /* The question once: its statement and worth, then the answers to grade below it. */
      .question {
        display: grid;
        gap: var(--space-4);
        min-width: 0;
        width: 100%;
      }

      /* One active answer, with its evidence and grading decision in separate content columns. */
      .correction-workspace {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
        align-items: start;
        gap: var(--space-6);
        min-width: 0;
      }

      .correction-content {
        display: grid;
        align-content: start;
        gap: var(--space-4);
        min-width: 0;
      }

      /* The grade stays in view while the long answer scrolls; a taller panel scrolls on its own. */
      .correction-editor {
        --editor-top: calc(var(--page-sticky-top, var(--shell-header-height)) + var(--space-4));

        display: grid;
        align-content: start;
        gap: var(--space-4);
        position: sticky;

        /* Under the shell header and the course tabs, which stay in view. */
        top: var(--editor-top);
        min-width: 0;
        max-height: calc(100dvh - var(--editor-top) - var(--space-4));
        overflow-y: auto;
      }

      @media (max-width: 70rem) {
        .correction-workspace {
          grid-template-columns: minmax(0, 1fr);
        }

        /* Stacked under the answer: fixing it would cover the text. */
        .correction-editor {
          position: static;
          max-height: none;
          overflow-y: visible;
        }

        /* Answer, then the grade form, then the rubric folded below it. */
        .rubric-card {
          order: 1;
        }
      }

      /* Where you are: the one counter and its bar, next to the refresh. */
      .status-block {
        display: grid;
        gap: var(--space-1);
        flex: 0 1 20rem;
        min-width: 12rem;
      }

      .status-line {
        margin: 0;
        font-size: var(--fs-small);
        font-weight: 600;
        color: var(--tpi-text);
      }

      /* Previous, the numbered answers and Next on one row; many answers wrap and scroll on their own. */
      .answer-strip {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
      }

      .answer-chips {
        display: flex;
        flex: 1 1 auto;
        flex-wrap: wrap;
        gap: var(--space-1);
        min-width: 0;
        max-height: 7.5rem;
        margin: 0;
        padding: 0;
        overflow-y: auto;
        list-style: none;
      }

      .save-confirmation {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        color: var(--tpi-success);
        font-size: var(--fs-small);
        font-weight: 600;
      }

      .save-confirmation:empty {
        display: none;
      }

      .question-disclosure {
        display: block;
        min-width: 0;
      }

      .question-detail {
        display: grid;
        gap: var(--space-3);
        justify-items: start;
        min-width: 0;
      }

      .correction-content > app-statement-view:empty {
        display: none;
      }

      .question-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
      }

      .instructions {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .student {
        font-weight: 600;
      }

      /* The student's answer, set apart from the statement and the form (the look of the rubric box). */
      .answer-box {
        display: block;
        min-width: 0;
      }

      /* The progress and the refresh on one line, on the right of the header. */
      .focus-tools {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-3);
        max-width: 100%;
      }

      .rubric-card {
        display: block;
        min-width: 0;
      }

      .block-label {
        margin: 0 0 var(--space-2);
        font-size: var(--fs-small);
        font-weight: 400;
        color: var(--tpi-text-secondary);
      }

      .rubric-text {
        margin: 0;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }

      .focus-heading {
        display: grid;
        gap: var(--space-1);
        min-width: 0;
      }

      .focus-title-row {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        flex-wrap: wrap;
      }

      /* Both deadlines on one small line, apart from each other. */
      .group-due {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1) var(--space-4);
        margin: 0;
        font-size: var(--fs-small);
        color: var(--tpi-text-secondary);
      }

      .group-progress {
        flex: 0 1 16rem;
        min-width: 12rem;
      }

      .question-position {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .answer-card {
        gap: var(--space-4);
      }

      /* The answer is the hero: the largest text of the column, a readable measure, its own scroll. */
      .answer-text {
        padding-top: var(--space-2);
        font-size: var(--fs-lead);
        line-height: 1.7;
        overflow-wrap: anywhere;
        max-width: 72ch;
        max-height: 32rem;
        overflow-y: auto;
      }

      .answer-text:focus-visible {
        outline: var(--focus-ring-width) solid var(--focus-ring-color);
        outline-offset: var(--space-1);
      }

      .focus-header {
        padding-bottom: var(--space-4);
        border-bottom: 1px solid var(--tpi-border);
      }

      .answers {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .graded {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-3);
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--tpi-border);
        border-radius: var(--tpi-radius-md);
        color: var(--tpi-text-secondary);
      }

      .graded-icon {
        color: var(--tpi-success);
      }

      .graded-statement {
        flex: 1 1 16rem;
        min-width: 0;
      }

      .graded-points {
        font-weight: 600;
        color: var(--tpi-text);
      }

      .graded-note {
        flex-basis: 100%;
        font-size: var(--fs-small);
      }

      .answer-header-actions {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
        min-width: 0;
      }

      .history-list {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .history-entry {
        display: grid;
        gap: 0.5rem;
        padding: 0.75rem;
        border: 1px solid var(--tpi-border, rgb(255 255 255 / 10%));
        border-radius: 6px;
        background: var(--tpi-surface-muted, rgb(255 255 255 / 4%));
      }

      .history-entry-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
      }

      .history-entry-date {
        font-size: 0.85rem;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .history-entry-scores {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        font-size: 0.95rem;
      }

      .history-score-label {
        font-weight: 500;
      }

      .history-score-prev {
        text-decoration: line-through;
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .history-score-arrow {
        color: var(--tpi-text-secondary, #9ca3af);
      }

      .history-score-new {
        font-weight: 600;
        color: var(--tpi-primary, #22d3ee);
      }

      .history-score-scale {
        color: var(--tpi-text-secondary, #9ca3af);
        font-size: 0.85rem;
      }

      .history-entry-reason {
        font-size: 0.9rem;
        color: var(--tpi-text, #f3f4f6);
        background: var(--tpi-surface, rgb(0 0 0 / 20%));
        padding: 0.5rem;
        border-radius: 4px;
      }
    `,
  ],
  host: {
    '(window:beforeunload)': 'onBeforeUnload($event)',
    // The list fits the window; the active correction grows naturally beneath the persistent course header.
    '[attr.data-fit-viewport]': "selectedGroup() ? null : ''",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManualCorrectionPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private historyRequest: Subscription | null = null;
  private historyRequestId = 0;
  private readonly i18n = inject(I18nPort);
  /** Cards or table for the list of challenges; the choice is remembered for the next visit. */
  protected readonly viewMode = signal<ViewMode>(savedCorrectionsView());
  private readonly permissions = inject(PermissionsService);
  private readonly cohortContext = inject(CohortContextFacade);
  protected readonly canCorrect = computed(
    () =>
      this.permissions.can('correctTheoreticalAnswers') &&
      (!this.cohortContext.cohort() || this.cohortContext.canWrite()),
  );

  /**
   * The theoretical challenges menu (back to the catalog and the other tabs). The course
   * gradebook mounts this page inside the course and turns it off through route data.
   */
  readonly showTheoryNav = input(true, {
    // The router binds route data to inputs and passes `undefined` when a route has none, which
    // would hide the tabs under /challenges: only an explicit `false` turns them off.
    transform: (value: boolean | undefined) => value ?? true,
  });

  protected readonly service = inject(ManualCorrectionService);

  /** HU96: the clock the deadlines read, moved every minute so they never go stale on screen. */
  protected readonly now = signal(Date.now());

  /** HU96: when the clock last read the queue again. */
  private lastRead = Date.now();

  constructor() {
    pollEvery(() => this.tick(), { intervalMs: CLOCK_TICK_MS });
    this.destroyRef.onDestroy(() => this.cancelLeave());
  }

  /** Whether the "Historial" action is shown: hidden until the back ships it (HU34). */
  protected readonly historyAvailable = inject(CORRECTION_HISTORY_AVAILABLE);

  /** The pending answers, as the service returns them. */
  protected readonly pending = this.service.pending;

  /** The pending answers to render, oldest first as the service orders them. */
  protected readonly items = computed(() => this.pending.value() ?? []);

  /** How many answers wait in all the professor's contents. */
  protected readonly total = computed(() =>
    (this.service.pendingByContent.value() ?? []).reduce((sum, count) => sum + count.pending, 0),
  );

  /** The badge text, with how many contents the answers are spread across. */
  protected readonly totalLabel = computed(() => {
    this.i18n.lang();
    const contents = (this.service.pendingByContent.value() ?? []).length;
    const answers =
      this.total() === 1
        ? this.i18n.t('manualCorrection.answersOne')
        : this.i18n.t('manualCorrection.answersMany', { count: this.total() });
    return contents > 1
      ? this.i18n.t('manualCorrection.inContents', { answers, contents })
      : answers;
  });

  /** HU123: the answers graded in this visit, kept to mark them done until a reload. */
  protected readonly graded = signal<GradedAnswer[]>([]);

  /**
   * HU123: the content being graded, from `?content=`. Without it the page shows
   * one card per challenge; with it, its answers one at a time.
   */
  readonly content = input<string | undefined>();

  /**
   * HU123: every answer in the order the queue first showed it. A graded answer
   * leaves the queue, so this keeps its number instead of moving it to the end.
   */
  private readonly order = linkedSignal<readonly PendingCorrection[], readonly string[]>({
    source: () => this.items(),
    computation: (items, previous) => {
      const seen = [...(previous?.value ?? [])];
      for (const item of items) {
        if (!seen.includes(item.correctionId)) {
          seen.push(item.correctionId);
        }
      }
      return seen;
    },
  });

  /**
   * HU123: the queue by content, each answer in its fixed place. The graded
   * answers come from the service with their score; one graded in this visit
   * also says whether it was the last of its submission, so it wins.
   */
  protected readonly groups = computed(() => {
    const thisVisit = new Set(this.graded().map(answer => answer.item.correctionId));
    const fromService: GradedAnswer[] = this.items()
      .filter(item => item.currentScore != null && !thisVisit.has(item.correctionId))
      .map(item => ({
        item,
        points: formatInScale(item.currentScore ?? 0, item.gradeScale, this.i18n.locale()),
        feedback: item.teacherFeedback ?? null,
        challengeGraded: false,
      }));
    return groupQueue(
      this.items(),
      this.service.pendingByContent.value() ?? [],
      [...fromService, ...this.graded()],
      this.order(),
    );
  });

  /** HU123: the group being graded, if `?content=` names one of the queue. */
  protected readonly selectedGroup = computed(
    () => this.groups().find(group => group.contentId === this.content()) ?? null,
  );

  /** The first other challenge that still has answers to grade, to go on with; null when none. */
  protected readonly nextGroup = computed(
    () =>
      this.groups().find(group => group.contentId !== this.content() && group.pending.length > 0) ??
      null,
  );

  /**
   * The answers of the group on screen, question by question: the statement, the instructions and
   * the rubric come once per question, and each answer below is graded with them. The queue already
   * keeps the answers of one question together, so the order of the group is kept.
   */
  protected readonly allQuestions = computed((): QuestionBlock[] => {
    const blocks: QuestionBlock[] = [];
    for (const answer of this.selectedGroup()?.answers ?? []) {
      const block = blocks.find(candidate => sameQuestion(candidate.first, answer.item));
      if (block) block.answers.push(answer);
      else
        blocks.push({
          statement: answer.item.statement,
          first: answer.item,
          answers: [answer],
        });
    }
    return blocks;
  });

  /**
   * The answer the professor picked from the strip; null follows the first one still to grade,
   * which is where a save moves on to. A new challenge starts again from null.
   */
  protected readonly selectedCorrectionId = linkedSignal<string | undefined, string | null>({
    source: () => this.content(),
    computation: () => null,
  });

  /** Keep one answer visible; a refreshed or saved answer must not leave stale controls behind. */
  protected readonly activeAnswer = computed(() => {
    const group = this.selectedGroup();
    if (!group) return null;
    const picked = this.selectedCorrectionId();
    const id = group.answers.some(answer => answer.item.correctionId === picked)
      ? picked
      : group.pending[0]?.correctionId;
    return group.answers.find(answer => answer.item.correctionId === id) ?? null;
  });

  /** Place of the answer on screen in its challenge, 1-based; 0 when every answer is graded. */
  protected readonly activePosition = computed(() => {
    const active = this.activeAnswer();
    const answers = this.selectedGroup()?.answers ?? [];
    return active
      ? answers.findIndex(answer => answer.item.correctionId === active.item.correctionId) + 1
      : 0;
  });

  /** The answer before and after the one on screen, pending or graded; null at either end. */
  private neighbourId(step: -1 | 1): string | null {
    const answers = this.selectedGroup()?.answers ?? [];
    // With nothing on screen (all graded) "previous" is the last answer.
    const position = this.activeAnswer() ? this.activePosition() - 1 : answers.length;
    return answers[position + step]?.item.correctionId ?? null;
  }

  protected readonly previousId = computed(() => this.neighbourId(-1));
  protected readonly nextId = computed(() => this.neighbourId(1));

  /** The rubric starts open beside the grade on a wide screen, folded under the form on a narrow one. */
  protected readonly rubricOpen =
    typeof matchMedia !== 'function' || matchMedia('(min-width: 70rem)').matches;

  /** The short confirmation of the last save, read out politely; null when there is none. */
  protected readonly confirmation = signal<string | null>(null);

  /**
   * Shows another answer of the challenge in the workspace.
   * @param correctionId the answer to show, or null when there is none to move to
   */
  protected select(correctionId: string | null): void {
    if (!correctionId) return;
    this.confirmation.set(null);
    this.selectedCorrectionId.set(correctionId);
  }

  /**
   * The button text: a graded answer is edited, the last pending one finishes the challenge.
   * @param group the challenge on screen
   * @param answer the answer the form is for
   * @returns the translation key of the button
   */
  protected submitLabelOf(group: QueueGroup, answer: QueueAnswer): string {
    if (answer.graded) return 'manualCorrection.saveChange';
    return group.pending.length === 1
      ? 'manualCorrection.saveAndFinish'
      : 'manualCorrection.saveAndContinue';
  }

  /**
   * The grade the form shows: what is typed, or what was saved for a graded answer.
   * @param answer the answer on screen
   * @returns the text of the grade field
   */
  protected gradeOf(answer: QueueAnswer): string {
    const typed: string | undefined = this.typed()[answer.item.correctionId];
    return typed ?? answer.graded?.points ?? '';
  }

  /**
   * The feedback the form shows: what is typed, or what was saved for a graded answer.
   * @param answer the answer on screen
   * @returns the text of the feedback field
   */
  protected feedbackOf(answer: QueueAnswer): string {
    const typed: string | undefined = this.feedbacks()[answer.item.correctionId];
    return typed ?? answer.graded?.feedback ?? '';
  }

  /**
   * What was saved for an answer of the challenge on screen.
   * @param correctionId the answer
   * @returns its saved grade, or null while it is still to grade
   */
  private gradedOf(correctionId: string): GradedAnswer | null {
    return (
      this.selectedGroup()?.answers.find(answer => answer.item.correctionId === correctionId)
        ?.graded ?? null
    );
  }

  /** The active question retains its original rubric even when statements repeat. */
  protected readonly questions = computed((): QuestionBlock[] => {
    const active = this.activeAnswer();
    if (!active) return [];
    const question = this.allQuestions().find(block =>
      block.answers.some(answer => answer.item.correctionId === active.item.correctionId),
    );
    return question ? [{ ...question, answers: [active] }] : [];
  });

  protected readonly activeQuestionPosition = computed(() => {
    const active = this.activeAnswer();
    return (
      this.allQuestions().findIndex(block =>
        block.answers.some(answer => answer.item.correctionId === active?.item.correctionId),
      ) + 1
    );
  });

  /**
   * Whether the instructions say something the statement does not: an open question often repeats
   * its statement as its instructions, and saying it twice only pushes the answers down.
   * @param item the first answer of the question
   * @returns true when there are instructions and they differ from the statement
   */
  protected hasOwnInstructions(item: PendingCorrection): boolean {
    const instructions = item.instructions?.trim();
    return !!instructions && instructions !== item.statement.trim();
  }

  private readonly studentNamesService = inject(MiniProfileService);

  /** The names of the students of the answers on screen, in one batch read. */
  private readonly studentNames = rxResource({
    params: computed(
      () => {
        const ids = [
          ...new Set(
            (this.selectedGroup()?.answers ?? [])
              .map(answer => answer.item.studentId)
              .filter((id): id is string => !!id),
          ),
        ].sort();
        return ids.length ? ids : undefined;
      },
      { equal: sameIds },
    ),
    stream: ({ params }) => this.studentNamesService.names(params),
  });

  /**
   * Who wrote an answer. The queue names the student now; an answer without the field (or whose
   * account cannot be named) shows nothing, never an id.
   * @param item the answer
   * @returns the student's full name, or null
   */
  protected studentOf(item: PendingCorrection): string | null {
    return item.studentId ? (this.studentNames.value()?.get(item.studentId) ?? null) : null;
  }

  /** HU123: where the professor goes back to: the queue, without the challenge. */
  private readonly router = inject(Router);

  /** The list takes what the window leaves below it; the correction of one challenge does not. */
  protected readonly pageHeight = windowFitHeight();
  /** Size of one challenge in the current view, to measure how many fit. */
  protected readonly listFit = computed(() =>
    this.viewMode() === 'cards' ? GROUP_CARDS_FIT : GROUP_LIST_FIT,
  );
  /** Columns of the cards and challenges per page, as the measure fits them. */
  protected readonly listColumns = signal(1);
  protected readonly listPageSize = signal(12);
  /** Zero-based page of the list; the queue comes whole, so it is paged here. */
  protected readonly listPage = signal(0);
  /** The page shown, kept inside the pages there are when the list shrinks. */
  protected readonly currentListPage = computed(() => {
    const pages = Math.max(1, Math.ceil(this.groupCards().length / this.listPageSize()));
    return Math.min(this.listPage(), pages - 1);
  });
  /** The challenges of the page shown. */
  protected readonly pagedCards = computed(() => {
    const size = this.listPageSize();
    const start = this.currentListPage() * size;
    return this.groupCards().slice(start, start + size);
  });

  /**
   * Shows as many challenges as fit, keeping the first one on screen in view.
   * @param capacity rows and columns that fit, measured by the list area
   */
  protected onListCapacity(capacity: GenericPageCapacity): void {
    this.listColumns.set(capacity.columns);
    const size = this.listPageSize();
    if (capacity.pageSize === size) return;
    const firstShown = this.currentListPage() * size;
    this.listPageSize.set(capacity.pageSize);
    this.listPage.set(Math.floor(firstShown / capacity.pageSize));
  }

  /**
   * The course the queue is opened in, read from its route; empty under `/challenges`.
   * @returns the cohort id of `/courses/<cohortId>/grades/corrections`, or ''
   */
  protected courseId(): string {
    return (
      /^\/courses\/([^/]+)\/grades\/corrections$/.exec(this.router.url.split('?')[0])?.[1] ?? ''
    );
  }

  /**
   * Where the list goes back to. Inside a course the queue is reached from the gradebook, and its
   * route is the single segment `grades/corrections`, so the parent crumb would skip it. Under
   * `/challenges` the parent crumb (the theory challenges) redirects back to this list, so it goes
   * one level up, to the courses.
   * @returns the destination and its name
   */
  protected listBack(): { readonly link: string; readonly labelKey: string } {
    const path = this.router.url.split('?')[0];
    const suffix = '/grades/corrections';
    return path.startsWith('/courses/') && path.endsWith(suffix)
      ? { link: path.slice(0, -'/corrections'.length), labelKey: 'courses.routes.grades.title' }
      : { link: '/courses', labelKey: 'navbar.items.courses' };
  }

  protected backLink(): string {
    return this.router.url.split('?')[0];
  }

  /**
   * Whether the answer has a "how to grade it" column beside it: the rubric (HU123).
   * The AI suggestion goes under both columns (HU96).
   * @param item the answer
   * @returns false when the question has no rubric
   */
  protected hasCriteria(item: PendingCorrection): boolean {
    return !!item.rubric;
  }

  /**
   * HU96: whether the answer has an AI card under the columns: a suggestion, a notice
   * about it, or the handoff of a pending answer.
   * @param answer the answer, graded in this visit or not
   * @returns false when there is nothing of the AI to show
   */
  protected hasAiBlock(answer: QueueAnswer): boolean {
    return (
      this.viewOf(answer.item).kind !== 'none' ||
      this.isSuspect(answer.item) ||
      (!!answer.item.handedToAi && !answer.graded)
    );
  }

  /**
   * HU96: what the warning of a handed answer the system will not settle says, by
   * what the professor can do with its suggestion.
   * @param item the handed answer
   * @returns the text key: accept the AI grade, grade one suggested by terms, or grade it by hand
   */
  protected handoffBodyOf(item: PendingCorrection): string {
    if (this.acceptablePoints(item)) {
      return 'manualCorrection.handoff.confirmBody';
    }
    return this.viewOf(item).kind === 'terms'
      ? 'manualCorrection.handoff.termsBody'
      : 'manualCorrection.handoff.manualBody';
  }

  /**
   * The fixed place of an answer in its group (HU123).
   * @param group the group
   * @param answer the answer
   * @returns 0-based
   */
  protected indexOf(group: QueueGroup, answer: QueueAnswer): number {
    return this.indexOfId(group, answer.item.correctionId);
  }

  private indexOfId(group: QueueGroup, correctionId: string): number {
    return group.answers.findIndex(other => other.item.correctionId === correctionId);
  }

  /**
   * The name of a group: the challenge title from the engine, or its place in the queue (HU123).
   * @param group the group
   * @returns e.g. "Parcial 1" or "Desafío 2"
   */
  protected titleOf(group: QueueGroup): string {
    const title = group.challengeId
      ? this.service.challengesById().get(group.challengeId)?.title
      : null;
    return title ?? this.i18n.t('manualCorrection.group.untitled', { position: group.position });
  }

  /**
   * HU82 / HU96: the last moment to grade the closest answer of a group. Each
   * answer only says whether it is due soon (HU56), so the instant comes from the counts.
   * @param group the group
   * @returns the cutoff, how long is left and the local date, or null
   */
  protected dueOf(group: QueueGroup): GroupDeadline | null {
    return group.dueAt ? this.deadlineAt(group.dueAt) : null;
  }

  /**
   * HU96: the professor's own deadline of a group, only while it is ahead. After
   * it the answers go to the AI and only the cutoff of {@link dueOf} is left.
   * @param group the group
   * @returns the deadline, how long is left and the local date, or null
   */
  protected teacherDueOf(group: QueueGroup): GroupDeadline | null {
    if (!group.teacherDueAt || new Date(group.teacherDueAt).getTime() <= this.now()) {
      return null;
    }
    return this.deadlineAt(group.teacherDueAt);
  }

  /**
   * HU96: moves the clock and, when a professor deadline was crossed since the last tick, reads
   * the queue again, so the handed answers show it without a reload. It reads again once the
   * service's sweep has surely marked them, since the mark is not instant.
   */
  private tick(): void {
    const previous = this.now();
    const current = Date.now();
    this.now.set(current);
    // A failed read makes `value()` throw: retry it on the same schedule instead of reading the groups.
    const failed = !!this.service.pending.error() || !!this.service.pendingByContent.error();
    const groups = failed ? [] : this.groups();
    const crossed = groups.some(group => {
      const instants: number[] = [];
      if (group.teacherDueAt) {
        const teacherDueAt = new Date(group.teacherDueAt).getTime();
        instants.push(teacherDueAt, teacherDueAt + HANDOFF_SWEEP_LAG_MS);
      }
      // The real cutoff: from then on the service takes those answers out of the queue.
      if (group.dueAt) {
        instants.push(new Date(group.dueAt).getTime());
      }
      return instants.some(at => previous < at && at <= current);
    });
    // The count brings only the closest deadlines of a content: a later submission of the same
    // content is caught by reading again now and then while anything is pending.
    const waiting = groups.some(
      group => (group.teacherDueAt !== null || group.dueAt !== null) && group.pending.length > 0,
    );
    const stale = (failed || waiting) && current - this.lastRead >= HANDOFF_REREAD_MS;
    if ((crossed || stale) && !this.service.pending.isLoading()) {
      this.lastRead = current;
      this.service.reload();
    }
  }

  /** Every group of the list as its card and its table row show it. */
  protected readonly groupCards = computed((): readonly CorrectionGroupCard[] =>
    this.groups().map(group => this.cardOf(group)),
  );

  /** A deadline without its sentence, for the table: "en 47 h (29/10, 18:00)"; empty without one. */
  private shortDeadline(due: GroupDeadline | null): string {
    return due ? `${due.timeLeft} (${due.when})` : '';
  }

  /**
   * Shows the cards or the table, and remembers the choice.
   * @param mode the chosen view
   */
  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(CORRECTIONS_VIEW_KEY, mode);
    } catch {
      // The preference is a convenience: without storage the default view is used.
    }
  }

  /**
   * What the card of a group in the list shows (HU123, HU96).
   * @param group the group
   * @returns its title, counts, deadlines and, when the closest one is under a day, how long is left
   */
  protected cardOf(group: QueueGroup): CorrectionGroupCard {
    const closest = [this.teacherDueOf(group), this.dueOf(group)]
      .filter((due): due is GroupDeadline => due !== null)
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];
    const urgent = closest && Date.parse(closest.dueAt) - this.now() < URGENT_DEADLINE_MS;
    return {
      contentId: group.contentId,
      title: this.titleOf(group),
      pending: group.pending.length,
      graded: group.gradedCount,
      total: group.answers.length,
      period: this.periodOf(group),
      teacherDue: this.teacherDueTextOf(group),
      closes: this.dueTextOf(group),
      teacherDueShort: this.shortDeadline(this.teacherDueOf(group)),
      closesShort: this.shortDeadline(this.dueOf(group)),
      urgentIn: urgent ? closest.timeLeft : null,
    };
  }

  /**
   * The cutoff of a group as one line, for its card (HU123, HU96).
   * @param group the group
   * @returns e.g. "La corrección cierra en 5 h (25/10, 18:00)", or empty without one
   */
  protected dueTextOf(group: QueueGroup): string {
    const due = this.dueOf(group);
    return due
      ? this.i18n.t('manualCorrection.group.closesWithDate', {
          timeLeft: due.timeLeft,
          when: due.when,
        })
      : '';
  }

  /**
   * HU96: the professor's deadline of a group as one line, for its card.
   * @param group the group
   * @returns e.g. "Tu plazo vence en 2 días (24/10, 18:00)", or empty once it passed
   */
  protected teacherDueTextOf(group: QueueGroup): string {
    const due = this.teacherDueOf(group);
    return due
      ? this.i18n.t('manualCorrection.group.teacherDueWithDate', {
          timeLeft: due.timeLeft,
          when: due.when,
        })
      : '';
  }

  private deadlineAt(dueAt: string): GroupDeadline {
    return {
      dueAt,
      timeLeft: formatTimeLeft(this.i18n, dueAt, new Date(this.now())),
      when: new Date(dueAt).toLocaleString(this.i18n.locale(), {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  }

  /**
   * When the challenge was open to take, from the engine: the period of the whole challenge, never
   * when each student took it, which would tell the answers of one submission apart (HU56, HU123).
   * @param group the group
   * @returns e.g. "Se tomó del 20/10 al 22/10", or null when the challenge has no dates
   */
  protected periodOf(group: QueueGroup): string | null {
    const challenge = group.challengeId
      ? this.service.challengesById().get(group.challengeId)
      : null;
    const from = this.dayOf(challenge?.opensAt);
    const to = this.dayOf(challenge?.dueDate);
    if (from && to) {
      return this.i18n.t('manualCorrection.card.period', { from, to });
    }
    if (to) {
      return this.i18n.t('manualCorrection.card.until', { to });
    }
    return from ? this.i18n.t('manualCorrection.card.since', { from }) : null;
  }

  /**
   * A date of the engine as day and month, in the language of the page (HU123).
   * @param value a LocalDateTime without zone, if any
   * @returns e.g. "08/10", or null
   */
  private dayOf(value: string | null | undefined): string | null {
    if (!value) {
      return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return date.toLocaleDateString(this.i18n.locale(), { day: '2-digit', month: '2-digit' });
  }

  /** HU82: the last grade arrived after the correction deadline. */
  protected readonly expired = signal(false);

  /** The deadline notice, focused when it shows up so it is not missed (HU82). */
  private readonly expiredNotice = viewChild<ElementRef<HTMLElement>>('expiredNotice');
  /** The heading of the answer on screen: the focus lands on it after settling the previous one. */
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doneNotice = viewChild<unknown, ElementRef<HTMLElement>>('doneNotice', {
    read: ElementRef,
  });

  private readonly injector = inject(Injector);

  /** What the professor typed for each answer, in the content's scale. */
  protected readonly typed = signal<Record<string, string>>({});

  /** The error shown under each answer's grade. */
  protected readonly errors = signal<Record<string, string>>({});

  /** What the professor typed as reason for modifying each answer (HU34). */
  protected readonly reasons = signal<Record<string, string>>({});

  /** The error shown under each answer's reason (HU34). */
  protected readonly reasonErrors = signal<Record<string, string>>({});

  /** The answer whose grade is being sent, if any. */
  protected readonly submitting = signal<string | null>(null);

  /** The confirmation of the last settled grade. */
  protected readonly notice = signal<string | null>(null);

  /**
   * Why the last answer could not be graded when it left the queue meanwhile
   * (already graded, deleted or not this professor's): its card disappears on
   * reload, so the message is shown on the page.
   */

  /** The item currently selected to inspect its history, or null if modal is closed. */
  protected readonly selectedHistoryItem = signal<PendingCorrection | null>(null);

  /** History entries of the selected correction. */
  protected readonly historyEntries = signal<CorrectionHistoryEntry[]>([]);

  /** Loading state while fetching history. */
  protected readonly historyLoading = signal<boolean>(false);

  /** Error message when history fetch fails. */
  protected readonly historyError = signal<string | null>(null);

  /** HU123: what the professor wrote for the student of each answer. */
  protected readonly feedbacks = signal<Record<string, string>>({});

  /** Drafts stay in memory when returning to the queue; leaving this route needs a decision. */
  protected readonly dirty = computed(() =>
    [this.typed(), this.feedbacks(), this.reasons()].some(values =>
      Object.values(values).some(value => value.trim().length > 0),
    ),
  );
  protected readonly leaveOpen = signal(false);
  private pendingLeave: Promise<boolean> | null = null;
  private resolveLeave: ((allow: boolean) => void) | null = null;

  /** The shared guard waits for the decision instead of replaying browser history. */
  canLeave(): boolean | Promise<boolean> {
    if (this.submitting()) return false;
    if (!this.dirty()) return true;
    if (this.pendingLeave) return this.pendingLeave;
    this.leaveOpen.set(true);
    this.pendingLeave = new Promise<boolean>(resolve => {
      this.resolveLeave = resolve;
    });
    return this.pendingLeave;
  }

  confirmLeave(): void {
    this.finishLeave(true);
  }

  cancelLeave(): void {
    this.finishLeave(false);
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty() || this.submitting()) event.preventDefault();
  }

  private finishLeave(allow: boolean): void {
    const resolve = this.resolveLeave;
    this.resolveLeave = null;
    this.pendingLeave = null;
    this.leaveOpen.set(false);
    resolve?.(allow);
  }

  /** HU123: the answer whose written feedback "Usar como base" would replace, while it asks. */
  protected readonly baseTarget = signal<PendingCorrection | null>(null);

  /** HU123: what the queue is, in the (i) beside its title. */
  protected readonly helpTopic = THEORY_HELP_TOPICS.correctionQueue;

  /** HU121: the longest feedback the service keeps. */
  protected readonly maxFeedbackLength = MAX_FEEDBACK_LENGTH;

  /** HU123: what the professor sees of each answer's suggestion, by correctionId. */
  private readonly suggestionViews = computed(
    () =>
      new Map(
        this.items().map(item => [
          item.correctionId,
          suggestionView(item.suggestion, item.gradeScale, this.i18n.locale()),
        ]),
      ),
  );

  /**
   * What the professor sees of the answer's suggestion (HU123).
   * @param item the answer
   * @returns the case to show
   */
  protected viewOf(item: PendingCorrection): SuggestionView {
    return this.suggestionViews().get(item.correctionId) ?? { kind: 'none' };
  }

  /**
   * Whether the answer seems to carry instructions for a model (HU123).
   * @param item the answer
   * @returns true when Tema 07 marked it
   */
  protected isSuspect(item: PendingCorrection): boolean {
    return isSuspectAnswer(item.suggestion);
  }

  /**
   * The points "Aceptar" would settle, on the content's scale (HU123). Only for
   * an answer without a grade: the service answers 409 to an accepted re-grade.
   * @param item the answer
   * @returns the suggested points, or null when there is nothing to accept
   */
  protected acceptablePoints(item: PendingCorrection): string | null {
    const view = this.viewOf(item);
    if (isAlreadySettled(item) || !canAcceptSuggestion(view)) {
      return null;
    }
    return view.kind === 'rubric' ? view.points : null;
  }

  /**
   * The AI justification "Usar como base" copies, only with a rubric suggestion (HU123).
   * @param item the answer
   * @returns the justification, or null
   */
  protected justificationOf(item: PendingCorrection): string | null {
    const view = this.viewOf(item);
    return view.kind === 'rubric' && view.justification ? view.justification : null;
  }

  /**
   * Keeps what the professor writes for the student (HU123).
   * @param correctionId the answer
   * @param value the typed feedback
   */
  protected typeFeedback(correctionId: string, value: string): void {
    this.feedbacks.update(all => ({ ...all, [correctionId]: value }));
  }

  /**
   * Copies the AI justification into the feedback to edit it (HU123). If the
   * professor already wrote something, it asks first: that text would be lost.
   * @param item the answer
   */
  protected useAsBase(item: PendingCorrection): void {
    if ((this.feedbacks()[item.correctionId] ?? '').trim()) {
      this.baseTarget.set(item);
      return;
    }
    this.replaceWithBase(item);
  }

  /**
   * Writes the AI justification as the feedback, cut to what the service keeps (HU123).
   * @param item the answer
   */
  protected replaceWithBase(item: PendingCorrection): void {
    if (!this.canCorrect()) return;
    this.baseTarget.set(null);
    const justification = this.justificationOf(item);
    if (justification) {
      this.typeFeedback(item.correctionId, justification.slice(0, MAX_FEEDBACK_LENGTH));
    }
  }

  /** HU96: the answer whose AI grade is being confirmed, while the confirmation is open. */
  protected readonly acceptTarget = signal<PendingCorrection | null>(null);

  /**
   * HU96: asks before settling the AI grade, which the student then sees.
   * @param item the answer to grade
   */
  protected accept(item: PendingCorrection): void {
    if (!this.canCorrect()) return;
    this.acceptTarget.set(item);
  }

  /**
   * Settles the grade Tema 07 suggests, with the feedback if any (HU123), once confirmed (HU96).
   * @param item the answer to grade
   */
  protected confirmAccept(item: PendingCorrection): void {
    if (!this.canCorrect()) return;
    this.acceptTarget.set(null);
    this.startSaving(item);
    this.service
      .acceptSuggestion(item.correctionId, this.feedbacks()[item.correctionId])
      .subscribe({
        next: res => this.saved(item, res),
        error: (error: unknown) => this.saveFailed(item, error),
      });
  }

  /**
   * The grades the professor can fill in with one click: none, half and all of the maximum.
   * @param item the answer
   * @returns the shortcuts, formatted as the grade field reads them
   */
  protected presetsOf(item: PendingCorrection): readonly GradePreset[] {
    const maxCents = toScaleCents(item.points, item.gradeScale);
    const locale = this.i18n.locale();
    return [
      { label: this.i18n.t('manualCorrection.presets.zero'), value: formatCents(0, locale) },
      {
        label: this.i18n.t('manualCorrection.presets.half'),
        value: formatCents(Math.floor(maxCents / 2), locale),
      },
      { label: this.i18n.t('manualCorrection.presets.max'), value: formatCents(maxCents, locale) },
    ];
  }

  /**
   * HU96: the one-line note shown instead of the AI card when the suggestion leaves nothing to act on:
   * no suggestion to accept or read, no suspect answer and no handoff to warn about.
   * @param answer the answer, graded in this visit or not
   * @returns the text key of the note, or null when the full card is needed
   */
  protected aiNoteOf(answer: QueueAnswer): string | null {
    if (this.isSuspect(answer.item) || (answer.item.handedToAi && !answer.graded)) {
      return null;
    }
    const kind = this.viewOf(answer.item).kind;
    return kind === 'requested' || kind === 'unavailable' || kind === 'noMaterial'
      ? `manualCorrection.suggestion.${kind}`
      : null;
  }

  /**
   * The answer's maximum grade in the content's scale.
   * @param item the answer
   * @returns the maximum, e.g. "2,50" for a 25-point question with scale 10
   */
  protected maxOf(item: PendingCorrection): string {
    return formatInScale(item.points, item.gradeScale, this.i18n.locale());
  }

  /**
   * Formats the currently settled score in the content's scale (HU34).
   * @param item the answer
   * @returns the formatted score, or empty string if not settled
   */
  protected previousScoreOf(item: PendingCorrection): string {
    return item.currentScore != null
      ? formatInScale(item.currentScore, item.gradeScale, this.i18n.locale())
      : '';
  }

  /** Checks whether an answer already has a settled score (HU34). */
  protected isSettled(item: PendingCorrection): boolean {
    return isAlreadySettled(item);
  }

  /**
   * Keeps what the professor types and clears that answer's error.
   * @param correctionId the answer
   * @param value the typed grade
   */
  protected type(correctionId: string, value: string): void {
    this.typed.update(all => ({ ...all, [correctionId]: value }));
    this.setError(correctionId, null);
  }

  /**
   * Keeps what the professor types for reason and clears that answer's reason error (HU34).
   * @param correctionId the answer
   * @param value the typed reason
   */
  protected typeReason(correctionId: string, value: string): void {
    this.reasons.update(all => ({ ...all, [correctionId]: value }));
    this.setReasonError(correctionId, null);
  }

  /**
   * Validates and sends the grade of one answer, converted to 0-100 (HU71).
   * If the grade was already settled, validates the mandatory reason (HU34).
   * @param item the answer to grade
   */
  protected settle(item: PendingCorrection): void {
    if (!this.canCorrect()) return;
    // A graded answer opens with what was saved: untouched fields are sent as they are.
    const graded = this.gradedOf(item.correctionId);
    const typed = this.typed()[item.correctionId] ?? graded?.points ?? '';
    const invalid = gradeError(this.i18n, typed, item);
    if (invalid) {
      this.setError(item.correctionId, invalid);
      return;
    }

    // Changing a saved grade is the HU34 re-settle: it needs the reason, also for one graded in this visit.
    const settled = isAlreadySettled(item) || !!graded;
    const reason = this.reasons()[item.correctionId] ?? '';
    const invalidReason = reasonError(this.i18n, reason, settled);
    if (invalidReason) {
      this.setReasonError(item.correctionId, invalidReason);
      return;
    }

    const points = toStoredCents(typedCents(typed), item.gradeScale) / 100;
    this.startSaving(item);
    this.service
      .settle(
        item.correctionId,
        points,
        settled ? reason.trim() : null,
        this.feedbacks()[item.correctionId] ?? graded?.feedback ?? undefined,
      )
      .subscribe({
        next: res => this.saved(item, res),
        error: (error: unknown) => this.saveFailed(item, error),
      });
  }

  /**
   * Marks the answer as being saved and clears the notices of the last grade.
   * @param item the answer being graded
   */
  private startSaving(item: PendingCorrection): void {
    this.submitting.set(item.correctionId);
    this.notice.set(null);
    this.confirmation.set(null);
    this.expired.set(false);
  }

  /**
   * Clears what was typed for a graded answer and confirms the grade.
   * @param item the graded answer
   * @param res the settled grade
   */
  private saved(item: PendingCorrection, res: SettledCorrection): void {
    this.submitting.set(null);
    const group = this.selectedGroup();
    const wasGraded = !!this.gradedOf(item.correctionId);
    const feedback =
      (
        this.feedbacks()[item.correctionId] ??
        this.gradedOf(item.correctionId)?.feedback ??
        ''
      ).trim() || null;
    this.typed.update(({ [item.correctionId]: _sent, ...rest }) => rest);
    this.reasons.update(({ [item.correctionId]: _sent, ...rest }) => rest);
    this.feedbacks.update(({ [item.correctionId]: _sent, ...rest }) => rest);
    this.graded.update(all => [
      ...all,
      {
        item,
        points: formatInScale(res.pointsObtained, item.gradeScale, this.i18n.locale()),
        feedback,
        challengeGraded: res.challengeGraded,
      },
    ]);
    const points = formatInScale(res.pointsObtained, item.gradeScale, this.i18n.locale());
    const max = this.maxOf(item);
    // A changed grade stays on screen; a new one moves on to the next answer still to grade, or to the end.
    const next = group && !wasGraded ? nextToGrade(group, item.correctionId) : null;
    const nextPosition = group && next ? this.indexOfId(group, next) + 1 : 0;
    this.selectedCorrectionId.set(wasGraded ? item.correctionId : next);
    this.confirmation.set(
      wasGraded
        ? this.i18n.t('manualCorrection.focus.savedChange', { points, max })
        : next && group
          ? this.i18n.t('manualCorrection.focus.savedNext', {
              points,
              max,
              position: nextPosition,
              total: group.answers.length,
            })
          : this.i18n.t('manualCorrection.focus.savedLast', { points, max }),
    );
    // The form that held the focus is replaced: put it back on the grade of the answer on screen.
    if (group && !next && !wasGraded) {
      afterNextRender(() => this.doneNotice()?.nativeElement.focus(), { injector: this.injector });
    } else {
      const target = wasGraded ? item.correctionId : next;
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>(
              `[data-correction="${CSS.escape(target ?? '')}"] app-correction-grade-form input`,
            )
            ?.focus(),
        { injector: this.injector },
      );
    }
    this.notice.set(
      this.i18n.t(res.challengeGraded ? 'manualCorrection.lastOpen' : 'manualCorrection.moreOpen'),
    );
    this.service.reload();
  }

  /**
   * Shows why a grade or an accepted suggestion could not be saved.
   * @param item the answer being graded
   * @param error the failed response
   */
  private saveFailed(item: PendingCorrection, error: unknown): void {
    this.submitting.set(null);
    if (isCorrectionExpired(error)) {
      this.expired.set(true);
      this.service.reload();
      afterNextRender(() => this.expiredNotice()?.nativeElement.focus(), {
        injector: this.injector,
      });
      return;
    }
    // Reconcile refused or unconfirmed writes with the current queue; keep typed drafts.
    const status = httpStatusOf(error);
    if (status !== null && [0, 403, 404, 409].includes(status)) this.service.reload();
    const failure = correctionFailure(this.i18n, error);
    if (failure.reason) this.setReasonError(item.correctionId, failure.reason);
    this.setError(item.correctionId, failure.points ?? (failure.reason ? null : failure.message));
  }

  /**
   * Opens the audited history modal for an answer and fetches its log (HU34).
   * @param item the correction item
   */
  protected openHistory(item: PendingCorrection): void {
    const requestId = ++this.historyRequestId;
    this.historyRequest?.unsubscribe();
    this.selectedHistoryItem.set(item);
    this.historyEntries.set([]);
    this.historyLoading.set(true);
    this.historyError.set(null);

    this.historyRequest = this.service
      .history(item.correctionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: entries => {
          if (
            requestId !== this.historyRequestId ||
            this.selectedHistoryItem()?.correctionId !== item.correctionId
          )
            return;
          this.historyLoading.set(false);
          this.historyEntries.set(entries);
        },
        error: () => {
          if (
            requestId !== this.historyRequestId ||
            this.selectedHistoryItem()?.correctionId !== item.correctionId
          )
            return;
          this.historyLoading.set(false);
          this.historyError.set(this.i18n.t('manualCorrection.historyLoadError'));
        },
      });
  }

  /** Closes the history modal (HU34). */
  protected closeHistory(): void {
    this.historyRequestId++;
    this.historyRequest?.unsubscribe();
    this.selectedHistoryItem.set(null);
    this.historyEntries.set([]);
    this.historyError.set(null);
  }

  /**
   * Formats a score in the content's scale (HU34).
   * @param score score on 100
   * @param scale grade scale
   */
  protected formatHistoryScore(score: number | null | undefined, scale: GradeScale): string {
    return score != null ? formatInScale(score, scale, this.i18n.locale()) : '';
  }

  /**
   * Formats a date string for the history view (HU34).
   * @param dateStr ISO date string
   */
  protected formatHistoryDate(dateStr: string | null | undefined): string {
    if (!dateStr) {
      return '';
    }
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      return dateStr;
    }
    return date.toLocaleString(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private setError(correctionId: string, message: string | null): void {
    this.errors.update(({ [correctionId]: _old, ...rest }) =>
      message ? { ...rest, [correctionId]: message } : rest,
    );
  }

  private setReasonError(correctionId: string, message: string | null): void {
    this.reasonErrors.update(({ [correctionId]: _old, ...rest }) =>
      message ? { ...rest, [correctionId]: message } : rest,
    );
  }
}
