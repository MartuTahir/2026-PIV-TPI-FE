import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import {
  StudentCourse,
  StudentCourseStats,
  professorLabel,
} from '../../data-access/student-courses.models';
import { CourseTagsComponent } from '../course-tags/course-tags.component';
import { CourseTeamAvatarsComponent } from '../course-team-avatars/course-team-avatars.component';
import { CourseTeamChipsComponent } from '../course-team-chips/course-team-chips.component';
import { StudentCourseHudComponent } from '../student-course-hud/student-course-hud.component';

export type StudentCourseCardView = ViewMode | 'summary';

/**
 * Student course card of "Mis Cursos".
 *
 * Displays all visible course information for the student:
 * - Course title, description, modality, and period
 * - Gamification stats HUD (lives, coins, XP and level)
 * - Teaching staff team displayed naturally without tables
 * - Action buttons to enter / continue the course and open its chat
 * - Telegram and Discord join links when that cohort has a group
 *
 * Framed like the teacher's course cards: the kit's `tpi-card tpi-studs` classes carry the
 * look (studs and hard shadow only in arcade), the same square layout serves both
 * appearances and the cohort color is only an accent, never a fill.
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    ExternalGroupsPanelComponent,
    CourseTagsComponent,
    CourseTeamAvatarsComponent,
    CourseTeamChipsComponent,
    StudentCourseHudComponent,
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './student-course-card.component.html',
  styleUrl: './student-course-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<StudentCourseCardView>('cards');
  readonly enterLabel = input.required<string>();
  readonly opensAdventure = input(false);
  readonly opened = output<string>();
  readonly chatOpened = output<string>();
  /** The student opens this course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  private readonly i18n = inject(I18nPort);

  protected readonly cardStats = computed<StudentCourseStats>(() => {
    return (
      this.course().stats ?? {
        lives: 5,
        maxLives: 5,
        coins: 0,
        xp: 0,
      }
    );
  });

  /** The whole card opens the chosen mode, except clicks on its own controls. */
  protected onCardClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (
      target?.closest(
        'a, button, generic-button, input, select, textarea, [role="dialog"], app-external-groups-panel',
      )
    ) {
      return;
    }
    const id = this.course().id;
    if (this.opensAdventure()) {
      this.openRoadmap.emit(id);
    } else {
      this.opened.emit(id);
    }
  }

  protected readonly modalityLabel = computed(() => {
    this.i18n.lang();
    const mod = (this.course().modality ?? '').toUpperCase();
    if (mod === 'VIRTUAL') return this.i18n.t('courses.modality.VIRTUAL');
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL')
      return this.i18n.t('courses.modality.PRESENTIAL');
    if (mod === 'HYBRID' || mod === 'HIBRIDA') return this.i18n.t('courses.modality.HYBRID');
    return this.course().modality ?? '';
  });

  /** Teachers that have a name or an email to show; the rest would render as ghosts. */
  protected readonly teamMembers = computed(() =>
    (this.course().professors ?? []).filter(prof => this.profLabel(prof) !== ''),
  );

  protected readonly profLabel = professorLabel;
}
