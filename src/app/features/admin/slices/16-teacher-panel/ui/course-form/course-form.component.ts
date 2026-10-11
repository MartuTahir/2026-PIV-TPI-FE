import {
  ChangeDetectionStrategy,
  Component,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericInput, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

/** Shown when the form is sent with the course field empty. */
export const COURSE_REQUIRED_MESSAGE = 'Indicá el curso del panel.';

/** Shown when the form is sent from the list without picking a course. */
export const COURSE_NOT_PICKED_MESSAGE = 'Elegí un curso de la lista.';

/** How the course is given: picked from the user's courses, or typed by its identifier. */
export type CourseFormMode = 'list' | 'typed';

/**
 * Course picker of the teacher panel (HU12). With the user's own courses it offers them in a list;
 * without them (an ADMIN who teaches none, or a list that could not be read) the course is typed by
 * its identifier, as before. Typing stays one click away from the list, because an ADMIN may look
 * at a course that is not theirs.
 */
@Component({
  selector: 'app-teacher-panel-course-form',
  imports: [GenericButton, GenericInput, GenericSelect],
  templateUrl: './course-form.component.html',
  styleUrl: './course-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelCourseFormComponent {
  /** Course on screen; the field starts with it and follows it when the route changes. */
  readonly courseId = input<string | undefined>(undefined);

  /** The user's courses to pick from; empty leaves only the typed identifier. */
  readonly courses = input<GenericSelectOption[]>([]);

  /** Emits the trimmed identifier the user asked for. */
  readonly courseSelected = output<string>();

  /**
   * The list when there is one and the course on screen is in it (or there is none yet). A course
   * that is not in the list, typed by an ADMIN, keeps the typed field so it stays visible.
   */
  readonly mode = linkedSignal<CourseFormMode>(() => {
    const options = this.courses();
    const current = this.courseId();
    if (options.length === 0) {
      return 'typed';
    }
    return !current || options.some(option => option.value === current) ? 'list' : 'typed';
  });

  readonly draft = linkedSignal(() => this.courseId() ?? '');

  /** Course picked in the list; it follows the course on screen when the list has it. */
  readonly picked = linkedSignal(() => {
    const current = this.courseId();
    return current && this.courses().some(option => option.value === current) ? current : '';
  });

  readonly error = signal('');

  /** Moves between the list and the typed identifier; only offered when there is a list. */
  switchMode(): void {
    this.mode.set(this.mode() === 'list' ? 'typed' : 'list');
    this.error.set('');
  }

  submit(event: Event): void {
    event.preventDefault();
    const fromList = this.mode() === 'list';
    const course = (fromList ? this.picked() : this.draft()).trim();
    if (course === '') {
      this.error.set(fromList ? COURSE_NOT_PICKED_MESSAGE : COURSE_REQUIRED_MESSAGE);
      return;
    }
    this.error.set('');
    this.courseSelected.emit(course);
  }
}
