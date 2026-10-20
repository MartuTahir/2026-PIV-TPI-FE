import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericCoinCounter,
  GenericDrawer,
  GenericIcon,
  GenericLevelBadge,
  GenericProgress,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import { StudentRowView } from '../../data-access/teacher-panel.view';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../../core/i18n';

/**
 * Everything the panel knows about one student (HU12), in a dialog: who they are, their challenges
 * passed and failed and how often their lives ran out, how their risk evolved and why they are in
 * their status. The table keeps only what is needed to scan the course, so it does not grow a
 * horizontal scroll.
 */
@Component({
  selector: 'app-teacher-panel-student-detail',
  imports: [
    OverlayFocusDirective,
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericCoinCounter,
    GenericDrawer,
    GenericIcon,
    GenericLevelBadge,
    GenericProgress,
    GenericXpBar,
    TPipe,
  ],
  templateUrl: './student-detail.component.html',
  styleUrl: './student-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelStudentDetailComponent {
  /** Student to show; the dialog is open while there is one. */
  readonly row = input<StudentRowView | null>(null);

  /** Emits when the user closes the dialog. */
  readonly closed = output<void>();

  /** Emitted when the teacher asks to send a manual reminder for this student. */
  readonly remind = output<StudentRowView>();
}
