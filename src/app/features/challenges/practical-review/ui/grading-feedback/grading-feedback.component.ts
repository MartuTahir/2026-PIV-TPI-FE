import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  type GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  GradingFeedback,
  GradingFeedbackCommentInput,
  GradingFeedbackDraft,
  GradingFeedbackEdit,
  GradingFeedbackView,
  ReviewError,
} from '../../data-access/code-review.models';
import {
  GradingFeedbackWorkingCopy,
  commentPosition,
  editHasChanges,
  editOf,
  hasBlankText,
  gradeText,
  hasFeedbackContent,
  hasUnpublishedDraft,
  isFixedPlanSummary,
  rebaseWorkingCopy,
  sameCopy,
  workingCopyOf,
} from '../../data-access/grading-feedback.rules';
import { feedbackLanguageNote, nonBlank } from '../../data-access/feedback-language';

/** What the editor asks the page to do: save the texts and, optionally, publish right after. */
export interface GradingFeedbackSave {
  readonly edit: GradingFeedbackEdit;
  readonly publish: boolean;
}

/** The observation being written, before the backend validates its range. */
interface CommentComposer {
  readonly criterionId: string;
  readonly path: string;
  readonly startLine: string;
  readonly endLine: string;
  readonly body: string;
}

const EMPTY_COMPOSER: CommentComposer = {
  criterionId: '',
  path: '',
  startLine: '',
  endLine: '',
  body: '',
};

/** The composer and whether it waits for the backend to store what it sent. */
interface ComposerState {
  readonly composer: CommentComposer;
  readonly touched: boolean;
  /** Comment ids of the draft when the observation was sent; null while nothing is in flight. */
  readonly sentBefore: readonly string[] | null;
}

const IDLE_COMPOSER: ComposerState = { composer: EMPTY_COMPOSER, touched: false, sentBefore: null };

/** The server copy the editor follows: its identity and its content. */
interface ServerCopy {
  readonly key: string;
  readonly copy: GradingFeedbackDraft | GradingFeedback | null;
}

/**
 * Stable automatic feedback of an attempt (Tema 05).
 *
 * Read only for a student: the latest publication, its grade, its summary, the explanations by
 * criterion and the observations with file and line. Editable for the assigned teacher: opens the
 * private working copy, edits the texts, adds or removes observations, publishes and discards. The
 * student never receives a draft, and a draft never changes what the student sees until published.
 */
