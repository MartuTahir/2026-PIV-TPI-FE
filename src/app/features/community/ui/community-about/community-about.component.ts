import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericCallout,
  GenericIcon,
  GenericIconName,
  GenericSectionCard,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { humanDuration } from '../../../../core/utils/human-duration';
import { CommunityActivity } from '../../data-access/community-side.store';

/** One stat row: icon, value and the key of its label. */
interface AboutRow {
  key: string;
  icon: GenericIconName;
  value: string;
}

/**
 * «Acerca de la comunidad»: the community name, the activity
 * numbers (icon + value + label) and the purpose and rules of the forum when defined. The
 * numbers have their own loading and error state, so the rest of the block always shows.
 */
@Component({
  selector: 'app-community-about',
  imports: [GenericCallout, GenericIcon, GenericSectionCard, GenericSkeleton, TPipe],
  templateUrl: './community-about.component.html',
  styleUrl: './community-about.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityAboutComponent {
  readonly name = input<string | null>(null);
  /** Description / purpose and rules of the selected forum, or empty. */
  readonly description = input<string | null>(null);
  readonly stats = input<CommunityActivity | null>(null);
  readonly statsLoading = input(false);
  readonly statsFailed = input(false);

  /** The template adds the translated unit, so only the unit key and the amount are computed. */
  protected readonly median = computed(() =>
    humanDuration(this.stats()?.medianFirstResponseSeconds ?? null),
  );

  protected readonly rows = computed<AboutRow[]>(() => {
    const stats = this.stats();
    if (!stats) return [];
    return [
      { key: 'posts', icon: 'chat', value: String(stats.posts) },
      { key: 'unanswered', icon: 'inbox', value: String(stats.questionsUnanswered) },
      { key: 'active', icon: 'users', value: String(stats.activeParticipants) },
    ];
  });
}
