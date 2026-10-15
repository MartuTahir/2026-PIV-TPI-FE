import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import {
  StudentCourse,
  StudentProfessor,
  professorInitial,
  professorLabel,
} from '../../data-access/student-courses.models';
import { CourseTagsComponent } from '../course-tags/course-tags.component';
import { CourseTeamChipsComponent } from '../course-team-chips/course-team-chips.component';
import { StudentCourseHudComponent } from '../student-course-hud/student-course-hud.component';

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
    GenericBadge,
    GenericButton,
    GenericIcon,
    ExternalGroupsPanelComponent,
    CourseTagsComponent,
    CourseTeamChipsComponent,
    StudentCourseHudComponent,
    TPipe,
  ],
  templateUrl: './student-course-card.component.html',
  styleUrl: './student-course-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<ViewMode>('cards');
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();

  private readonly i18n = inject(I18nPort);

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

  private readonly teamLabels = computed(() =>
    this.teamMembers().map(prof => this.profLabel(prof)),
  );

  protected readonly teamNames = computed(() => this.teamLabels().join(', '));

  /** "Ana, Beto +1": the first two names and how many more there are. */
  protected readonly teamSummary = computed(() => {
    const names = this.teamLabels();
    const rest = names.length - 2;
    return names.slice(0, 2).join(', ') + (rest > 0 ? ` +${rest}` : '');
  });

  protected readonly profLabel = professorLabel;
  protected readonly profInitial = professorInitial;

  protected isProfCurrentUser(prof: StudentProfessor): boolean {
    return Boolean(prof.isCurrentUser);
  }
}