@Component({
  selector: 'app-grading-feedback',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <section class="grading-feedback" [attr.aria-busy]="busy()">
      <header class="heading">
        <h2>{{ 'practicalReview.gradingFeedback.title' | t }}</h2>
        <p class="muted">{{ 'practicalReview.gradingFeedback.scope' | t }}</p>
        @if (published(); as current) {
          <div class="meta">
            @if (grade(); as value) {
              <generic-badge tone="primary" size="sm">
                {{ 'practicalReview.gradingFeedback.grade' | t: { grade: value } }}
              </generic-badge>
            }
            @if (current.teacherModified) {
              <generic-badge tone="gold" size="sm">
                {{ 'practicalReview.gradingFeedback.teacherModified' | t }}
              </generic-badge>
            }
            @if (publishedAt(); as when) {
              <span class="muted">
                {{ 'practicalReview.gradingFeedback.publishedAt' | t: { date: when } }}
              </span>
            }
          </div>
        }
      </header>

      @if (error(); as failure) {
        @if (failure.action !== 'feedbackComment') {
          <generic-callout tone="danger" density="compact" [title]="errorText(failure)" />
        }
      }

      @if (editable()) {
        @if (!draft()) {
          @if (showOpenDraftPrompt()) {
            <generic-callout
              tone="info"
              density="compact"
              [title]="'practicalReview.gradingFeedback.openDraftHint' | t"
            >
              <generic-button
                action
                variant="secondary"
                size="sm"
                [disabled]="busy()"
                (click)="openDraft.emit()"
              >
                {{ 'practicalReview.gradingFeedback.openDraft' | t }}
              </generic-button>
            </generic-callout>
          }
        } @else {
          @if (draftPending()) {
            <generic-callout tone="warning" density="compact">
              {{ 'practicalReview.gradingFeedback.draftNotice' | t }}
            </generic-callout>
          }
          <div class="meta">
            <generic-badge tone="neutral" appearance="outline" size="sm">
              {{ 'practicalReview.gradingFeedback.draftBadge' | t }}
            </generic-badge>
          </div>
        }
      }

      @if (editable() && draft()) {
        @if (!busy() && comments().length === 0) {
          <generic-callout tone="warning" density="compact">
            {{ 'practicalReview.gradingFeedback.publishNeedsComment' | t }}
          </generic-callout>
        }
        @if (!busy() && blankText()) {
          <generic-callout tone="warning" density="compact">
            {{ 'practicalReview.gradingFeedback.publishNeedsText' | t }}
          </generic-callout>
        }
        <footer class="actions">
          <generic-button variant="ghost" [disabled]="busy()" (click)="discardOpen.set(true)">
            {{ 'practicalReview.gradingFeedback.discard' | t }}
          </generic-button>
          <generic-button variant="secondary" [disabled]="!canSave()" (click)="requestSave(false)">
            {{ 'practicalReview.gradingFeedback.save' | t }}
          </generic-button>
          <generic-button variant="primary" [disabled]="!canPublish()" (click)="requestSave(true)">
            {{ 'practicalReview.gradingFeedback.publish' | t }}
          </generic-button>
        </footer>
      }

      @if (!hasAny()) {
        <generic-empty-state
          [title]="'practicalReview.gradingFeedback.emptyTitle' | t"
          [description]="'practicalReview.gradingFeedback.emptyBody' | t"
        />
      } @else {
        @if (summaryText(); as summary) {
          <section aria-labelledby="grading-summary-title" class="block">
            <h3 id="grading-summary-title">
              {{ 'practicalReview.gradingFeedback.summaryTitle' | t }}
            </h3>
            <p class="preserve">{{ summary }}</p>
          </section>
        }

        @if (showCriteria() && criteriaRows().length > 0) {
          <section aria-labelledby="grading-criteria-title" class="block">
            <h3 id="grading-criteria-title">
              {{ 'practicalReview.gradingFeedback.criteriaTitle' | t }}
            </h3>
            <dl class="criteria">
              @for (row of criteriaRows(); track row.criterionId) {
                <div class="criterion-item">
                  <dt>{{ row.label }}</dt>
                  @if (row.description; as description) {
                    <dd class="criterion-section">
                      <span class="criterion-section-title">
                        {{ 'practicalReview.resultBreakdown.whatIsEvaluated' | t }}
                      </span>
                      <p class="preserve">{{ description }}</p>
                    </dd>
                  }
                  <dd class="criterion-feedback">
                    <p class="preserve">{{ row.feedback }}</p>
                    @if (row.languageNote; as langNote) {
                      <p class="muted language-note">{{ langNote }}</p>
                    }
                  </dd>
                  @if (row.strengths.length > 0) {
                    <dd class="criterion-section criterion-strengths">
                      <span class="criterion-section-title">
                        {{ 'practicalReview.criterion.strengths' | t }}
                      </span>
                      <ul class="criterion-points">
                        @for (point of row.strengths; track $index) {
                          <li class="preserve">{{ point }}</li>
                        }
                      </ul>
                    </dd>
                  }
                  @if (row.improvements.length > 0) {
                    <dd class="criterion-section criterion-improvements">
                      <span class="criterion-section-title">
                        {{ 'practicalReview.criterion.improvements' | t }}
                      </span>
                      <ul class="criterion-points">
                        @for (point of row.improvements; track $index) {
                          <li class="preserve">{{ point }}</li>
                        }
                      </ul>
                    </dd>
                  }
                  @if (row.scoringGuidance; as guidance) {
                    <dd class="criterion-section">
                      <span class="criterion-section-title">
                        {{ 'practicalReview.resultBreakdown.howToScoreMore' | t }}
                      </span>
                      <p class="preserve">{{ guidance }}</p>
                    </dd>
                  }
                </div>
              }
            </dl>
          </section>
        }

        @if (comments().length > 0) {
          <section aria-labelledby="grading-comments-title" class="block">
            <h3 id="grading-comments-title">
              {{ 'practicalReview.gradingFeedback.commentsTitle' | t }}
            </h3>
            <ul class="comments">
              @for (comment of comments(); track comment.commentId) {
                <li>
                  <p class="position">{{ positionOf(comment) }}</p>
                  <p class="preserve">{{ comment.body }}</p>
                </li>
              }
            </ul>
          </section>
        }
      }

      @if (aiNotes(); as notes) {
        <section aria-labelledby="grading-ai-notes-title" class="block">
          <h3 id="grading-ai-notes-title">{{ 'practicalReview.aiNotes' | t }}</h3>
          <p class="preserve">{{ notes }}</p>
        </section>
      }

      @if (editable() && draft(); as current) {
        <generic-disclosure [title]="'practicalReview.gradingFeedback.editorTitle' | t">
          <div class="editor">
            <generic-textarea
              [label]="'practicalReview.gradingFeedback.summaryLabel' | t"
              [hint]="'practicalReview.gradingFeedback.summaryHint' | t"
              [value]="working().summary"
              [error]="
                working().summary.trim() ? '' : ('practicalReview.gradingFeedback.requiredText' | t)
              "
              [rows]="3"
              [disabled]="busy()"
              (valueChange)="changeSummary($event)"
            />

            @for (criterion of working().criteria; track criterion.criterionId) {
              <generic-textarea
                [label]="labelOf(criterion.criterionId)"
                [value]="criterion.feedback"
                [rows]="3"
                [disabled]="busy()"
                (valueChange)="changeCriterion(criterion.criterionId, $event)"
              />
            }

            @if (current.content.comments.length > 0) {
              <h4>{{ 'practicalReview.gradingFeedback.commentsTitle' | t }}</h4>
              @for (comment of current.content.comments; track comment.commentId) {
                <div class="comment-editor" [class.removed]="isRemoved(comment.commentId)">
                  <p class="position">{{ positionOf(comment) }}</p>
                  @if (isRemoved(comment.commentId)) {
                    <p class="muted">{{ 'practicalReview.gradingFeedback.willRemove' | t }}</p>
                    <generic-button
                      variant="quiet"
                      size="sm"
                      [disabled]="busy()"
                      (click)="undoRemove(comment.commentId)"
                    >
                      {{ 'practicalReview.gradingFeedback.undoRemove' | t }}
                    </generic-button>
                  } @else {
                    <generic-textarea
                      [label]="'practicalReview.gradingFeedback.commentBodyLabel' | t"
                      [value]="bodyOf(comment.commentId, comment.body)"
                      [rows]="2"
                      [disabled]="busy()"
                      (valueChange)="changeCommentBody(comment.commentId, $event)"
                    />
                    <generic-button
                      variant="quiet"
                      size="sm"
                      [disabled]="busy()"
                      (click)="markRemoved(comment.commentId)"
                    >
                      {{ 'practicalReview.gradingFeedback.removeComment' | t }}
                    </generic-button>
                  }
                </div>
              }
            }

            <fieldset class="composer">
              <legend>{{ 'practicalReview.gradingFeedback.addCommentTitle' | t }}</legend>
              <p class="muted">{{ 'practicalReview.gradingFeedback.addCommentHint' | t }}</p>
              @if (error(); as failure) {
                @if (failure.action === 'feedbackComment') {
                  <generic-callout tone="danger" density="compact" [title]="errorText(failure)" />
                }
              }
              @if (filesLoading()) {
                <p role="status">{{ 'practicalReview.gradingFeedback.filesLoading' | t }}</p>
              } @else if (filesFailed()) {
                <generic-callout tone="danger">
                  {{ 'practicalReview.gradingFeedback.filesFailed' | t }}
                  <generic-button variant="secondary" size="sm" (click)="retryFiles.emit()">
                    {{ 'practicalReview.gradingFeedback.retryFiles' | t }}
                  </generic-button>
                </generic-callout>
              } @else if (files().length === 0) {
                <p>{{ 'practicalReview.gradingFeedback.filesEmpty' | t }}</p>
              }
              <div class="composer-grid">
                <generic-select
                  [label]="'practicalReview.gradingFeedback.criterionField' | t"
                  [options]="criterionOptions()"
                  [value]="composer().criterionId"
                  [disabled]="busy()"
                  (valueChange)="changeComposer({ criterionId: $event })"
                />
                <generic-select
                  [label]="'practicalReview.gradingFeedback.pathField' | t"
                  [options]="fileOptions()"
                  [value]="composer().path"
                  [disabled]="busy() || filesLoading() || filesFailed()"
                  (valueChange)="changeFile($event)"
                />
                <generic-input
                  type="number"
                  [stepper]="false"
                  inputmode="numeric"
                  [label]="'practicalReview.gradingFeedback.startLine' | t"
                  [value]="composer().startLine"
                  [min]="1"
                  [max]="selectedLineCount() ?? undefined"
                  [disabled]="busy() || !selectedLineCount()"
                  [required]="true"
                  [error]="composerError('start')"
                  (valueChange)="changeStartLine($event)"
                />
                <generic-input
                  type="number"
                  [stepper]="false"
                  inputmode="numeric"
                  [label]="'practicalReview.gradingFeedback.endLine' | t"
                  [value]="composer().endLine"
                  [min]="minimumEndLine()"
                  [max]="selectedLineCount() ?? undefined"
                  [disabled]="busy() || !selectedLineCount()"
                  [required]="true"
                  [error]="composerError('range')"
                  (valueChange)="changeComposer({ endLine: $event })"
                />
              </div>
              @if (selectedLineCount(); as count) {
                <p class="muted">
                  {{ 'practicalReview.gradingFeedback.fileLineCount' | t: { count } }}
                </p>
              } @else if (selectedLineCount() === 0) {
                <p>{{ 'practicalReview.gradingFeedback.fileEmpty' | t }}</p>
              }
              <generic-textarea
                [label]="'practicalReview.gradingFeedback.commentBodyLabel' | t"
                [value]="composer().body"
                [rows]="2"
                [disabled]="busy()"
                [required]="true"
                [error]="composerError('body')"
                (valueChange)="changeComposer({ body: $event })"
              />
              <generic-button
                variant="secondary"
                size="sm"
                [disabled]="!canAddComment() || busy()"
                (click)="submitComment()"
              >
                {{ 'practicalReview.gradingFeedback.addComment' | t }}
              </generic-button>
            </fieldset>
          </div>
        </generic-disclosure>
      }

      <generic-confirm-modal
        destructive
        [open]="discardOpen()"
        [title]="'practicalReview.gradingFeedback.discardTitle' | t"
        [message]="'practicalReview.gradingFeedback.discardBody' | t"
        [confirmLabel]="'practicalReview.gradingFeedback.discard' | t"
        [cancelLabel]="'practicalReview.gradingFeedback.cancel' | t"
        (confirmed)="confirmDiscard()"
        (cancelled)="discardOpen.set(false)"
      />
    </section>
  `,
  styleUrl: './grading-feedback.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingFeedbackComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

  /** Published feedback and the caller's draft; a student always receives a null draft. */
  readonly view = input.required<GradingFeedbackView>();
  /** Public criteria of the attempt, to show and pick human-readable labels. */
  readonly criteria = input<
    readonly { criterionId: string; label: string; description?: string | null }[]
  >([]);
  readonly files = input<readonly { path: string; content: string }[]>([]);
  readonly filesLoading = input(false);
  readonly filesFailed = input(false);
  readonly retryFiles = output<void>();
  readonly fileOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('practicalReview.gradingFeedback.selectFile') },
      ...this.files().map(file => ({ value: file.path, label: file.path })),
    ];
  });
  readonly editable = input(false);
  /** Teachers only: the private notes of the AI. A student view never turns this on. */
  readonly showAiNotes = input(false);
  /**
   * Whether the explanation of each criterion is listed here. The page turns it off when the
   * result table above already carries them, so they are not read twice.
   */
  readonly showCriteria = input(true);
  /** Whether to show the prompt to open a draft when none is open yet. */
  readonly showOpenDraftPrompt = input(true);
  readonly busy = input(false);
  readonly error = input<ReviewError | null>(null);

  readonly openDraft = output<void>();
  readonly saveDraft = output<GradingFeedbackSave>();
  readonly addComment = output<GradingFeedbackCommentInput>();
  readonly discardDraft = output<void>();

  readonly discardOpen = signal(false);

  readonly published = computed(() => this.view().published ?? null);
  readonly draft = computed(() => this.view().draft ?? null);
  readonly publishedAt = computed(() => this.formatDate(this.published()?.publishedAt));
  readonly grade = computed(() =>
    gradeText(this.published(), value => this.regional.number(value, '1.0-2')),
  );
  readonly draftPending = computed(() => hasUnpublishedDraft(this.view()));

  /**
   * The server copy the editor follows. `key` changes when the draft is opened, discarded or
   * published; within one key, a new content (an added observation, a saved edit) is a new copy,
   * while a reload that answers the same content is not.
   */
  private readonly serverCopy = computed<ServerCopy>(
    () => {
      const draft = this.draft();
      return {
        key: draft ? `${draft.feedbackId ?? 'new'}:${draft.baseRevision ?? 0}` : 'published',
        copy: draft ?? this.published(),
      };
    },
    { equal: (left, right) => left.key === right.key && sameCopy(left.copy, right.copy) },
  );
  /** Local copy of the editable texts; a newer copy of the same draft keeps the unsaved ones. */
  readonly working = linkedSignal<ServerCopy, GradingFeedbackWorkingCopy>({
    source: this.serverCopy,
    computation: (next, previous) =>
      previous?.source.key === next.key
        ? rebaseWorkingCopy(
            workingCopyOf(next.copy),
            previous.value,
            workingCopyOf(previous.source.copy),
          )
        : workingCopyOf(next.copy),
  });
  /** Comments the teacher removed locally, until a save drops them from the server copy. */
  readonly removed = linkedSignal<ServerCopy, readonly string[]>({
    source: this.serverCopy,
    computation: (next, previous) =>
      previous?.source.key === next.key
        ? previous.value.filter(id =>
            next.copy?.content.comments.some(comment => comment.commentId === id),
          )
        : [],
  });
  /**
   * The observation being written. It is cleared only once the server copy carries a comment that
   * was not there when it was sent, so a rejected range keeps the text for the teacher to fix.
   */
  private readonly composerState = linkedSignal<ServerCopy, ComposerState>({
    source: this.serverCopy,
    computation: (next, previous) => {
      const state = previous?.value ?? IDLE_COMPOSER;
      const sentBefore = state.sentBefore;
      const accepted =
        !!sentBefore &&
        (next.copy?.content.comments ?? []).some(
          comment => !sentBefore.includes(comment.commentId),
        );
      return accepted ? IDLE_COMPOSER : state;
    },
  });
  readonly composer = computed(() => this.composerState().composer);
  /** Set on the first submit attempt, so empty messages do not appear while writing. */
  private readonly composerTouched = computed(() => this.composerState().touched);

  /** Whether the source is the draft (editing) or the publication (read). */
  private readonly source = computed(() =>
    this.draft() ? this.working() : workingCopyOf(this.published()),
  );

  /** Private notes of the AI, only when the page asked for them (teacher mode). */
  readonly aiNotes = computed(() => (this.showAiNotes() ? nonBlank(this.view().aiNotes) : null));
  readonly summaryText = computed(() => {
    const summary = this.source().summary.trim();
    return summary && !isFixedPlanSummary(summary) ? summary : null;
  });
  readonly criteriaRows = computed(() => {
    const langNote = feedbackLanguageNote(this.i18n, this.source().language);
    return this.source().criteria.map(criterion => ({
      criterionId: criterion.criterionId,
      label: this.labelOf(criterion.criterionId),
      description: this.descriptionOf(criterion.criterionId),
      feedback: criterion.feedback,
      scoringGuidance: nonBlank(criterion.scoringGuidance),
      strengths: (criterion.strengths ?? []).filter(point => point.trim() !== ''),
      improvements: (criterion.improvements ?? []).filter(point => point.trim() !== ''),
      languageNote: langNote,
    }));
  });
  readonly comments = computed(() =>
    this.source().comments.filter(comment => !this.removed().includes(comment.commentId)),
  );
  readonly hasAny = computed(
    () =>
      !!this.summaryText() ||
      this.criteriaRows().length > 0 ||
      this.comments().length > 0 ||
      hasFeedbackContent(this.published()?.content),
  );

  readonly dirty = computed(() => {
    const draft = this.draft();
    return !!draft && editHasChanges(editOf(this.working(), draft, this.removed()));
  });
  /** A text the backend requires is blank: nothing can be saved or published until it is filled. */
  readonly blankText = computed(() => hasBlankText(this.working(), this.removed()));
  readonly canSave = computed(
    () => this.editable() && !!this.draft() && this.dirty() && !this.blankText() && !this.busy(),
  );
  /** The backend refuses a draft without observations: at least one visible comment is needed. */
  readonly canPublish = computed(
    () =>
      this.editable() &&
      !!this.draft() &&
      this.comments().length > 0 &&
      !this.blankText() &&
      !this.busy(),
  );

  readonly criterionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const ids = this.draft()?.content.criteria.map(criterion => criterion.criterionId) ?? [];
    return [
      { value: '', label: this.i18n.t('practicalReview.gradingFeedback.noCriterion') },
      ...ids.map(id => ({
        value: id,
        label: this.labelOf(id),
      })),
    ];
  });

  labelOf(criterionId: string): string {
    const found = this.criteria().find(criterion => criterion.criterionId === criterionId);
    return found?.label ?? criterionId;
  }

  private descriptionOf(criterionId: string): string | null {
    const found = this.criteria().find(criterion => criterion.criterionId === criterionId);
    return nonBlank(found?.description);
  }

  positionOf(comment: { path: string; startLine: number; endLine: number }): string {
    return commentPosition(comment);
  }

  bodyOf(commentId: string, stored: string): string {
    return this.working().comments.find(comment => comment.commentId === commentId)?.body ?? stored;
  }

  isRemoved(commentId: string): boolean {
    return this.removed().includes(commentId);
  }

  changeSummary(summary: string): void {
    this.working.set({ ...this.working(), summary });
  }

  changeCriterion(criterionId: string, feedback: string): void {
    this.working.set({
      ...this.working(),
      criteria: this.working().criteria.map(criterion =>
        criterion.criterionId === criterionId ? { ...criterion, feedback } : criterion,
      ),
    });
  }

  changeCommentBody(commentId: string, body: string): void {
    this.working.set({
      ...this.working(),
      comments: this.working().comments.map(comment =>
        comment.commentId === commentId ? { ...comment, body } : comment,
      ),
    });
  }

  markRemoved(commentId: string): void {
    if (this.removed().includes(commentId)) return;
    this.removed.set([...this.removed(), commentId]);
  }

  undoRemove(commentId: string): void {
    this.removed.set(this.removed().filter(id => id !== commentId));
  }

  changeComposer(change: Partial<CommentComposer>): void {
    const state = this.composerState();
    this.composerState.set({ ...state, composer: { ...state.composer, ...change } });
  }

  readonly selectedLineCount = computed(() => {
    const file = this.files().find(item => item.path === this.composer().path);
    if (!file) return null;
    const lines = file.content.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    return lines.length;
  });

  changeFile(path: string): void {
    if (path === this.composer().path) return;
    this.changeComposer({ path, startLine: '', endLine: '' });
  }

  readonly minimumEndLine = computed(() => {
    const start = Number(this.composer().startLine);
    return Number.isInteger(start) && start > 0 ? start : 1;
  });

  changeStartLine(startLine: string): void {
    const start = Number(startLine);
    const end = Number(this.composer().endLine);
    const valid = Number.isInteger(start) && start > 0;
    this.changeComposer({
      startLine,
      ...(valid && (!Number.isInteger(end) || end < start) ? { endLine: startLine } : {}),
    });
  }

  composerError(field: 'path' | 'start' | 'range' | 'body'): string {
    const composer = this.composer();
    if (field === 'path' && !composer.path.trim() && this.composerTouched()) {
      return this.i18n.t('practicalReview.gradingFeedback.errors.pathRequired');
    }
    if (field === 'body' && !composer.body.trim() && this.composerTouched()) {
      return this.i18n.t('practicalReview.gradingFeedback.errors.bodyRequired');
    }
    if (field === 'start' || field === 'range') {
      const start = Number(composer.startLine);
      const end = Number(composer.endLine);
      const limit = this.selectedLineCount();
      if (
        field === 'start' &&
        (this.composerTouched() || !!composer.startLine) &&
        (!Number.isInteger(start) || start < 1)
      ) {
        return this.i18n.t('practicalReview.gradingFeedback.errors.startLine');
      }
      const value = field === 'start' ? start : end;
      const text = field === 'start' ? composer.startLine : composer.endLine;
      if (text && limit !== null && value > limit) {
        return this.i18n.t('practicalReview.gradingFeedback.errors.lineLimit', { count: limit });
      }
      if (
        field === 'range' &&
        (this.composerTouched() || !!composer.endLine) &&
        (!Number.isInteger(end) || end < start)
      ) {
        return this.i18n.t('practicalReview.gradingFeedback.errors.endLine');
      }
    }
    return '';
  }

  canAddComment(): boolean {
    const composer = this.composer();
    const start = Number(composer.startLine);
    const end = Number(composer.endLine);
    const limit = this.selectedLineCount();
    return (
      this.files().some(file => file.path === composer.path) &&
      !!composer.body.trim() &&
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 1 &&
      end >= start &&
      limit !== null &&
      end <= limit
    );
  }

  submitComment(): void {
    const composer = this.composer();
    if (!this.canAddComment() || this.busy()) {
      this.composerState.set({ ...this.composerState(), touched: true });
      return;
    }
    // Kept until the backend answers with the new comment (see `composerState`).
    this.composerState.set({
      composer,
      touched: true,
      sentBefore: (this.serverCopy().copy?.content.comments ?? []).map(item => item.commentId),
    });
    this.addComment.emit({
      criterionId: composer.criterionId ? composer.criterionId : null,
      path: composer.path.trim(),
      startLine: Number(composer.startLine),
      endLine: Number(composer.endLine),
      body: composer.body.trim(),
    });
  }

  requestSave(publish: boolean): void {
    const draft = this.draft();
    if (!draft) return;
    if (publish && !this.canPublish()) return;
    if (!publish && !this.canSave()) return;
    this.saveDraft.emit({ edit: editOf(this.working(), draft, this.removed()), publish });
  }

  confirmDiscard(): void {
    this.discardOpen.set(false);
    this.discardDraft.emit();
  }

  errorText(error: ReviewError): string {
    if (error.kind === 'conflict') {
      if (error.action === 'feedbackComment') {
        return this.i18n.t('practicalReview.gradingFeedback.errors.conflictComment');
      }
      return this.i18n.t(
        error.action === 'feedbackPublish' || error.action === 'publish'
          ? 'practicalReview.gradingFeedback.errors.conflictPublish'
          : 'practicalReview.gradingFeedback.errors.conflictSave',
      );
    }
    return this.i18n.t(`practicalReview.gradingFeedback.errors.${error.kind}`);
  }

  private formatDate(value: string | null | undefined): string | null {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : this.regional.dateTime(parsed);
  }
}
