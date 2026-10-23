import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, catchError, concatMap, from, map, of, tap, toArray } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { MascotComponent } from '../../../../../core/ui/mascot/mascot.component';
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
import { bankUrl } from '../../data-access/course-bank';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryService } from '../../data-access/item-category.service';
import {
  DraftQuestionAction,
  DraftQuestionCardComponent,
} from '../../ui/draft-question-card/draft-question-card.component';
import { ItemCategoryPickerComponent } from '../../ui/item-category-picker/item-category-picker.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** Filter of the question list. */
export type DraftFilter = 'ALL' | DraftQuestionReviewStatus;

/** A bulk or irreversible action of the draft that asks before it runs. */
export type DraftConfirmation = 'approvePending' | 'approveSet' | 'forceApprove' | 'import';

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
    ItemCategoryPickerComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericProgress,
    GenericSelect,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    MascotComponent,
    TheoryNavComponent,
  ],
  template: `
    <app-theory-nav />
    <section class="review-page">
      <header class="header">
        <generic-title [level]="1">{{ 'theoretical.draftReview.title' | t }}</generic-title>
        <generic-subtitle>{{ 'theoretical.draftReview.subtitle' | t }}</generic-subtitle>
      </header>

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
          <p class="counts">
            {{
              'theoretical.draftReview.counts'
                | t
                  : {
                      pending: current.counts.pending,
                      approved: current.counts.approved,
                      discarded: current.counts.discarded,
                    }
            }}
          </p>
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
          <div class="toolbar-actions">
            @if (current.status === 'IN_REVIEW') {
              <generic-button
                variant="ghost"
                [disabled]="working() || approvablePending().length === 0"
                (click)="confirming.set('approvePending')"
              >
                {{ 'theoretical.draftReview.approvePending' | t }}
              </generic-button>
              <generic-button
                variant="primary"
                [disabled]="working() || !draftApprovable()"
                (click)="confirming.set('approveSet')"
              >
                {{ 'theoretical.draftReview.approveSet' | t }}
              </generic-button>
            } @else {
              <generic-button variant="secondary" [disabled]="working()" (click)="openVersion()">
                {{ 'theoretical.draftReview.openVersion' | t }}
              </generic-button>
            }
          </div>
          @if (current.status === 'IN_REVIEW' && !draftApprovable()) {
            <p class="hint">{{ 'theoretical.draftReview.approvalHint' | t }}</p>
          }
          @if (current.status === 'APPROVED') {
            <p class="hint">{{ 'theoretical.draftReview.approvedHint' | t }}</p>
          }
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

        @if (current.status === 'APPROVED') {
          <section class="import" aria-labelledby="import-heading">
            <h2 id="import-heading" class="section-title">
              {{ 'theoretical.draftReview.importTitle' | t }}
            </h2>
            <p>
              {{ 'theoretical.draftReview.importHint' | t: { count: importable().length } }}
            </p>
            <!-- HU110: optional; importing with none chosen leaves the questions without a category. -->
            <div class="import-categories">
              <h3 id="import-categories-title" class="subsection-title">
                {{ 'theoretical.draftReview.categoriesTitle' | t }}
              </h3>
              <p class="hint">{{ 'theoretical.draftReview.categoriesHint' | t }}</p>
              <app-item-category-picker
                [categories]="categories()"
                [label]="'theoretical.draftReview.categoriesLabel' | t"
                [(selected)]="selectedCategoryIds"
              />
            </div>
            <div class="toolbar-actions">
              <generic-button
                variant="primary"
                [disabled]="importing() || importable().length === 0"
                (click)="confirming.set('import')"
              >
                {{
                  (importing()
                    ? 'theoretical.draftReview.importing'
                    : 'theoretical.draftReview.importButton'
                  ) | t
                }}
              </generic-button>
            </div>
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
                [title]="'theoretical.draftReview.importDone' | t"
                [live]="true"
              >
                <ul class="summary">
                  <li>
                    {{ 'theoretical.draftReview.createdCount' | t: { count: summary.created } }}
                  </li>
                  <li>
                    {{ 'theoretical.draftReview.existingCount' | t: { count: summary.existing } }}
                  </li>
                  @if (summary.outsideCourse > 0) {
                    <li>
                      {{
                        'theoretical.draftReview.outsideCourseCount'
                          | t: { count: summary.outsideCourse }
                      }}
                    </li>
                  }
                  @if (summary.categoriesNotApplied > 0) {
                    <li>
                      {{
                        'theoretical.draftReview.categoriesNotAppliedCount'
                          | t: { count: summary.categoriesNotApplied }
                      }}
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
                @if (summary.created > 0) {
                  <a action genericButton variant="secondary" [routerLink]="bankLink()">
                    {{ 'theoretical.draftReview.goToBank' | t }}
                  </a>
                }
              </generic-callout>
            }
          </section>
        }

        <section class="questions" aria-labelledby="questions-heading">
          <h2 id="questions-heading" class="section-title">
            {{ 'theoretical.draftReview.questions' | t }}
          </h2>
          <!-- A select, not a segmented control: the four filters with counts do not fit at 320px. -->
          <generic-select
            class="filter"
            [label]="'theoretical.draftReview.filter' | t"
            [options]="filterOptions()"
            [value]="filter()"
            (valueChange)="setFilter($event)"
          />
          @if (shown().length === 0) {
            <generic-empty-state
              [title]="'theoretical.draftReview.filterEmpty' | t"
              [description]="'theoretical.draftReview.filterHint' | t"
            />
          } @else {
            <ul class="question-list">
              @for (question of shown(); track question.id) {
                <li>
                  <app-draft-question-card
                    [question]="question"
                    [editable]="current.status === 'IN_REVIEW'"
                    [busy]="busyIds().has(question.id)"
                    [highlighted]="highlightedIds().has(question.id)"
                    (action)="act(question, $event)"
                  />
                </li>
              }
            </ul>
          }
        </section>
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
      .review-page {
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

      .filter {
        max-width: 20rem;
      }

      .section-title {
        margin: 0;
        font-size: 1.125rem;
        color: var(--tpi-text);
      }

      .import-categories {
        display: grid;
        gap: 0.5rem;
      }

      .subsection-title {
        margin: 0;
        font-size: 1rem;
        color: var(--tpi-text);
      }

      .counts,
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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftReviewPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly t: TheoryTranslate = (key, params) => {
    this.i18n.lang();
    return this.i18n.t(key, params);
  };

  private readonly generator = inject(QuestionGeneratorService);
  private readonly importer = inject(QuestionImportService);
  private readonly categoryService = inject(ItemCategoryService);

  /** The cohort of the request, from the route. */
  readonly cohortId = input.required<string>();
  /** The generation request, from the route. */
  readonly requestId = input.required<string>();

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

  protected readonly filterOptions = computed<GenericSelectOption[]>(() => {
    const counts = this.draft()?.counts;
    const option = (value: DraftFilter, key: string, count: number): GenericSelectOption => ({
      value,
      label: `${this.t(`theoretical.draftReview.filters.${key}`)} (${count})`,
    });
    return [
      option('ALL', 'all', this.draft()?.questions.length ?? 0),
      option('PENDING', 'pending', counts?.pending ?? 0),
      option('APPROVED', 'approved', counts?.approved ?? 0),
      option('DISCARDED', 'discarded', counts?.discarded ?? 0),
    ];
  });

  protected readonly shown = computed(() =>
    filterQuestions(this.draft()?.questions ?? [], this.filter()),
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

  /** HU110: the professor's categories to choose from for the import. */
  protected readonly categories = computed((): readonly ItemCategory[] =>
    this.categoryService.categories.hasValue() ? this.categoryService.categories.value() : [],
  );

  /** HU110: the categories the imported questions go into; none by default. */
  protected readonly selectedCategoryIds = signal<number[]>([]);

  /** HU111: the bank of the course of the request, where the questions land. */
  protected readonly bankLink = computed(() => bankUrl(this.cohortId()));

  protected readonly importing = signal(false);
  protected readonly importedCount = signal(0);
  private readonly importResults = signal<ImportResult[] | null>(null);
  protected readonly importSummary = computed(() => {
    const results = this.importResults();
    return results ? summarizeImport(results) : null;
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
            : current.counts.approved,
      version: current.version,
      approved: current.counts.approved,
      discarded: current.counts.discarded,
    };
    return {
      kind,
      title: this.t(prefix + '.title', params),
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
    }
  }

  protected setFilter(value: string): void {
    this.filter.set(value as DraftFilter);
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
    const pending = this.approvablePending();
    if (pending.length === 0) {
      return;
    }
    this.working.set(true);
    this.actionError.set(null);
    from(pending)
      .pipe(
        concatMap(question =>
          this.generator.reviewQuestion(this.cohortId(), this.requestId(), question.id, 'APPROVED'),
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
          this.announcement.set(
            this.t('theoretical.draftReview.announcements.approvedCount', {
              count: pending.length,
            }),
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
    const categoryIds = this.selectedCategoryIds();
    if (questions.length === 0 || this.importing()) {
      return;
    }
    this.importing.set(true);
    this.importedCount.set(0);
    this.importResults.set(null);
    from(questions)
      .pipe(
        concatMap(question => {
          const request = toImportedItem(
            question,
            generationRequestId,
            courseCohortId,
            categoryIds,
          );
          const result: Observable<ImportResult> = request
            ? this.importer.importItem(request, courseCohortId).pipe(
                map(({ created, outsideCourse, categoriesApplied }): ImportResult => ({
                  position: question.position,
                  outcome: created ? 'created' : 'existing',
                  outsideCourse,
                  categoriesNotApplied: categoriesApplied === false,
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
        if (categoryIds.length > 0) {
          // The counts of the chosen categories changed.
          this.categoryService.reload();
        }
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
