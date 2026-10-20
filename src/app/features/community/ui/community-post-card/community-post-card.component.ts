import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { FeedCard, FeedCardStatus } from '../../data-access/feed-view';

/** Kit tone of each status badge: text always says the status, the tone only supports it. */
const STATUS_TONE: Record<FeedCardStatus, 'success' | 'primary' | 'neutral'> = {
  resolved: 'success',
  answered: 'primary',
  unanswered: 'neutral',
};

/**
 * One post of the feed. Same layout in the cards grid and in the list: title clamped to two lines,
 * a single status badge, at most two tags plus "+N", and a bottom row built from separate parts
 * (author · time, votes and answers), so every card keeps the same height. The color goes only on
 * the outline (prototype rules, `FRONTEND.md` §6.1).
 *
 * ```html
 * <app-community-post-card [card]="card" [cohortId]="cohortId()" (tagSelected)="filterBy($event)" />
 * ```
 */
@Component({
  selector: 'app-community-post-card',
  imports: [GenericBadge, GenericButtonStyle, GenericIcon, RouterLink, TPipe, VisionColorPipe],
  templateUrl: './community-post-card.component.html',
  styleUrl: './community-post-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityPostCardComponent {
  readonly card = input.required<FeedCard>();

  /** Cohort of the community, for the link to the thread. */
  readonly cohortId = input.required<string>();

  /** Color of the cohort for the top strip, or null for the neutral border. */
  readonly accentColor = input<string | null>(null);

  /** A tag the person touched, to filter the feed by it. */
  readonly tagSelected = output<string>();

  protected readonly titleId = computed(() => `community-post-${this.card().id}-title`);

  protected readonly statusTone = computed(() => STATUS_TONE[this.card().status]);

  protected readonly statusKey = computed(() => `community.feed.status.${this.card().status}`);

  // The thread route belongs to HU-C2.4-T3; the path is the one the community routes will mount.
  protected readonly threadLink = computed(() => [
    '/courses',
    this.cohortId(),
    'community',
    'posts',
    this.card().id,
  ]);
}
