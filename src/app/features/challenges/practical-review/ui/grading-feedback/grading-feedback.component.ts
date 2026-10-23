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
  gradeText,
  hasFeedbackContent,
  hasUnpublishedDraft,
  rebaseWorkingCopy,
  sameCopy,
  workingCopyOf,
} from '../../data-access/grading-feedback.rules';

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
        <generic-callout tone="danger" density="compact" [title]="errorText(failure)" />
      }

      @if (editable()) {
        @if (!draft()) {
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

        @if (criteriaRows().length > 0) {
          <section aria-labelledby="grading-criteria-title" class="block">
            <h3 id="grading-criteria-title">
              {{ 'practicalReview.gradingFeedback.criteriaTitle' | t }}
            </h3>
            <dl class="criteria">
              @for (row of criteriaRows(); track row.criterionId) {
                <div>
                  <dt>{{ row.label }}</dt>
                  <dd class="preserve">{{ row.feedback }}</dd>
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

      @if (editable() && draft(); as current) {
        <generic-disclosure [title]="'practicalReview.gradingFeedback.editorTitle' | t">
          <div class="editor">
            <generic-textarea
              [label]="'practicalReview.gradingFeedback.summaryLabel' | t"
              [hint]="'practicalReview.gradingFeedback.summaryHint' | t"
              [value]="working().summary"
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
              <div class="composer-grid">
                <generic-select
                  [label]="'practicalReview.gradingFeedback.criterionField' | t"
                  [options]="criterionOptions()"
                  [value]="composer().criterionId"
                  [disabled]="busy()"
                  (valueChange)="changeComposer({ criterionId: $event })"
                />
                <generic-input
                  [label]="'practicalReview.gradingFeedback.pathField' | t"
                  [placeholder]="'practicalReview.gradingFeedback.pathPlaceholder' | t"
                  [value]="composer().path"
                  [disabled]="busy()"
                  [required]="true"
                  [error]="composerError('path')"
                  (valueChange)="changeComposer({ path: $event })"
                />
                <generic-input
                  type="number"
                  inputmode="numeric"
                  [label]="'practicalReview.gradingFeedback.startLine' | t"
                  [value]="composer().startLine"
                  [min]="1"
                  [disabled]="busy()"
                  [required]="true"
                  (valueChange)="changeComposer({ startLine: $event })"
                />
                <generic-input
                  type="number"
                  inputmode="numeric"
                  [label]="'practicalReview.gradingFeedback.endLine' | t"
                  [value]="composer().endLine"
                  [min]="1"
                  [disabled]="busy()"
                  [required]="true"
                  [error]="composerError('range')"
                  (valueChange)="changeComposer({ endLine: $event })"
                />
              </div>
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
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .heading h2 {
      margin: 0 0 0.25rem;
    }

    .heading p {
      margin: 0 0 0.5rem;
      color: var(--tpi-text-secondary);
    }

    .meta {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 0.75rem;
    }

    .muted,
    .position {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .block {
      margin-top: 1rem;
    }

    h3,
    h4 {
      margin: 0 0 0.4rem;
    }

    .preserve {
      white-space: pre-wrap;
      margin: 0;
    }

    .criteria {
      display: grid;
      gap: 0.75rem;
      margin: 0;
    }

    .criteria dt {
      font-weight: 600;
    }

    .criteria dd {
      margin: 0.15rem 0 0;
    }

    .comments {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .comments li {
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
      background: var(--tpi-surface-subtle);
    }

    .editor {
      display: grid;
      gap: 1rem;
      padding-top: 0.5rem;
    }

    .comment-editor {
      display: grid;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
    }

    .comment-editor.removed {
      opacity: 0.75;
      border-style: dashed;
    }

    .composer {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0.85rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
    }

    .composer legend {
      padding: 0 0.35rem;
      font-weight: 600;
    }

    .composer-grid {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) minmax(5rem, 1fr) minmax(5rem, 1fr);
      gap: 0.65rem;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 1rem;
    }

    @media (max-width: 48rem) {
      .composer-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingFeedbackComponent {
  private readonly i18n = inject(I18nPort);

  /** Published feedback and the caller's draft; a student always receives a null draft. */
  readonly view = input.required<GradingFeedbackView>();
  /** Public criteria of the attempt, to show and pick human-readable labels. */
  readonly criteria = input<readonly { criterionId: string; label: string }[]>([]);
  readonly editable = input(false);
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
  readonly grade = computed(() => gradeText(this.published(), this.i18n.locale()));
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

  readonly summaryText = computed(() => {
    const summary = this.source().summary.trim();
    return summary ? summary : null;
  });
  readonly criteriaRows = computed(() =>
    this.source().criteria.map(criterion => ({
      criterionId: criterion.criterionId,
      label: this.labelOf(criterion.criterionId),
      feedback: criterion.feedback,
    })),
  );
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
  readonly canSave = computed(
    () => this.editable() && !!this.draft() && this.dirty() && !this.busy(),
  );
  /** The backend refuses a draft without observations: at least one visible comment is needed. */
  readonly canPublish = computed(
    () => this.editable() && !!this.draft() && this.comments().length > 0 && !this.busy(),
  );

  readonly criterionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('practicalReview.gradingFeedback.noCriterion') },
      ...this.criteria().map(criterion => ({
        value: criterion.criterionId,
        label: criterion.label || criterion.criterionId,
      })),
    ];
  });

  labelOf(criterionId: string): string {
    const found = this.criteria().find(criterion => criterion.criterionId === criterionId);
    return found?.label ?? criterionId;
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

  composerError(field: 'path' | 'range' | 'body'): string {
    const composer = this.composer();
    if (field === 'path' && !composer.path.trim() && this.composerTouched()) {
      return this.i18n.t('practicalReview.gradingFeedback.errors.pathRequired');
    }
    if (field === 'body' && !composer.body.trim() && this.composerTouched()) {
      return this.i18n.t('practicalReview.gradingFeedback.errors.bodyRequired');
    }
    if (field === 'range') {
      const start = Number(composer.startLine);
      const end = Number(composer.endLine);
      if (this.composerTouched() && (!Number.isInteger(start) || start < 1)) {
        return this.i18n.t('practicalReview.gradingFeedback.errors.startLine');
      }
      if (this.composerTouched() && (!Number.isInteger(end) || end < start)) {
        return this.i18n.t('practicalReview.gradingFeedback.errors.endLine');
      }
    }
    return '';
  }

  canAddComment(): boolean {
    const composer = this.composer();
    const start = Number(composer.startLine);
    const end = Number(composer.endLine);
    return (
      !!composer.path.trim() &&
      !!composer.body.trim() &&
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 1 &&
      end >= start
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
    return Number.isNaN(parsed.getTime())
      ? null
      : new Intl.DateTimeFormat(this.i18n.locale(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(parsed);
  }
}
