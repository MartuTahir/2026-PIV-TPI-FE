import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericEmptyState,
  GenericProgress,
  GenericStat,
  GenericText,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { badgeName } from '../../data-access/badges/badge-text';
import type { BadgeCatalog, BadgeStat } from '../../data-access/badges/badges.models';

/**
 * Statistics of the badges of a course, for the teacher: how many students earned each one, which
 * nobody has earned yet and which is the most earned. It only shows what it is given.
 */
@Component({
  selector: 'app-badge-stats',
  imports: [GenericBadge, GenericEmptyState, GenericProgress, GenericStat, GenericText, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './badge-stats.component.html',
  styleUrl: './badge-stats.component.css',
})
export class BadgeStatsComponent {
  /** The catalog of the course: names come from here. */
  readonly badges = input.required<BadgeCatalog[]>();
  /** One entry per badge of the catalog, from the backend. */
  readonly stats = input.required<BadgeStat[]>();

  private readonly i18n = inject(I18nPort);

  /** One row per badge, the most earned first. */
  protected readonly rows = computed(() => {
    const lang = this.i18n.lang();
    const byId = new Map(this.stats().map(s => [s.badgeId, s]));
    return this.badges()
      .map(b => {
        const stat = byId.get(b.badgeId);
        const earned = stat?.earned ?? 0;
        const total = stat?.totalStudents ?? 0;
        return {
          badgeId: b.badgeId,
          name: badgeName(this.i18n, b),
          hidden: b.hidden === true,
          earned,
          total,
        };
      })
      .sort((x, y) => y.earned - x.earned || x.name.localeCompare(y.name, lang));
  });

  /** Active students of the course; none means there is nothing to measure yet. */
  protected readonly totalStudents = computed(() => this.rows().find(r => r.total > 0)?.total ?? 0);
  protected readonly awarded = computed(() => this.rows().reduce((sum, r) => sum + r.earned, 0));
  /** Badges still on that nobody has earned. */
  protected readonly neverEarned = computed(
    () => this.rows().filter(r => !r.hidden && r.earned === 0).length,
  );
  protected readonly mostEarned = computed(() => this.rows().find(r => r.earned > 0)?.name ?? '');
}
