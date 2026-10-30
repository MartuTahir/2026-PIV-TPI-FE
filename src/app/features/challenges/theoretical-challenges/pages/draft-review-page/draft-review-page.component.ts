import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, catchError, concatMap, from, map, of, tap, toArray } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericProgress,
  GenericSectionCard,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { MascotComponent } from '../../../../../core/ui/mascot/mascot.component';

import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';
import { cohortContextAiPermission } from '../../../utils/course-ai-permission';
import { TheoryTranslate } from '../../data-access/theory-translate';

import {
  DraftErrorView,
  canApproveDraft,
  canApproveQuestion,
  describeDraftError,
  withQuestion,
} from '../../data-access/draft-review.rules';
import {
  DraftQuestion,
  DraftQuestionReviewStatus,
  DraftView,
  GENERATED_QUESTION_TYPE_LABELS,
} from '../../data-access/question-generator.models';
import { QuestionGeneratorService } from '../../data-access/question-generator.service';
import { httpFailureOf } from '../../data-access/question-generator.rules';
import {
  ImportResult,
  QuestionImportService,
  importFailureReason,
  importableQuestions,
  summarizeImport,
  toImportedItem,
} from '../../data-access/question-import';
import { GENERATOR_COURSE_PARAM, bankUrl } from '../../data-access/course-bank';
import {
  DraftQuestionAction,
  DraftQuestionCardComponent,
} from '../../ui/draft-question-card/draft-question-card.component';
import { THEORY_HELP_TOPICS } from '../../help-topics';
import { statusView } from '../../../../../core/ui/status/status-tone';
import { GeneratorStepsComponent } from '../../ui/generator-steps/generator-steps.component';

/** Filter of the question list. */
export type DraftFilter = 'ALL' | DraftQuestionReviewStatus;

/** A bulk or irreversible action of the draft that asks before it runs. */
export type DraftConfirmation =
  'approvePending' | 'approveSet' | 'forceApprove' | 'import' | 'discardSelected';

/** How far down the page goes before the back to top button shows. */
const BACK_TO_TOP_FROM_PX = 600;

/** What is announced once several questions are reviewed, by the status they got. */
const REVIEWED_COUNT_KEY: Record<DraftQuestionReviewStatus, string> = {
  APPROVED: 'approvedCount',
  DISCARDED: 'discardedCount',
  PENDING: 'restoredCount',
};

/** What the confirmation of a {@link DraftConfirmation} says. */
interface DraftConfirmationView {
  readonly kind: DraftConfirmation;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly destructive: boolean;
}

/**
 * Keeps the questions of a filter.
 * @param questions the questions of the draft
 * @param filter the selected filter
 * @returns the questions to show, in position order
 */
export const filterQuestions = (questions: DraftQuestion[], filter: DraftFilter): DraftQuestion[] =>
  questions
    .filter(question => filter === 'ALL' || question.reviewStatus === filter)
    .sort((a, b) => a.position - b.position);

/**
 * Review of a generated draft (HU86) and import of its approved questions into
 * the bank (HU87). The draft belongs to llm-service: every action goes there,
 * and the bank of Tema 04 only receives the approved questions when the
 * professor imports them.
 */
