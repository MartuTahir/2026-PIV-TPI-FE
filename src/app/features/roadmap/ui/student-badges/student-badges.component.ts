import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  GenericBadgeShowcase,
  GenericButton,
  GenericEmptyState,
  GenericSpinner,
  GenericSubtitle,
  ThemeService as UiThemeService,
} from '@2026-p4-fe/ui';

import { AccentService } from '../../../../core/accent/accent.service';
import { VisionService } from '../../../../core/a11y/vision.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import { badgeShowcaseItem } from '../../data-access/badges/badge-showcase';
import { ThemeService as RoadmapThemeService } from '../../data-access/theme/theme.service';
import { insignia3dImageOf } from '../badge-icons/insignia-3d';

/**
 * «Mis insignias» of a course for the student: the earned ones, saying why each was earned and
 * when, and the pending ones, saying what earns them. Same data as their row of the ranking, in a
 * place of its own reached from the course content.
 */
@Component({
  selector: 'app-student-badges',
  imports: [
    GenericBadgeShowcase,
    GenericButton,
    GenericEmptyState,
    GenericSpinner,
    GenericSubtitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-badges.component.html',
  styleUrl: './student-badges.component.css',
})
export class StudentBadgesComponent {
  /** Course-cohort whose badges are shown. */
  readonly courseCohortId = input.required<string>();

  private readonly data = inject(BadgesDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);
  private readonly uiTheme = inject(UiThemeService);
  private readonly accent = inject(AccentService);
  private readonly vision = inject(VisionService);
  private readonly roadmapTheme = inject(RoadmapThemeService);

  private insigniaThemeKey(): string {
    return [
      this.uiTheme.theme(),
      this.accent.active(),
      this.vision.mode(),
      this.roadmapTheme.environment(),
    ].join('|');
  }

  /** The signed-in student's badges of the course (never another student's). */
  protected readonly badges = rxResource({
    params: () => {
      const courseId = this.courseCohortId();
      const studentId = this.auth.currentUser()?.id;
      return courseId && studentId ? { courseId, studentId } : undefined;
    },
    stream: ({ params }) => this.data.getStudentBadges(params.courseId, params.studentId),
  });

  protected readonly earned = computed(() => {
    this.i18n.lang(); // re-translate when the language changes
    const themeKey = this.insigniaThemeKey();
    return (this.badges.value()?.earned ?? []).map(b =>
      badgeShowcaseItem(this.i18n, this.regional, b, true, insignia3dImageOf(b.code, themeKey)),
    );
  });

  protected readonly pending = computed(() => {
    this.i18n.lang();
    const themeKey = this.insigniaThemeKey();
    return (this.badges.value()?.pending ?? []).map(b =>
      badgeShowcaseItem(this.i18n, this.regional, b, false, insignia3dImageOf(b.code, themeKey)),
    );
  });
}
