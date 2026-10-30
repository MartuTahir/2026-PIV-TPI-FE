import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericCallout,
  GenericIcon,
  GenericIconName,
  GenericSectionCard,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CommunityActivity } from '../../data-access/community-side.store';

/** One stat row: icon, value and the key of its label. */
interface AboutRow {
  key: string;
  icon: GenericIconName;
  value: string;
}

/** Seconds in a minute, hour and day, to pick the unit of the median response time. */
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

/**
 * Human duration of the median first response: whole seconds, minutes, hours or days, or null when
 * there is no answer yet.
 * @param seconds the median in seconds, or null
 * @returns the i18n key of the unit and the amount, or null
 */
export function humanDuration(seconds: number | null): { unit: string; count: number } | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < MINUTE) return { unit: 'seconds', count: Math.round(seconds) };
  if (seconds < HOUR) return { unit: 'minutes', count: Math.round(seconds / MINUTE) };
  if (seconds < DAY) return { unit: 'hours', count: Math.round(seconds / HOUR) };
  return { unit: 'days', count: Math.round(seconds / DAY) };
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