@Component({
  selector: 'app-draft-review-page',
  imports: [
    TPipe,
    RouterLink,
    DraftQuestionCardComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericProgress,
    GenericSectionCard,
    GenericSegmented,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    GeneratorStepsComponent,
    HelpHintComponent,
    MascotComponent,
  ],
  template: `
    <section class="review-page">
      <header #pageHeader class="header" tabindex="-1">
        <generic-title [level]="1">{{ 'theoretical.draftReview.title' | t }}</generic-title>
        <!-- An approved version can no longer be edited, regenerated or discarded: no such hint. -->
        @if (draft()?.status !== 'APPROVED') {
          <generic-subtitle>{{ 'theoretical.draftReview.subtitle' | t }}</generic-subtitle>
        }
      </header>
      @if (draft(); as current) {
        <app-generator-steps [current]="current.status === 'APPROVED' ? 2 : 1" />
      }

      <p class="visually-hidden" aria-live="polite">{{ announcement() }}</p>

      @if (draftResource.isLoading() && !draft()) {
        <div aria-busy="true">
          <generic-skeleton variant="card" />
          <p class="visually-hidden" role="status">{{ 'theoretical.draftReview.loading' | t }}</p>
        </div>
      } @else if (loadError(); as failure) {
        <generic-empty-state
          role="status"
          [title]="'theoretical.draftReview.loadErrorTitle' | t"
          [description]="failure.message"
        >
          <generic-button action variant="secondary" (click)="draftResource.reload()">
            {{ 'theoretical.draftReview.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (draft(); as current) {
        <section class="toolbar" aria-labelledby="version-heading">
          <!-- One line: the version and its counts; the rules of approving go in its help. -->
          <div class="title-row">
            <div class="heading-with-help">
              <h2 id="version-heading" class="section-title">
                {{
                  'theoretical.draftReview.versionHeading'
                    | t
                      : {
                          version: current.version,
                          status: ('theoretical.draftReview.versionStatus.' + current.status | t),
                        }
                }}
              </h2>
              <app-help-hint [topic]="help.draftVersion" />
            </div>
            <ul class="counts">
              @for (count of countBadges(); track count.label) {
                <li>
                  <generic-badge [tone]="count.view.tone" [appearance]="count.view.appearance">
                    @if (count.view.icon; as icon) {
                      <generic-icon [name]="icon" [size]="14" />
                    }
                    {{ count.label }}
                  </generic-badge>
                </li>
              }
            </ul>
          </div>
          <div class="toolbar-actions">
            @if (current.status === 'IN_REVIEW') {
              @if (approvablePending().length > 0) {
                <generic-button
                  variant="ghost"
                  [disabled]="working()"
                  (click)="confirming.set('approvePending')"
                >
                  {{ 'theoretical.draftReview.approvePending' | t }}
                </generic-button>
              }
            }
          </div>
        </section>

        @if (actionError(); as failure) {
          <generic-callout
            tone="danger"
            [title]="'theoretical.draftReview.actionError' | t"
            [live]="true"
          >
            <p>{{ failure.message }}</p>
            @if (failure.conflict === 'retired_sources') {
              <generic-button
                action
                variant="danger"
                [disabled]="working()"
                (click)="confirming.set('forceApprove')"
              >
                {{ 'theoretical.draftReview.approveAnyway' | t }}
              </generic-button>
            }
          </generic-callout>
        }

        @if (current.status === 'APPROVED' && (importing() || importSummary())) {
          <section class="import" [attr.aria-label]="'theoretical.draftReview.importTitle' | t">
            @if (importing()) {
              <p role="status">
                {{
                  'theoretical.draftReview.importProgress'
                    | t: { current: importedCount(), total: importable().length }
                }}
              </p>
            }
            @if (importSummary(); as summary) {
              <generic-callout
                [tone]="summary.failed.length > 0 ? 'warning' : 'success'"
                [title]="importTitle()"
                [live]="true"
              >
                <ul class="summary">
                  <li>
                    {{ countText('createdCount', summary.created) }}
                  </li>
                  <li>
                    {{ countText('existingCount', summary.existing) }}
                  </li>
                  @if (summary.outsideCourse > 0) {
                    <li>
                      {{ countText('outsideCourseCount', summary.outsideCourse) }}
                    </li>
                  }
                  @for (failure of summary.failed; track failure.position) {
                    <li>
                      {{
                        'theoretical.draftReview.importFailure'
                          | t: { position: failure.position, reason: failure.reason ?? '' }
                      }}
                    </li>
                  }
                </ul>
                <!-- One cell of the callout grid: each [action] takes its own, so apart they wrap. -->
                <div action class="notice-actions">
                  @if (summary.created > 0) {
                    <a genericButton variant="primary" [routerLink]="bankLink()">
                      {{ 'theoretical.draftReview.goToBank' | t }}
                    </a>
                  }
                  <a
                    genericButton
                    variant="ghost"
                    [routerLink]="generatorLink"
                    [queryParams]="generatorParams()"
                  >
                    {{ 'theoretical.draftReview.newRequest' | t }}
                  </a>
                  <!-- HU120: the questions are already in the bank; closing only hides the summary. -->
                  <button
                    genericIconButton
                    type="button"
                    [attr.aria-label]="'theoretical.draftReview.dismissImport' | t"
                    (click)="dismissImport()"
                  >
                    <generic-icon name="close" />
                  </button>
                </div>
              </generic-callout>
            }
          </section>
        }

        @if (current.status === 'APPROVED' && !importedCleanly()) {
          <!-- HU92: the last step, one card that says what is added and what the bank does not keep. -->
          <generic-section-card [title]="addTitle()" [headingLevel]="2">
            <div class="add-to-bank">
              <ul class="type-chips" [attr.aria-label]="'theoretical.draftReview.byType' | t">
                @for (chip of typeChips(); track chip.label) {
                  <li>
                    <generic-badge tone="neutral" appearance="outline" size="sm">
                      {{ chip.count }} {{ chip.label }}
                    </generic-badge>
                  </li>
                }
              </ul>
              <p class="hint">{{ 'theoretical.draftReview.bankNoDifficulty' | t }}</p>
              <div class="add-actions">
                <generic-button variant="ghost" [disabled]="working()" (click)="openVersion()">
                  {{ 'theoretical.draftReview.openVersion' | t }}
                </generic-button>
                <div class="button-with-help">
                  <generic-button
                    variant="primary"
                    [disabled]="importing() || courseLoading() || importable().length === 0"
                    (click)="confirming.set('import')"
                  >
                    {{
                      importing()
                        ? ('theoretical.draftReview.importing' | t)
                        : countText('importButton', importable().length)
                    }}
                  </generic-button>
                  <app-help-hint [topic]="help.draftImport" />
                </div>
              </div>
            </div>
          </generic-section-card>
        }

        <section class="questions" [attr.aria-label]="'theoretical.draftReview.questions' | t">
          @if (questionTotal() > 0) {
            <!-- Decorative summary of the counts above, which stay as the text of record. -->
            <div class="progress">
              <app-mascot inline class="progress-mascot" [mood]="reviewMood()" />
              <generic-progress
                class="progress-bar"
                tone="success"
                [value]="reviewedCount()"
                [max]="questionTotal()"
                [label]="'theoretical.draftReview.progressLabel' | t"
                [valueText]="progressText()"
              />
            </div>
          }
          <!-- Without counts, the kit standard: the badges of the toolbar already say them. -->
          <div class="filter-row">
            <generic-segmented
              [label]="'theoretical.draftReview.filterLabel' | t"
              [options]="filterOptions()"
              [value]="filter()"
              (valueChange)="setFilter($event)"
            />
            @if (current.status === 'IN_REVIEW') {
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="working()"
                (click)="toggleSelecting()"
              >
                {{
                  (selecting()
                    ? 'theoretical.draftReview.stopSelecting'
                    : 'theoretical.draftReview.startSelecting'
                  ) | t
                }}
              </generic-button>
            }
          </div>
          <div class="filter-panel">
            @if (shown().length === 0) {
              <generic-empty-state
                [title]="'theoretical.draftReview.filterEmpty' | t"
                [description]="'theoretical.draftReview.filterHint' | t"
              />
            } @else {
              @if (current.status === 'IN_REVIEW' && selecting()) {
                <!-- HU120: review several questions at once; a review can be undone, so no confirmation. -->
                <div class="selection-bar">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="working()"
                    (click)="toggleAll()"
                  >
                    {{
                      (allSelected()
                        ? 'theoretical.draftReview.clearSelection'
                        : 'theoretical.draftReview.selectAll'
                      ) | t
                    }}
                  </generic-button>
                  <span class="selection-count" aria-live="polite">
                    {{ countText('selectedCount', selected().length) }}
                  </span>
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [disabled]="working() || selectedToApprove().length === 0"
                    (click)="reviewSelected('APPROVED')"
                  >
                    {{
                      'theoretical.draftReview.approveSelected'
                        | t: { count: selectedToApprove().length }
                    }}
                  </generic-button>
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [disabled]="working() || selectedToDiscard().length === 0"
                    (click)="confirming.set('discardSelected')"
                  >
                    {{
                      'theoretical.draftReview.discardSelected'
                        | t: { count: selectedToDiscard().length }
                    }}
                  </generic-button>
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="working() || selectedToRestore().length === 0"
                    (click)="reviewSelected('PENDING')"
                  >
                    {{
                      'theoretical.draftReview.restoreSelected'
                        | t: { count: selectedToRestore().length }
                    }}
                  </generic-button>
                </div>
              }
              <ul class="question-list">
                @for (question of shown(); track question.id) {
                  <li>
                    <app-draft-question-card
                      [question]="question"
                      [editable]="current.status === 'IN_REVIEW'"
                      [selectable]="current.status === 'IN_REVIEW' && selecting()"
                      [selected]="selectedIds().has(question.id)"
                      [busy]="busyIds().has(question.id) || working() || importing()"
                      [highlighted]="highlightedIds().has(question.id)"
                      [courseHasAi]="courseHasAi()"
                      [aiCorrection]="aiCorrectionOf(question.id)"
                      (aiCorrectionChange)="setAiCorrection(question.id, $event)"
                      (selectedChange)="select(question.id, $event)"
                      (action)="act(question, $event)"
                    />
                  </li>
                }
              </ul>
            }
          </div>
          @if (current.status === 'IN_REVIEW') {
            <!-- HU92: the last step of the review, after the questions it closes. -->
            <div class="approve-set">
              <p id="approve-set-hint" class="hint">
                {{ 'theoretical.draftReview.approveSetHint' | t }}
              </p>
              <generic-button
                variant="primary"
                ariaDescribedBy="approve-set-hint"
                [disabled]="working() || !draftApprovable()"
                (click)="confirming.set('approveSet')"
              >
                {{ 'theoretical.draftReview.approveSet' | t }}
              </generic-button>
            </div>
          }
        </section>
      }

      @if (scrolledFar()) {
        <!-- HU120: a long review goes back to the top in one step; the focus goes with it. -->
        <button
          genericIconButton
          type="button"
          class="back-to-top"
          [attr.aria-label]="'theoretical.draftReview.backToTop' | t"
          (click)="backToTop()"
        >
          <generic-icon name="arrow-up" />
        </button>
      }

      <!-- Bulk and irreversible actions ask first; a single review stays one click (it can be undone). -->
      @if (confirmation(); as view) {
        <generic-confirm-modal
          [open]="true"
          [destructive]="view.destructive"
          [title]="view.title"
          [message]="view.message"
          [confirmLabel]="view.confirmLabel"
          [cancelLabel]="'theoretical.draftReview.confirm.cancel' | t"
          (confirmed)="runConfirmed(view.kind)"
          (cancelled)="confirming.set(null)"
        />
      }
    </section>
  `,
  styles: [
    `
      /* HU120: a denser review, one step below the body size of the platform. */
      .review-page {
        font-size: var(--fs-ui);
        display: grid;
        /* One shrinkable column, so a long title wraps instead of widening the page at 320px. */
        grid-template-columns: minmax(0, 1fr);
        gap: var(--page-gap);
      }

      .header,
      .toolbar,
      .import,
      .questions {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 0.75rem;
      }

      /* The help beside its heading, never inside it, and never shrinking under a neighbour. */
      .heading-with-help {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: var(--space-1);
      }

      /* Fixed at the corner, above the content but under dialogs and popups. */
      .back-to-top {
        position: fixed;
        inset-block-end: var(--space-5);
        inset-inline-end: var(--space-5);
        z-index: var(--z-sticky);
      }

      .header:focus {
        outline: none;
      }

      /* The selection and its actions on one line, above the list. */
      .add-to-bank {
        display: grid;
        gap: var(--space-3);
      }

      .type-chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .add-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-2);
      }

      .approve-set {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-3);
        margin-block-start: var(--space-3);
      }

      .approve-set .hint {
        flex: 1 1 16rem;
      }

      .filter-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
      }

      .selection-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
      }

      .selection-count {
        margin-inline-end: auto;
        color: var(--tpi-text-secondary);
      }

      .button-with-help {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: var(--space-1);
      }

      .title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: var(--space-1) var(--space-3);
      }

      .filter-panel {
        display: grid;
        gap: var(--space-3);
      }

      .section-title {
        margin: 0;
        font-size: var(--fs-lead);
        color: var(--tpi-text);
      }

      .counts {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .hint {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .progress {
        display: flex;
        align-items: center;
        gap: 0.75rem;
      }

      .progress-mascot {
        width: 3.5rem;
        flex: none;
      }

      .progress-bar {
        flex: 1;
        min-width: 0;
      }

      .toolbar-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      .question-list,
      .summary {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      /* The link to the bank and the close button, in the one action cell of the callout. */
      .notice-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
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
    `,
  ],
  host: {
    '(window:scroll)': 'onScroll()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftReviewPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly t: TheoryTranslate = (key, params) => {
    this.i18n.lang();
    return this.i18n.t(key, params);
  };

  /** The key of a text of this page that says a count: one thing has a singular of its own. */
  private countKey(key: string, count: number): string {
    return `theoretical.draftReview.${key}${count === 1 ? 'One' : ''}`;
  }

  /** A text of this page that says a count, in singular or plural. */
  protected countText(key: string, count: number): string {
    return this.t(this.countKey(key, count), { count });
  }

  private readonly generator = inject(QuestionGeneratorService);
  private readonly importer = inject(QuestionImportService);
  private readonly course = inject(CohortContextFacade);

  /** The cohort of the request, from the route. */
  readonly cohortId = input.required<string>();
  /** The generation request, from the route. */
  readonly requestId = input.required<string>();

  /**
   * HU123: whether the request's course has AI, which an open question needs to ask the AI
   * correction. The route's `cohortProfessorGuard` puts the course in context; it is not read again
   * here, like the other pages of a course.
   */
  private readonly courseAi = computed(() =>
    cohortContextAiPermission(this.cohortId(), this.course),
  );

  protected readonly courseHasAi = computed(() => this.courseAi() === 'allowed');

  /**
   * Whether the course is still being read: the import waits for it, so an open question never goes
   * to the bank before the page knows whether to ask its AI correction. A failed read does not hold
   * it: the questions then go without the AI correction.
   */
  protected readonly courseLoading = computed(() => this.courseAi() === 'checking');

  /** The latest version of the draft (E4). */
  protected readonly draftResource = this.generator.draftResource(
    () => this.cohortId(),
    () => this.requestId(),
  );

  /** The draft shown: the last one read, updated with each answer of llm-service. */
  protected readonly draft = linkedSignal<DraftView | undefined>(() =>
    this.draftResource.hasValue() ? this.draftResource.value() : undefined,
  );

  protected readonly loadError = computed<DraftErrorView | null>(() =>
    this.draftResource.error() ? describeDraftError(this.draftResource.error(), this.t) : null,
  );

  /** Questions of the draft, whatever their review status. */
  protected readonly questionTotal = computed(() => {
    const counts = this.draft()?.counts;
    return counts ? counts.pending + counts.approved + counts.discarded : 0;
  });

  /** Questions already decided, approved or discarded. */
  protected readonly reviewedCount = computed(() => {
    const counts = this.draft()?.counts;
    return counts ? counts.approved + counts.discarded : 0;
  });

  protected readonly progressText = computed(() =>
    this.t('theoretical.draftReview.progressText', {
      reviewed: this.reviewedCount(),
      total: this.questionTotal(),
    }),
  );

  /** Happy once nothing is left to review. */
  protected readonly reviewMood = computed(() =>
    this.questionTotal() > 0 && this.reviewedCount() === this.questionTotal() ? 'happy' : 'idle',
  );

  protected readonly filter = signal<DraftFilter>('ALL');

  /** HU120: the version and the import explain their rules here, not in paragraphs. */
  protected readonly help = THEORY_HELP_TOPICS;

  protected readonly filterOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'ALL', label: this.t('theoretical.draftReview.filters.all') },
    { value: 'PENDING', label: this.t('theoretical.draftReview.filters.pending') },
    { value: 'APPROVED', label: this.t('theoretical.draftReview.filters.approved') },
    { value: 'DISCARDED', label: this.t('theoretical.draftReview.filters.discarded') },
  ]);

  /** The counts of the version as status badges, with the look of each state from the shared map. */
  protected readonly countBadges = computed(() => {
    const counts = this.draft()?.counts;
    return counts
      ? [
          {
            label: this.countText('countPending', counts.pending),
            view: statusView('attention'),
          },
          {
            label: this.countText('countApproved', counts.approved),
            view: statusView('done'),
          },
          {
            label: this.countText('countDiscarded', counts.discarded),
            view: statusView('failed'),
          },
        ]
      : [];
  });

  protected readonly shown = computed(() =>
    filterQuestions(this.draft()?.questions ?? [], this.filter()),
  );

  private readonly pageHeader = viewChild<ElementRef<HTMLElement>>('pageHeader');

  /** HU120: whether the page went down far enough to offer the way back to the top. */
  protected readonly scrolledFar = signal(false);

  protected onScroll(): void {
    this.scrolledFar.set(window.scrollY > BACK_TO_TOP_FROM_PX);
  }

  /** Closes the summary of the import; the focus goes to the top of the page, just above it. */
  protected dismissImport(): void {
    this.importResults.set(null);
    this.pageHeader()?.nativeElement.focus({ preventScroll: true });
  }

  /** Back to the top, without motion when the professor asked for less of it. */
  protected backToTop(): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    this.pageHeader()?.nativeElement.focus({ preventScroll: true });
  }

  /** HU120: the questions picked for an action on several at once. */
  protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());

  /** HU92: the checkboxes and the bar show only on request; each version starts without them. */
  protected readonly selecting = linkedSignal<number | undefined, boolean>({
    source: () => this.draft()?.version,
    computation: (version, previous) =>
      previous?.source === version ? (previous?.value ?? false) : false,
  });

  /** The picked questions the professor sees, in the order of the list. */
  protected readonly selected = computed(() =>
    this.shown().filter(question => this.selectedIds().has(question.id)),
  );

  protected readonly allSelected = computed(
    () => this.shown().length > 0 && this.selected().length === this.shown().length,
  );

  /** The picked ones that approving changes: not approved yet, and approvable (CA of HU86). */
  protected readonly selectedToApprove = computed(() =>
    this.selected().filter(
      question => question.reviewStatus !== 'APPROVED' && canApproveQuestion(question),
    ),
  );

  /** The picked ones that discarding changes. */
  protected readonly selectedToDiscard = computed(() =>
    this.selected().filter(question => question.reviewStatus !== 'DISCARDED'),
  );

  /** The picked ones already reviewed, which can go back to pending (E6 records it as restored). */
  protected readonly selectedToRestore = computed(() =>
    this.selected().filter(question => question.reviewStatus !== 'PENDING'),
  );

  /** Questions with an action in flight. */
  protected readonly busyIds = signal<ReadonlySet<string>>(new Set());

  /** Questions the professor has to look at after a rejected approval. */
  protected readonly highlightedIds = signal<ReadonlySet<string>>(new Set());

  /** Whether an action on the whole draft is in flight. */
  protected readonly working = signal(false);

  protected readonly actionError = signal<DraftErrorView | null>(null);

  /** Result of the last action, for screen readers. */
  protected readonly announcement = signal('');

  protected readonly draftApprovable = computed(() => {
    const current = this.draft();
    return current !== undefined && canApproveDraft(current);
  });

  protected readonly approvablePending = computed(() =>
    (this.draft()?.questions ?? []).filter(
      question => question.reviewStatus === 'PENDING' && canApproveQuestion(question),
    ),
  );

  protected readonly importable = computed(() => {
    const current = this.draft();
    return current ? importableQuestions(current) : [];
  });

  /**
   * Open questions the professor imports without the AI correction, by question id. The draft does
   * not store the choice, so a reload goes back to asking it for all of them, and so does another
   * version of the draft: its ids belong to other questions.
   */
  private readonly aiCorrectionOff = linkedSignal<number | undefined, ReadonlySet<string>>({
    source: () => this.draft()?.version,
    computation: () => new Set(),
  });

  /**
   * Whether an open question is imported asking the AI correction: on unless the professor turned
   * it off.
   * @param questionId the question of the draft
   * @returns the choice for that question
   */
  protected aiCorrectionOf(questionId: string): boolean {
    return !this.aiCorrectionOff().has(questionId);
  }

  /**
   * Keeps the professor's choice of the AI correction of a question for the import.
   * @param questionId the question of the draft
   * @param enabled whether it is imported asking the AI correction
   */
  protected setAiCorrection(questionId: string, enabled: boolean): void {
    this.aiCorrectionOff.update(off => {
      const next = new Set(off);
      if (enabled) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  }

  /** HU111: the bank of the course of the request, where the questions land. */
  protected readonly bankLink = computed(() => bankUrl(this.cohortId()));

  protected readonly generatorLink = ['/challenges/theoretical/generator'];
  protected readonly generatorParams = computed(() => ({
    [GENERATOR_COURSE_PARAM]: this.cohortId(),
  }));

  /** How many of the questions to add are of each type, in the order they first appear. */
  protected readonly typeChips = computed(() => {
    const counts = new Map<DraftQuestion['type'], number>();
    for (const question of this.importable()) {
      counts.set(question.type, (counts.get(question.type) ?? 0) + 1);
    }
    return [...counts].map(([type, count]) => ({
      count,
      label: this.t(GENERATED_QUESTION_TYPE_LABELS[type]),
    }));
  });

  /** Says the course by its name once the context of the page has it. */
  protected readonly addTitle = computed(() => {
    const cohort = this.course.cohort();
    const name = cohort?.id === this.cohortId() ? cohort.courseBaseName : undefined;
    const count = this.importable().length;
    return name
      ? this.t(this.countKey('addTitleNamed', count), { count, course: name })
      : this.countText('addTitle', count);
  });

  protected readonly importing = signal(false);
  protected readonly importedCount = signal(0);
  private readonly importResults = signal<ImportResult[] | null>(null);
  protected readonly importSummary = computed(() => {
    const results = this.importResults();
    return results ? summarizeImport(results) : null;
  });

  /** Everything went in: the success takes the place of the card that offers to add them. */
  protected readonly importedCleanly = computed(() => this.importSummary()?.failed.length === 0);

  protected readonly importTitle = computed(() => {
    const summary = this.importSummary();
    return summary?.failed.length === 0
      ? this.countText('importedCount', summary.created + summary.existing)
      : this.t('theoretical.draftReview.importDone');
  });

  /** The action waiting for the professor's confirmation, if any. */
  protected readonly confirming = signal<DraftConfirmation | null>(null);

  /** What the pending confirmation says, with the counts it affects. */
  protected readonly confirmation = computed((): DraftConfirmationView | null => {
    const kind = this.confirming();
    const current = this.draft();
    if (!kind || !current) {
      return null;
    }
    const prefix = 'theoretical.draftReview.confirm.' + kind;
    const params = {
      count:
        kind === 'approvePending'
          ? this.approvablePending().length
          : kind === 'import'
            ? this.importable().length
            : kind === 'discardSelected'
              ? this.selectedToDiscard().length
              : current.counts.approved,
      version: current.version,
      approved: this.countText('countApproved', current.counts.approved),
      discarded: this.countText('countDiscarded', current.counts.discarded),
    };
    const counted = kind === 'approvePending' || kind === 'import' || kind === 'discardSelected';
    return {
      kind,
      title: this.t(prefix + (counted && params.count === 1 ? '.titleOne' : '.title'), params),
      message: this.t(prefix + '.message', params),
      confirmLabel: this.t(prefix + '.confirm', params),
      destructive: kind === 'forceApprove',
    };
  });

  /**
   * Runs the action the professor confirmed. The dialog is already closed, so a slow request
   * never leaves it open without a way to tell it is running.
   * @param kind the confirmed action
   */
  protected runConfirmed(kind: DraftConfirmation): void {
    this.confirming.set(null);
    switch (kind) {
      case 'approvePending':
        this.approveAllPending();
        break;
      case 'approveSet':
        this.approveDraft(false);
        break;
      case 'forceApprove':
        this.approveDraft(true);
        break;
      case 'import':
        this.importApproved();
        break;
      case 'discardSelected':
        this.reviewSelected('DISCARDED');
        break;
    }
  }

  /** Another filter shows other questions: what was picked in the previous one is let go. */
  protected setFilter(value: string): void {
    this.filter.set(value as DraftFilter);
    this.selectedIds.set(new Set());
  }

  /** Leaving the selection lets go of what was picked, so nothing stays picked out of sight. */
  protected toggleSelecting(): void {
    this.selecting.update(selecting => !selecting);
    this.selectedIds.set(new Set());
  }

  protected select(questionId: string, picked: boolean): void {
    this.selectedIds.update(current => {
      const next = new Set(current);
      if (picked) {
        next.add(questionId);
      } else {
        next.delete(questionId);
      }
      return next;
    });
  }

  /** Picks every question of the tab, or lets them all go when they already are. */
  protected toggleAll(): void {
    this.selectedIds.set(
      this.allSelected() ? new Set() : new Set(this.shown().map(question => question.id)),
    );
  }

  /** Approves, discards or restores the picked questions that change, one by one, and lets them go. */
  protected reviewSelected(status: DraftQuestionReviewStatus): void {
    const questions = {
      APPROVED: this.selectedToApprove,
      DISCARDED: this.selectedToDiscard,
      PENDING: this.selectedToRestore,
    }[status]();
    this.reviewMany(questions, status, () => this.selectedIds.set(new Set()));
  }

  /** Runs what the professor asked on one question (E5, E6, E7). */
  protected act(question: DraftQuestion, action: DraftQuestionAction): void {
    const cohortId = this.cohortId();
    const requestId = this.requestId();
    let call: Observable<DraftQuestion>;
    let done: string;
    switch (action.kind) {
      case 'review':
        call = this.generator.reviewQuestion(cohortId, requestId, question.id, action.status);
        done = this.t('theoretical.draftReview.announcements.reviewed', {
          position: question.position,
          status: this.t('theoretical.draftReview.status.' + action.status),
        });
        break;
      case 'edit':
        call = this.generator.editQuestion(cohortId, requestId, question.id, action.edit);
        done = this.t('theoretical.draftReview.announcements.saved', {
          position: question.position,
        });
        break;
      case 'regenerate':
        call = this.generator.regenerateQuestion(cohortId, requestId, question.id);
        done = this.t('theoretical.draftReview.announcements.regenerated', {
          position: question.position,
        });
        break;
    }
    this.setBusy(question.id, true);
    this.actionError.set(null);
    call.subscribe({
      next: updated => {
        this.setBusy(question.id, false);
        this.draft.update(current => (current ? withQuestion(current, updated) : current));
        if (action.kind === 'regenerate') {
          // A new question takes the place of the old one: it starts with the AI correction on again.
          this.setAiCorrection(question.id, true);
        }
        this.unhighlight(question.id);
        this.announcement.set(done);
      },
      error: (error: unknown) => {
        this.setBusy(question.id, false);
        // A regeneration cut by the gateway (504) may still have finished: read the draft again.
        if (httpFailureOf(error)?.status === 504) {
          this.draftResource.reload();
        }
        this.actionError.set(describeDraftError(error, this.t));
      },
    });
  }

  /** Approves every pending question that can be approved, one by one. */
  protected approveAllPending(): void {
    this.reviewMany(this.approvablePending(), 'APPROVED');
  }

  /**
   * Reviews some questions one by one (E6), in order, so a failure stops at the question it hit.
   * @param questions the questions to review
   * @param status what they become
   * @param done what to do once all of them are reviewed
   */
  private reviewMany(
    questions: readonly DraftQuestion[],
    status: DraftQuestionReviewStatus,
    done: () => void = () => undefined,
  ): void {
    if (questions.length === 0) {
      return;
    }
    this.working.set(true);
    this.actionError.set(null);
    from(questions)
      .pipe(
        concatMap(question =>
          this.generator.reviewQuestion(this.cohortId(), this.requestId(), question.id, status),
        ),
      )
      .subscribe({
        next: updated =>
          this.draft.update(current => (current ? withQuestion(current, updated) : current)),
        error: (error: unknown) => {
          this.working.set(false);
          this.actionError.set(describeDraftError(error, this.t));
        },
        complete: () => {
          this.working.set(false);
          done();
          this.announcement.set(
            this.countText(`announcements.${REVIEWED_COUNT_KEY[status]}`, questions.length),
          );
        },
      });
  }

  /**
   * Approves the whole set (E8).
   * @param acknowledgeRetiredSources whether the professor accepts questions from retired material
   */
  protected approveDraft(acknowledgeRetiredSources: boolean): void {
    this.working.set(true);
    this.actionError.set(null);
    this.generator
      .approveDraft(
        this.cohortId(),
        this.requestId(),
        acknowledgeRetiredSources ? { acknowledgeRetiredSources: true } : {},
      )
      .subscribe({
        next: approved => {
          this.working.set(false);
          this.draft.set(approved);
          this.highlightedIds.set(new Set());
          this.announcement.set(this.t('theoretical.draftReview.announcements.approvedSet'));
        },
        error: (error: unknown) => {
          this.working.set(false);
          const failure = describeDraftError(error, this.t);
          this.actionError.set(failure);
          this.highlightedIds.set(new Set(failure.questionIds));
        },
      });
  }

  /** Opens a new version in review from the approved one (E9). */
  protected openVersion(): void {
    this.working.set(true);
    this.actionError.set(null);
    this.generator.openDraftVersion(this.cohortId(), this.requestId()).subscribe({
      next: opened => {
        this.working.set(false);
        this.draft.set(opened);
        this.importResults.set(null);
        this.announcement.set(
          this.t('theoretical.draftReview.announcements.version', { version: opened.version }),
        );
      },
      error: (error: unknown) => {
        this.working.set(false);
        const failure = describeDraftError(error, this.t);
        // version_in_review_exists: there is already one, so load it.
        if (failure.conflict === 'version_in_review_exists') {
          this.draftResource.reload();
          this.announcement.set(failure.message);
          return;
        }
        this.actionError.set(failure);
      },
    });
  }

  /** Imports the approved questions into the bank, one by one (HU87). */
  protected importApproved(): void {
    const questions = this.importable();
    const generationRequestId = this.requestId();
    const courseCohortId = this.cohortId();
    // HU123: only a course known to have AI asks the AI correction. Otherwise the field says `false`
    // outright: left out, the backend would turn it on for generated questions, even without AI.
    const courseHasAi = this.courseHasAi();
    if (questions.length === 0 || this.importing() || this.courseLoading()) {
      return;
    }
    this.importing.set(true);
    this.importedCount.set(0);
    this.importResults.set(null);
    from(questions)
      .pipe(
        concatMap(question => {
          // The questions arrive without a category: the professor sorts them from the bank.
          const request = toImportedItem(question, generationRequestId, {
            courseCohortId,
            aiCorrection: courseHasAi && this.aiCorrectionOf(question.id),
          });
          const result: Observable<ImportResult> = request
            ? this.importer.importItem(request, courseCohortId).pipe(
                map(({ created, outsideCourse }): ImportResult => ({
                  position: question.position,
                  outcome: created ? 'created' : 'existing',
                  outsideCourse,
                })),
                catchError((error: unknown) =>
                  of<ImportResult>({
                    position: question.position,
                    outcome: 'failed',
                    reason: importFailureReason(error, this.t),
                  }),
                ),
              )
            : of<ImportResult>({
                position: question.position,
                outcome: 'unsupported',
                reason: this.t('theoretical.draftReview.importErrors.unsupported'),
              });
          return result.pipe(tap(() => this.importedCount.update(count => count + 1)));
        }),
        toArray(),
      )
      .subscribe(results => {
        this.importing.set(false);
        this.importResults.set(results);
        const summary = summarizeImport(results);
        this.announcement.set(
          this.t('theoretical.draftReview.announcements.imported', {
            created: summary.created,
            existing: summary.existing,
            failed: summary.failed.length,
          }),
        );
      });
  }

  private setBusy(questionId: string, busy: boolean): void {
    this.busyIds.update(current => {
      const next = new Set(current);
      if (busy) {
        next.add(questionId);
      } else {
        next.delete(questionId);
      }
      return next;
    });
  }

  private unhighlight(questionId: string): void {
    this.highlightedIds.update(current => {
      const next = new Set(current);
      next.delete(questionId);
      return next;
    });
  }
}
