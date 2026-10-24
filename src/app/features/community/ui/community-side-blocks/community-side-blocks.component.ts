import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericListItem,
  GenericSectionCard,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { SidePost } from '../../data-access/community-side.store';
import { tagTone } from '../community-post-card/community-post-card.component';

/**
 * Presentational blocks of the side column: popular tags (filter buttons), «Ayudá a un compañero»
 * (unanswered posts) and «Destacadas» (featured posts), each a titled section that is left out when
 * it has nothing to show.
 */
@Component({
  selector: 'app-community-side-blocks',
  imports: [GenericBadge, GenericButtonStyle, GenericListItem, GenericSectionCard, TPipe],
  templateUrl: './community-side-blocks.component.html',
  styleUrl: './community-side-blocks.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunitySideBlocksComponent {
  readonly cohortId = input.required<string>();
  readonly tags = input<string[]>([]);
  readonly unanswered = input<SidePost[]>([]);
  readonly featured = input<SidePost[]>([]);

  /** The tag the person clicked, to filter the feed (same path as a tag on a card). */
  readonly tagSelected = output<string>();

  protected readonly tagTone = tagTone;

  protected threadLink(postId: string): string[] {
    return ['/courses', this.cohortId(), 'community', 'posts', postId];
  }
}
