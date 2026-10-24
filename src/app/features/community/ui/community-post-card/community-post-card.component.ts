import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericContentCard, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { FeedCard, FeedCardStatus } from '../../data-access/feed-view';

const STATUS_TONE: Record<FeedCardStatus, 'success' | 'primary' | 'neutral'> = {
  resolved: 'success',
  answered: 'primary',
  unanswered: 'neutral',
};

/**
 * One post of the feed using GenericContentCard with row layout, taking full width.
 */
@Component({
  selector: 'app-community-post-card',
  standalone: true,
  imports: [GenericBadge, GenericButtonStyle, GenericContentCard, GenericIcon, TPipe],
  templateUrl: './community-post-card.component.html',
  styleUrl: './community-post-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityPostCardComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly card = input.required<FeedCard>();
  readonly cohortId = input.required<string>();
  readonly accentColor = input<string | null>(null);
  readonly showForumName = input<boolean>(false);
  readonly tagSelected = output<string>();

  protected readonly statusTone = computed(() => STATUS_TONE[this.card().status]);
  protected readonly statusKey = computed(() => `community.feed.status.${this.card().status}`);
  protected readonly cardColor = computed(() => this.accentColor() ?? null);

  protected readonly threadLink = computed(() => [
    '/courses',
    this.cohortId(),
    'community',
    'posts',
    this.card().id,
  ]);

  protected readonly threadUrl = computed(() => this.threadLink().join('/'));

  protected readonly cardSubtitle = computed(() => {
    this.i18n.lang();
    const c = this.card();
    const answersText =
      c.answersCount === 0
        ? this.i18n.t('community.feed.card.noAnswers')
        : c.answersCount === 1
          ? this.i18n.t('community.feed.card.oneAnswer')
          : this.i18n.t('community.feed.card.multipleAnswers', { count: String(c.answersCount) });
    const votesText =
      c.score === 1
        ? this.i18n.t('community.feed.card.oneVote')
        : this.i18n.t('community.feed.card.multipleVotes', { count: String(c.score) });
    return `${c.authorName} · ${c.createdAgo} · ${answersText} · ${votesText}`;
  });

  onCardOpened(event: MouseEvent): void {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      void this.router.navigate(this.threadLink());
    }
  }

  onTagClick(event: MouseEvent, tag: string): void {
    event.stopPropagation();
    event.preventDefault();
    this.tagSelected.emit(tag);
  }
}
