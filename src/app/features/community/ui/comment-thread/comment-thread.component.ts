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
  GenericIcon,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MAX_COMMENT_LENGTH, PostComment } from '../../data-access/community.models';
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
    GenericButtonStyle,
    GenericCallout,
    GenericIcon,
    GenericTextarea,
    GenericTooltip,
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

  /** Emitted when the person asks to delete one of their comments. */
  readonly deleteRequested = output<PostComment>();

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

  constructor() {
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

  protected cancel(): void {
    if (this.submitting()) return;
    this.cancelled.emit();
  }

  private focusField(): void {
    this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }
}
