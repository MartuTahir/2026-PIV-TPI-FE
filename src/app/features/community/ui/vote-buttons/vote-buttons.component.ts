import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { UserVote, VoteResponse, VoteValue } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';

/**
 * Presentational vote control rendered as a horizontal pill.
 * Features optimistic UI updates with automatic rollback upon HTTP failure.
 */
@Component({
  selector: 'app-vote-buttons',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TPipe, GenericIcon, GenericButtonStyle],
  templateUrl: './vote-buttons.component.html',
  styleUrl: './vote-buttons.component.css',
})
export class VoteButtonsComponent {
  private readonly communityService = inject(CommunityService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  /** Net vote score. */
  readonly score = input.required<number>();

  /** Current active vote of the signed-in user (1, -1, or 0). */
  readonly myVote = input<UserVote>(0);

  /** Target entity type to vote on: 'post' or 'answer'. */
  readonly targetType = input.required<'post' | 'answer'>();

  /** Target entity identifier. */
  readonly targetId = input.required<string>();

  /** Disables voting (e.g. author's own content, locked post, or read-only mode). */
  readonly disabled = input(false, { transform: booleanAttribute });

  /** Emitted when vote has been confirmed and updated by the server. */
  readonly voteChange = output<VoteResponse>();

  /** Internal signal tracking optimistic score while a request is in-flight. */
  private readonly optimisticScore = signal<number | null>(null);

  /** Internal signal tracking optimistic vote while a request is in-flight. */
  private readonly optimisticVote = signal<UserVote | null>(null);

  /** Indicates an in-flight voting request. */
  readonly isVoting = signal(false);

  /** Effective displayed score: optimistic value takes precedence. */
  readonly effectiveScore = computed(() => this.optimisticScore() ?? this.score());

  /** Effective displayed user vote: optimistic value takes precedence. */
  readonly effectiveVote = computed(() => this.optimisticVote() ?? this.myVote());

  onUpvote(): void {
    if (this.disabled() || this.isVoting()) {
      return;
    }

    const current = this.effectiveVote();
    // If currently upvoted, pressing upvote cancels it (value: 1 sent, newVote: 0, delta: -1).
    // If currently downvoted, pressing upvote switches to +1 (value: 1 sent, newVote: 1, delta: +2).
    // If no active vote, pressing upvote sets +1 (value: 1 sent, newVote: 1, delta: +1).
    const newVote: UserVote = current === 1 ? 0 : 1;
    const delta = current === 1 ? -1 : current === -1 ? 2 : 1;

    this.executeVote(1, newVote, delta);
  }

  onDownvote(): void {
    if (this.disabled() || this.isVoting()) {
      return;
    }

    const current = this.effectiveVote();
    // If currently downvoted, pressing downvote cancels it (value: -1 sent, newVote: 0, delta: +1).
    // If currently upvoted, pressing downvote switches to -1 (value: -1 sent, newVote: -1, delta: -2).
    // If no active vote, pressing downvote sets -1 (value: -1 sent, newVote: -1, delta: -1).
    const newVote: UserVote = current === -1 ? 0 : -1;
    const delta = current === -1 ? 1 : current === 1 ? -2 : -1;

    this.executeVote(-1, newVote, delta);
  }

  private executeVote(targetValue: VoteValue, newVote: UserVote, scoreDelta: number): void {
    const previousVote = this.effectiveVote();
    const previousScore = this.effectiveScore();

    // Optimistic update
    this.optimisticVote.set(newVote);
    this.optimisticScore.set(previousScore + scoreDelta);
    this.isVoting.set(true);

    const request$ =
      this.targetType() === 'post'
        ? this.communityService.votePost(this.targetId(), targetValue)
        : this.communityService.voteAnswer(this.targetId(), targetValue);

    request$.subscribe({
      next: response => {
        this.optimisticVote.set(response.myVote);
        this.optimisticScore.set(response.score);
        this.isVoting.set(false);
        this.voteChange.emit(response);
      },
      error: error => {
        // Rollback to prior state
        this.optimisticVote.set(previousVote);
        this.optimisticScore.set(previousScore);
        this.isVoting.set(false);
        this.toastService.error(this.resolveErrorMessage(error));
      },
    });
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.slug === 'self-vote') {
        return this.i18n.t('community.votes.errors.selfVote');
      }
      if (error.slug === 'invalid-transition' || error.problem.status === 409) {
        return this.i18n.t('community.votes.errors.locked');
      }
    }
    return this.i18n.t('community.votes.errors.generic');
  }
}
