import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericContentCard, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { FeedCard, FeedCardStatus } from '../../data-access/feed-view';

/** Kit tone of each status badge: text always says the status, the tone only supports it. */
const STATUS_TONE: Record<FeedCardStatus, 'success' | 'primary' | 'neutral'> = {
  resolved: 'success',
  answered: 'primary',
  unanswered: 'neutral',
};

/**
 * One post of the feed using GenericContentCard with row layout, matching mock-comunidad-curso.html.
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

  readonly card = input.required<FeedCard>();

  /** Cohort of the community, for the link to the thread. */
  readonly cohortId = input.required<string>();

  /** Color of the cohort for the top strip, or null for the neutral border. */
  readonly accentColor = input<string | null>(null);

  /** A tag the person touched, to filter the feed by it. */
  readonly tagSelected = output<string>();

  protected readonly statusTone = computed(() => STATUS_TONE[this.card().status]);

  protected readonly statusKey = computed(() => `community.feed.status.${this.card().status}`);

  protected readonly threadLink = computed(() => [
    '/courses',
    this.cohortId(),
    'community',
    'posts',
    this.card().id,
  ]);

  protected readonly threadUrl = computed(() => this.threadLink().join('/'));

  protected readonly cardSubtitle = computed(() => {
    const c = this.card();
    const answersText =
      c.answersCount === 0
        ? 'sin respuestas'
        : c.answersCount === 1
          ? '1 respuesta'
          : `${c.answersCount} respuestas`;
    const votesText = c.score === 1 ? '1 voto' : `${c.score} votos`;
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
