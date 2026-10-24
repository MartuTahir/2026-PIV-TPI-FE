import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { FeedCard, FeedCardStatus } from '../../data-access/feed-view';
import { CommunityAuthorComponent } from '../community-author/community-author.component';

/** Kit tone of each status badge: text always says the status, the tone only supports it. */
const STATUS_TONE: Record<FeedCardStatus, 'success' | 'primary' | 'neutral'> = {
  resolved: 'success',
  answered: 'primary',
  unanswered: 'neutral',
};

/**
 * Kit tones a tag can take. `danger` is left out on purpose (red reads as an error, not as a topic),
 * `neutral` is the status of an unanswered post and `secondary` renders exactly like `primary` in
 * the kit, so it would only skew the draw. The `outline` appearance is not an option either: it
 * ignores the tone and paints every badge grey. What is left is three hues, and two of them
 * (`primary` and `success`) are also the colors of the answered and resolved status badges: the
 * text of the status always says it, but a categorical palette would need a kit issue.
 */
const TAG_TONES = ['primary', 'success', 'gold'] as const;

type TagTone = (typeof TAG_TONES)[number];

/**
 * Tone of a tag. It comes from the name, not from the position, so a tag has the same color in
 * every card. The back sends no color for tags: this is presentation only.
 * @param name the name of the tag
 * @returns the kit tone for that name
 */
export function tagTone(name: string): TagTone {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return TAG_TONES[hash % TAG_TONES.length] ?? 'primary';
}

/**
 * One post of the feed. Same layout in the cards grid and in the list: title clamped to two lines,
 * one status badge, at most two tags (colored kit badges, cut with an ellipsis when long) plus
 * "+N", and a bottom row built from separate parts (author · time, votes and answers), so every
 * card keeps the same height. The color of the card goes only on the outline (prototype rules,
 * `FRONTEND.md` §6.1).
 *
 * ```html
 * <app-community-post-card [card]="card" [cohortId]="cohortId()" (tagSelected)="filterBy($event)" />
 * ```
 */
@Component({
  selector: 'app-community-post-card',
  imports: [
    CommunityAuthorComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericIcon,
    GenericTooltip,
    RouterLink,
    TPipe,
    VisionColorPipe,
  ],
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

  protected readonly tags = computed(() =>
    this.card().tags.map(label => ({ label, tone: tagTone(label) })),
  );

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
