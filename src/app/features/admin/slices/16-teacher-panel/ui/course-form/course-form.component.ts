import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

/** Shown when the form is sent without a course: the backend has no course list to pick from. */
export const COURSE_REQUIRED_MESSAGE = 'Indicá el curso del panel.';

/**
 * Course picker of the teacher panel (HU12). The Backoffice has no endpoint that lists courses,
 * so the course is typed by its identifier and the page navigates to its panel.
 */
@Component({
  selector: 'app-teacher-panel-course-form',
  imports: [GenericButton, GenericInput],
  templateUrl: './course-form.component.html',
  styleUrl: './course-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelCourseFormComponent {
  /** Course on screen; the field starts with it and follows it when the route changes. */
  readonly courseId = input<string | undefined>(undefined);

  /** Emits the trimmed identifier the user asked for. */
  readonly courseSelected = output<string>();

  readonly draft = linkedSignal(() => this.courseId() ?? '');
  readonly error = signal('');

  submit(event: Event): void {
    event.preventDefault();
    const course = this.draft().trim();
    if (course === '') {
      this.error.set(COURSE_REQUIRED_MESSAGE);
      return;
    }
    this.error.set('');
    this.courseSelected.emit(course);
  }
}
