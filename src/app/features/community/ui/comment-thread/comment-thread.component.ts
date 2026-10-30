import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericIcon,
  GenericIconButton,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  MAX_COMMENT_LENGTH,
  PostAttachment,
  PostComment,
} from '../../data-access/community.models';
import { PostAttachmentsComponent } from '../post-attachments/post-attachments.component';
import { CommunityAuthorComponent } from '../community-author/community-author.component';
import { RelativeTimePipe } from '../relative-time.pipe';

/**
 * Pure presentational comment block of a question or an answer: the compact list of its
 * comments plus, when the host opens it, a plain-text composer with a counter.
 *
 * The host owns the requests: this component only validates the text (errors are recomputed
 * from the current value once a first submit was attempted) and reports what the person did.
 */
@Component({
  selector: 'app-comment-thread',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TPipe,
    CommunityAuthorComponent,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericIcon,
    GenericIconButton,
    GenericTextarea,
    GenericTooltip,
    PostAttachmentsComponent,
    RelativeTimePipe,
  ],
  templateUrl: './comment-thread.component.html',
  styleUrl: './comment-thread.component.css',
})
export class CommentThreadComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Comments of the question or the answer, oldest first. */
  readonly comments = input.required<readonly PostComment[]>();

  /** Signed-in user, the only one who can delete a comment. */
  readonly currentUserId = input('');

  /** Whether deleting is allowed at all (false while the community is read only). */
  readonly canDelete = input(false, { transform: booleanAttribute });
  readonly isReadOnly = input(false, { transform: booleanAttribute });
  readonly isLocked = input(false, { transform: booleanAttribute });

  /** Whether the composer is shown. */
  readonly composerOpen = input(false, { transform: booleanAttribute });

  /** Whether the host is sending the comment. */
  readonly submitting = input(false, { transform: booleanAttribute });

  /** Translation key of the failure the host got from the backend, or an empty string. */
  readonly submitError = input('');

  /** Emitted with the trimmed text of a valid comment. */
  readonly submitted = output<string>();

  /** Emitted when the person gives up writing. */
  readonly cancelled = output<void>();

  /** ID of the comment whose delete confirmation modal is open, or an empty string. */
  readonly confirmingCommentId = input('');

  /** Whether the host is deleting the comment under confirmation. */
  readonly deleting = input(false, { transform: booleanAttribute });

  /** Failure of the last delete attempt, already translated, shown in the confirm modal. */
  readonly deleteFailure = input<{ commentId: string; message: string } | null>(null);

  /** Emitted when the person asks to delete one of their comments (opens the confirmation). */
  readonly deleteRequested = output<PostComment>();

  /** Emitted when the person confirms the deletion of a comment. */
  readonly deleteConfirmed = output<PostComment>();

  /** Emitted when the person dismisses the confirmation without deleting. */
  readonly deleteCancelled = output<PostComment>();
  readonly downloadAttachmentRequested = output<PostAttachment>();
  readonly deleteAttachmentRequested = output<PostAttachment>();

  protected readonly maxLength = MAX_COMMENT_LENGTH;

  /** Text of the field, bound two-way to the kit textarea. */
  protected readonly draft = signal('');

  /** Whether a submit was attempted since the composer opened. */
  private readonly attempted = signal(false);

  /** Translation key of what is wrong with the current text, or an empty string. */
  private readonly issueKey = computed(() =>
    this.draft().trim() ? '' : 'community.thread.comments.errors.required',
  );

  /** Error shown under the field: only after the first submit, then always up to date. */
  protected readonly errorKey = computed(() => (this.attempted() ? this.issueKey() : ''));

  /** Non-deleted comments visible in the thread. */
  protected readonly visibleComments = computed(() =>
    this.comments().filter(comment => !comment.isDeleted),
  );

  /** Comment being confirmed when it belongs to this thread, or null. */
  protected readonly confirmingComment = computed<PostComment | null>(() => {
    const id = this.confirmingCommentId();
    if (!id) return null;
    return this.comments().find(comment => comment.id === id) ?? null;
  });

  /** Error message for the active confirmation when the failure belongs to this comment. */
  protected readonly activeDeleteFailure = computed<string | null>(() => {
    const target = this.confirmingComment();
    const failure = this.deleteFailure();
    if (!target || failure?.commentId !== target.id) return null;
    return failure.message;
  });

  constructor() {
    let previousConfirming = '';
    effect(() => {
      const current = this.confirmingComment()?.id ?? '';
      const before = previousConfirming;
      previousConfirming = current;
      if (!current && before) {
        // No-op when the comment was deleted: the host then moves the focus on its own
        afterNextRender(() => this.focusInComment(before, '.comment-delete'), {
          injector: this.injector,
        });
      }
    });

    effect(() => {
      if (!this.composerOpen()) return;
      untracked(() => {
        this.draft.set('');
        this.attempted.set(false);
      });
      afterNextRender(() => this.focusField(), { injector: this.injector });
    });
  }

  /** Whether the viewer can delete this comment. */
  protected canDeleteComment(comment: PostComment): boolean {
    return (
      this.canDelete() &&
      !comment.isDeleted &&
      comment.contentText !== null &&
      comment.authorUserId === this.currentUserId()
    );
  }

  protected submit(): void {
    if (this.submitting()) return;
    this.attempted.set(true);
    if (this.issueKey()) {
      this.focusField();
      return;
    }
    this.submitted.emit(this.draft().trim());
  }

  protected confirmDelete(): void {
    const comment = this.confirmingComment();
    if (!comment || this.deleting()) return;
    this.deleteConfirmed.emit(comment);
  }

  protected cancelDelete(): void {
    const comment = this.confirmingComment();
    if (!comment || this.deleting()) return;
    this.deleteCancelled.emit(comment);
  }

  protected cancel(): void {
    if (this.submitting()) return;
    this.cancelled.emit();
  }

  private focusInComment(commentId: string, selector: string): void {
    this.host.nativeElement
      .querySelector<HTMLElement>(`#comment-${commentId} ${selector}`)
      ?.focus();
  }

  private focusField(): void {
    this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }
}
