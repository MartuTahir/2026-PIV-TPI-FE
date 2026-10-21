import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  GenericAvatar,
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  PostDetail,
  PostStatus,
  ThreadAnswer,
  VoteResponse,
} from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { VoteButtonsComponent } from '../../ui/vote-buttons/vote-buttons.component';

/**
 * Container page displaying a complete community question thread,
 * its answers with accepted solution marking, and an answer submission form.
 */
@Component({
  selector: 'app-thread-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    TPipe,
    GenericAvatar,
    GenericBadge,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericTextarea,
    VoteButtonsComponent,
  ],
  templateUrl: './thread-page.component.html',
  styleUrl: './thread-page.component.css',
})
export class ThreadPageComponent implements OnInit {
  readonly store = inject(CommunityStore);
  private readonly communityService = inject(CommunityService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  /** Active thread detail. */
  readonly post = signal<PostDetail | null>(null);

  /** Ordered list of answers for the thread. */
  readonly answers = signal<ThreadAnswer[]>([]);

  /** Loading state flag. */
  readonly isLoading = signal(true);

  /** Submitting state flag for answer form. */
  readonly isSubmitting = signal(false);

  /** Error state message. */
  readonly error = signal<string | null>(null);

  /** Bound value for the new answer textarea. */
  answerText = '';

  /** Validation error for the new answer textarea. */
  readonly answerError = signal('');

  /** Current cohort ID resolved from store or route tree. */
  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );

  /** Current post UUID from route params. */
  readonly postId = computed(() => this.route.snapshot.paramMap.get('postId') ?? '');

  /** Authenticated user ID. */
  readonly currentUserId = computed(() => this.store.me()?.userId ?? '');

  /** Whether the current viewer is the author of this post. */
  readonly isAuthor = computed(() => {
    const p = this.post();
    return !!p && p.authorUserId === this.currentUserId();
  });

  /** Whether the user can post answers to this thread. */
  readonly canReply = computed(() => {
    const p = this.post();
    if (!p || p.status === 'LOCKED' || this.store.isReadOnly()) return false;
    return this.store.me()?.permissions.canReply ?? false;
  });

  ngOnInit(): void {
    this.loadThread();
  }

  /**
   * Loads the thread data and its answers from the backend.
   */
  loadThread(): void {
    const id = this.postId();
    if (!id) {
      this.error.set('No post ID provided');
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);

    this.communityService.getPostThread(id).subscribe({
      next: data => {
        this.post.set(data);
        this.answers.set(data.answers ?? []);
        this.isLoading.set(false);
      },
      error: () => {
        this.error.set('Failed to load thread');
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Submits a new answer to the thread.
   */
  onSubmitAnswer(): void {
    const content = this.answerText.trim();
    if (!content) {
      this.answerError.set('community.thread.answerRequired');
      return;
    }

    this.answerError.set('');
    this.isSubmitting.set(true);

    this.communityService.createAnswer(this.postId(), content).subscribe({
      next: created => {
        this.answers.update(list => [...list, created]);
        this.answerText = '';
        this.isSubmitting.set(false);
        this.post.update(p => (p ? { ...p, answersCount: p.answersCount + 1 } : null));
      },
      error: () => {
        this.isSubmitting.set(false);
        this.toastService.error('error');
      },
    });
  }

  /**
   * Toggles the accepted state of an answer as solution.
   */
  onToggleAccept(answer: ThreadAnswer): void {
    this.communityService.acceptAnswer(answer.id).subscribe({
      next: updatedThread => {
        this.post.set(updatedThread);
        this.answers.set(updatedThread.answers ?? []);
      },
      error: () => {
        this.toastService.error('error');
      },
    });
  }

  /**
   * Synchronizes post score and user vote from VoteButtonsComponent.
   */
  onPostVoteChanged(res: VoteResponse): void {
    this.post.update(p => (p ? { ...p, score: res.score, myVote: res.myVote } : null));
  }

  /**
   * Synchronizes answer score and user vote from VoteButtonsComponent.
   */
  onAnswerVoteChanged(answerId: string, res: VoteResponse): void {
    this.answers.update(list =>
      list.map(a => (a.id === answerId ? { ...a, score: res.score, myVote: res.myVote } : a)),
    );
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
}
