import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericLevelBadge,
  GenericProgress,
} from '@2026-p4-fe/ui';

import {
  STUDENT_PAGE_SIZE,
  StudentRowView,
  pageWindow,
} from '../../data-access/teacher-panel.view';

/**
 * Students of the teacher panel (HU12), one per row: who they are, how many challenges they
 * passed, when they last acted and their academic status, plus their lives and XP when the
 * backend sends them. The columns of lives and XP only appear when some student has the value.
 *
 * It is a table of its own because the kit table prints plain text only, and these rows hold bars,
 * hearts and badges. Everything inside a row still comes from the kit.
 */
@Component({
  selector: 'app-teacher-panel-student-table',
  imports: [GenericAvatar, GenericBadge, GenericButton, GenericLevelBadge, GenericProgress],
  templateUrl: './student-table.component.html',
  styleUrl: './student-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelStudentTableComponent {
  /** Every student to list, already filtered and in the order to show them. */
  readonly rows = input.required<StudentRowView[]>();

  readonly pageSize = input(STUDENT_PAGE_SIZE);

  /**
   * Page asked for. Whenever the list changes (another filter, another course) it starts again at
   * the first page, so a page that no longer exists never leaves the table empty.
   */
  readonly requestedPage = linkedSignal<StudentRowView[], number>({
    source: this.rows,
    computation: () => 1,
  });

  readonly window = computed(() =>
    pageWindow(this.requestedPage(), this.pageSize(), this.rows().length),
  );

  readonly pageRows = computed(() => {
    const { from, to } = this.window();
    return this.rows().slice(Math.max(from - 1, 0), to);
  });

  readonly showLives = computed(() => this.rows().some(row => row.livesRemaining !== null));
  readonly showXp = computed(() => this.rows().some(row => row.xpText !== null));

  readonly hasPrevious = computed(() => this.window().page > 1);
  readonly hasNext = computed(() => this.window().page < this.window().pageCount);

  readonly summary = computed(() => {
    const { from, to } = this.window();
    return `Mostrando ${from}–${to} de ${this.rows().length} alumnos`;
  });

  previous(): void {
    this.requestedPage.set(this.window().page - 1);
  }

  next(): void {
    this.requestedPage.set(this.window().page + 1);
  }
}
