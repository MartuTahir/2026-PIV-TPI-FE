import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericLevelBadge,
  GenericModal,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { StudentRowView } from '../../data-access/teacher-panel.view';

/** Said where the backend does not send a figure yet, so a missing value is never read as zero. */
export const NOT_AVAILABLE_YET = 'Todavía no disponible';

/**
 * Everything the panel knows about one student (HU12), in a dialog: who they are, their challenges
 * passed and failed, lives, XP and level, how their risk evolved and why they are in their status.
 * The table keeps only what is needed to scan the course, so it does not grow a horizontal scroll.
 * Lives, XP and level are shown when the backend sends them and say so when it does not.
 */
@Component({
  selector: 'app-teacher-panel-student-detail',
  imports: [GenericAvatar, GenericBadge, GenericLevelBadge, GenericModal, GenericProgress],
  templateUrl: './student-detail.component.html',
  styleUrl: './student-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelStudentDetailComponent {
  /** Student to show; the dialog is open while there is one. */
  readonly row = input<StudentRowView | null>(null);

  /** Emits when the user closes the dialog. */
  readonly closed = output<void>();

  readonly notAvailable = NOT_AVAILABLE_YET;
}
