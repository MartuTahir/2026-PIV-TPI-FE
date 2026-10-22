import { DOCUMENT, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  GenericAvatar,
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSkeleton,
  GenericSpinner,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  PostAttachment,
  PostDetail,
  PostStatus,
  ThreadAnswer,
  UserVote,
  VoteValue,
  getAttachmentDisplayName,
  isImageAttachment,
} from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { COMMUNITY_HELP_TOPICS } from '../../help-topics';
import { PostAttachmentsComponent } from '../../ui/post-attachments/post-attachments.component';
import { RelativeTimePipe } from '../../ui/relative-time.pipe';
import { VoteButtonsComponent } from '../../ui/vote-buttons/vote-buttons.component';

/**
 * Container page displaying a complete community question thread,
 * its answers with accepted solution marking, and an answer submission form.
 */
@Component({
  selector: 'app-thread-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    TPipe,
    GenericAvatar,
    GenericBadge,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericIcon,
    GenericSkeleton,
    GenericSpinner,
    GenericTextarea,
    GenericTooltip,
    HelpHintComponent,
    PostAttachmentsComponent,
    RelativeTimePipe,
    VoteButtonsComponent,
  ],
  templateUrl: './thread-page.component.html',
  styleUrl: './thread-page.component.css',
})
export class ThreadPageComponent implements OnInit {
  readonly store = inject(CommunityStore);
  private readonly communityService = inject(CommunityService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly helpTopics = COMMUNITY_HELP_TOPICS;

  /** Active thread detail. */
  readonly post = signal<PostDetail | null>(null);

  /** Ordered list of answers for the thread. */
  readonly answers = signal<ThreadAnswer[]>([]);

  /** Map of preview URLs for attachments, keeping view-state out of the domain model. */
  readonly attachmentUrls = signal<Map<string, string>>(new Map());

  /** Loading state flag for initial thread load. */
  readonly isLoading = signal(true);

  /** Loading state flag for pagination. */
  readonly isLoadingMore = signal(false);

  /** Submitting state flag for answer form. */
  readonly isSubmitting = signal(false);

  /** Error state flag. */
  readonly hasError = signal(false);

  /** Double-click guard for accepting an answer. */
  readonly isAcceptingAnswer = signal(false);

  /** Bound value for the new answer textarea. Backed by a signal for zoneless support. */
  readonly answerText = signal('');

  /** Validation error for the new answer textarea. */
  readonly answerError = signal('');

  /** Tracks in-flight vote on the main post. */
  readonly isVotingPost = signal(false);

  /** Tracks in-flight votes on answers by their ID. */
  readonly votingAnswerIds = signal<Set<string>>(new Set());

  /** Double-click guard for validating the main post. */
  readonly isValidatingPost = signal(false);

  /** Tracks in-flight validations on answers by their ID. */
  readonly validatingAnswerIds = signal<Set<string>>(new Set());

  /** Whether the user has permission to validate content officially in this cohort. */
  readonly canValidateOfficially = computed(() => {
    const p = this.post();
    if (!p || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canValidateOfficially ?? false;
  });

  /** Whether the main post can be officially validated (must be a challenge resolution). */
  readonly canValidatePost = computed(
    () => this.post()?.postType === 'CHALLENGE_RESOLUTION' && this.canValidateOfficially(),
  );

  /** Current cohort ID resolved from store or route tree. */
  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );

  /** Current post UUID from route params. */
  readonly postId = signal<string>('');

  /** Authenticated user ID. */
  readonly currentUserId = computed(() => this.store.me()?.userId ?? '');

  /** Whether the current viewer is the author of this post. */
  readonly isAuthor = computed(() => {
    const p = this.post();
    return p?.authorUserId === this.currentUserId();
  });

  /** Whether the user can post answers to this thread. */
  readonly canReply = computed(() => {
    const p = this.post();
    if (!p || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canReply ?? false;
  });

  /** Whether the user can vote on posts and answers in this thread. */
  readonly canVote = computed(() => {
    const p = this.post();
    if (!p || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canVote ?? false;
  });

  /** Whether there are more answers to paginate. */
  readonly hasMoreAnswers = computed(() => {
    const p = this.post();
    return p ? this.answers().length < p.totalAnswers : false;
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('postId');
      if (id) {
        this.postId.set(id);
        this.loadThread(id);
      } else {
        this.hasError.set(true);
        this.isLoading.set(false);
      }
    });
  }

  /**
   * Loads the thread data and its answers from the backend.
   */
  loadThread(id = this.postId()): void {
    if (!id) {
      this.hasError.set(true);
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.hasError.set(false);

    this.communityService
      .getPostThread(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.post.set(data);
          this.answers.set(data.answers ?? []);
          this.isLoading.set(false);
          this.loadAttachmentPreviewUrls(data.attachments ?? []);
        },
        error: () => {
          this.hasError.set(true);
          this.isLoading.set(false);
        },
      });
  }

  /**
   * Loads the next page of answers when pagination exists.
   */
  onLoadMoreAnswers(): void {
    const id = this.postId();
    if (!id || this.isLoadingMore() || !this.hasMoreAnswers()) {
      return;
    }

    this.isLoadingMore.set(true);
    const nextPage = Math.floor(this.answers().length / 50);

    this.communityService
      .getPostThread(id, nextPage, 50)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.answers.update(list => [...list, ...(data.answers ?? [])]);
          this.post.update(p => (p ? { ...p, page: data.page } : null));
          this.isLoadingMore.set(false);
        },
        error: () => {
          this.isLoadingMore.set(false);
          this.toastService.error(this.i18n.t('community.errorState.description'));
        },
      });
  }

  /**
   * Submits a new answer to the thread and focuses the created element.
   */
  onSubmitAnswer(): void {
    const content = this.answerText().trim();
    if (!content) {
      this.answerError.set('community.thread.answerRequired');
      return;
    }

    this.answerError.set('');
    this.isSubmitting.set(true);

    this.communityService
      .createAnswer(this.postId(), content)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.answers.update(list => [...list, created]);
          this.answerText.set('');
          this.isSubmitting.set(false);
          this.post.update(p =>
            p
              ? {
                  ...p,
                  answersCount: p.answersCount + 1,
                  totalAnswers: p.totalAnswers + 1,
                }
              : null,
          );
          afterNextRender(
            () => {
              const el = this.document.getElementById(`answer-${created.id}`);
              el?.focus();
            },
            { injector: this.injector },
          );
        },
        error: err => {
          this.isSubmitting.set(false);
          this.toastService.error(this.resolveAnswerError(err));
        },
      });
  }

  /**
   * Toggles the accepted state of an answer as solution with double-click guard.
   */
  onToggleAccept(answer: ThreadAnswer): void {
    if (this.isAcceptingAnswer()) {
      return;
    }

    this.isAcceptingAnswer.set(true);
    this.communityService
      .acceptAnswer(answer.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updatedThread => {
          this.isAcceptingAnswer.set(false);
          this.post.set(updatedThread);
          this.answers.set(updatedThread.answers ?? []);
        },
        error: err => {
          this.isAcceptingAnswer.set(false);
          this.toastService.error(this.resolveAcceptError(err));
        },
      });
  }

  /**
   * Returns whether a vote request is currently in flight for a given answer ID.
   */
  isVotingAnswer(answerId: string): boolean {
    return this.votingAnswerIds().has(answerId);
  }

  /**
   * Orchestrates voting on the main post with optimistic update and rollback.
   */
  onVotePost(value: VoteValue): void {
    const post = this.post();
    if (!post || this.isVotingPost() || !this.canVote()) {
      return;
    }

    const previousScore = post.score;
    const previousVote = post.myVote;

    const newVote: UserVote = previousVote === value ? 0 : value;
    const delta = previousVote === value ? -value : previousVote === -value ? 2 * value : value;

    this.post.update(p => (p ? { ...p, score: previousScore + delta, myVote: newVote } : null));
    this.isVotingPost.set(true);

    this.communityService
      .votePost(post.id, value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.post.update(p => (p ? { ...p, score: res.score, myVote: res.myVote } : null));
          this.isVotingPost.set(false);
        },
        error: err => {
          this.post.update(p => (p ? { ...p, score: previousScore, myVote: previousVote } : null));
          this.isVotingPost.set(false);
          this.toastService.error(this.resolveVoteError(err));
        },
      });
  }

  /**
   * Orchestrates voting on an answer with optimistic update and rollback.
   */
  onVoteAnswer(answerId: string, value: VoteValue): void {
    const answer = this.answers().find(a => a.id === answerId);
    if (!answer || this.isVotingAnswer(answerId) || !this.canVote()) {
      return;
    }

    const previousScore = answer.score;
    const previousVote = answer.myVote;

    const newVote: UserVote = previousVote === value ? 0 : value;
    const delta = previousVote === value ? -value : previousVote === -value ? 2 * value : value;

    this.answers.update(list =>
      list.map(a =>
        a.id === answerId ? { ...a, score: previousScore + delta, myVote: newVote } : a,
      ),
    );
    this.votingAnswerIds.update(ids => new Set(ids).add(answerId));

    this.communityService
      .voteAnswer(answerId, value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.answers.update(list =>
            list.map(a => (a.id === answerId ? { ...a, score: res.score, myVote: res.myVote } : a)),
          );
          this.votingAnswerIds.update(ids => {
            const next = new Set(ids);
            next.delete(answerId);
            return next;
          });
        },
        error: err => {
          this.answers.update(list =>
            list.map(a =>
              a.id === answerId ? { ...a, score: previousScore, myVote: previousVote } : a,
            ),
          );
          this.votingAnswerIds.update(ids => {
            const next = new Set(ids);
            next.delete(answerId);
            return next;
          });
          this.toastService.error(this.resolveVoteError(err));
        },
      });
  }

  /**
   * Resolves a user-facing error message for failed vote operations.
   */
  private resolveVoteError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      if (slug === 'self-vote') {
        return this.i18n.t('community.votes.errors.selfVote');
      }
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.votes.errors.conflict');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.votes.errors.forbidden');
      }
      if (slug === 'community-read-only') {
        return this.i18n.t('community.votes.errors.readOnly');
      }
    }
    return this.i18n.t('community.votes.errors.generic');
  }

  /**
   * Resolves a user-facing error message for failed answer submissions.
   */
  private resolveAnswerError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.accessDenied');
      }
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
    }
    return this.i18n.t('community.thread.errors.submitFailed');
  }

  /**
   * Returns whether a validation request is currently in flight for a given answer ID.
   */
  isValidatingAnswer(answerId: string): boolean {
    return this.validatingAnswerIds().has(answerId);
  }

  /**
   * Toggles the teacher validation state of the main post with double-click guard.
   */
  onToggleValidatePost(): void {
    const post = this.post();
    if (!post || this.isValidatingPost() || !this.canValidatePost()) {
      return;
    }

    const nextState = !post.isTeacherValidated;
    this.isValidatingPost.set(true);

    const call$ = nextState
      ? this.communityService.validatePost(post.id)
      : this.communityService.invalidatePost(post.id);

    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isValidatingPost.set(false);
        this.post.update(p => (p ? { ...p, isTeacherValidated: nextState } : null));
      },
      error: err => {
        this.isValidatingPost.set(false);
        this.toastService.error(this.resolveValidateError(err));
      },
    });
  }

  /**
   * Toggles the teacher validation state of an answer with double-click guard.
   */
  onToggleValidateAnswer(answer: ThreadAnswer): void {
    if (this.isValidatingAnswer(answer.id) || !this.canValidateOfficially()) {
      return;
    }

    const nextState = !answer.isTeacherValidated;
    this.validatingAnswerIds.update(ids => new Set(ids).add(answer.id));

    const call$ = nextState
      ? this.communityService.validateAnswer(answer.id)
      : this.communityService.invalidateAnswer(answer.id);

    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.validatingAnswerIds.update(ids => {
          const next = new Set(ids);
          next.delete(answer.id);
          return next;
        });
        this.answers.update(list =>
          list.map(a => (a.id === answer.id ? { ...a, isTeacherValidated: nextState } : a)),
        );
      },
      error: err => {
        this.validatingAnswerIds.update(ids => {
          const next = new Set(ids);
          next.delete(answer.id);
          return next;
        });
        this.toastService.error(this.resolveValidateError(err));
      },
    });
  }

  /**
   * Resolves a user-facing error message for failed teacher validation operations.
   */
  private resolveValidateError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.accessDenied');
      }
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
    }
    return this.i18n.t('community.thread.errors.validateFailed');
  }

  /**
   * Resolves a user-facing error message for failed solution acceptance.
   */
  private resolveAcceptError(error: unknown): string {
    if (error instanceof ApiError) {
      const type = error.problem.type ?? '';
      const slug = type.split('/').pop() ?? '';
      if (slug === 'conflict' || error.problem.status === 409) {
        return this.i18n.t('community.thread.errors.locked');
      }
      if (slug === 'access-denied' || error.problem.status === 403) {
        return this.i18n.t('community.thread.errors.notAuthor');
      }
      if (slug === 'community-read-only') {
        return this.i18n.t('community.thread.errors.readOnly');
      }
    }
    return this.i18n.t('community.thread.errors.acceptFailed');
  }

  /**
   * Resolves the badge tone corresponding to the post status.
   */
  statusBadgeTone(status: PostStatus): 'success' | 'primary' | 'gold' | 'neutral' | 'danger' {
    switch (status) {
      case 'SOLVED':
        return 'success';
      case 'ANSWERED':
        return 'primary';
      case 'LOCKED':
        return 'gold';
      case 'DUPLICATE':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  /**
   * Pre-fetches download URLs for image attachments to render inline thumbnails.
   */
  private loadAttachmentPreviewUrls(attachments: PostAttachment[]): void {
    for (const att of attachments) {
      if (isImageAttachment(att) && !this.attachmentUrls().has(att.id)) {
        this.communityService
          .getAttachmentDownloadUrl(att.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: res => {
              this.attachmentUrls.update(map => new Map(map).set(att.id, res.url));
            },
            error: () => {
              // Silently ignore; PostAttachmentsComponent displays fallback icon
            },
          });
      }
    }
  }

  /**
   * Handles download request from the attachments component.
   */
  onDownloadAttachment(attachment: PostAttachment): void {
    const filename = getAttachmentDisplayName(attachment);
    const cachedUrl = this.attachmentUrls().get(attachment.id);
    if (cachedUrl) {
      this.triggerBrowserDownload(cachedUrl, filename);
      return;
    }

    this.communityService
      .getAttachmentDownloadUrl(attachment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.attachmentUrls.update(map => new Map(map).set(attachment.id, res.url));
          this.triggerBrowserDownload(res.url, filename);
        },
        error: () => {
          this.toastService.error(this.i18n.t('community.thread.attachments.downloadError'));
        },
      });
  }

  /**
   * Triggers browser download by dynamically creating and clicking an anchor element.
   */
  triggerBrowserDownload(url: string, filename: string): void {
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    this.document.body.appendChild(anchor);
    anchor.click();
    this.document.body.removeChild(anchor);
  }

  /**
   * Handles attachment deletion confirmed by the author.
   */
  onDeleteAttachment(attachment: PostAttachment): void {
    this.communityService
      .deleteAttachment(attachment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.post.update(p => {
            if (!p) return null;
            return {
              ...p,
              attachments: p.attachments.filter(a => a.id !== attachment.id),
            };
          });
          this.attachmentUrls.update(map => {
            const next = new Map(map);
            next.delete(attachment.id);
            return next;
          });
          this.toastService.success(this.i18n.t('community.thread.attachments.deleteSuccess'));
        },
        error: () => {
          this.toastService.error(this.i18n.t('community.thread.attachments.deleteError'));
        },
      });
  }
}
