import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
  type ItemKind,
  GenericListItem,
  GenericPopover,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { RegionalFormatService } from '../../../../core/format';
import { CourseStudentState } from '../../data-access/student-course-overview.service';

/**
 * Pill of the course header: the ring is the XP toward the next level and the lives stay in sight,
 * because they block challenges. Opens the student's standing in the course.
 */
@Component({
  selector: 'app-course-level-pill',
  standalone: true,
  imports: [
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    GenericListItem,
    GenericPopover,
    GenericXpBar,
    RouterLink,
    TPipe,
  ],
  templateUrl: './course-level-pill.component.html',
  styleUrl: './course-level-pill.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:scroll)': 'open.set(false)' },
})
export class CourseLevelPillComponent {
  readonly state = input.required<CourseStudentState>();
  readonly courseId = input.required<string>();

  /** The header scrolls away, so the panel closes instead of floating over the top bar. */
  protected readonly open = signal(false);

  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly regionalFormat = inject(RegionalFormatService);

  protected readonly xpLabel = (current: number, required: number): string =>
    `${this.i18n.t('courses.studentOverview.xpAria')}: ${current} / ${required}`;

  /** Only what its source answered. */
  protected readonly stats = computed(() => {
    const { account, roadmap } = this.state();
    const items: { label: string; value: string; kind: ItemKind }[] = [];
    if (account) {
      items.push(
        {
          kind: 'heart',
          label: this.i18n.t('courses.studentOverview.lives'),
          value: this.i18n.t('courses.studentOverview.livesValue', {
            lives: account.lives,
            max: account.maxLives,
          }),
        },
        {
          kind: 'coin',
          label: this.i18n.t('courses.studentOverview.coins'),
          value: this.regionalFormat.number(account.coins),
        },
      );
    }
    if (roadmap) {
      items.push({
        kind: 'fire',
        label: this.i18n.t('courses.studentOverview.streak'),
        value: this.i18n.t('courses.studentOverview.streakValue', {
          days: roadmap.currentStreak,
          max: roadmap.maxStreak,
        }),
      });
    }
    return items;
  });

  protected readonly progressPath = computed(() =>
    scopeOrganizationPath(
      organizationPathPrefix(this.router.url),
      `/courses/${this.courseId()}/progress`,
    ),
  );
}
