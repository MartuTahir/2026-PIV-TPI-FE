import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericInput, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

/** Shown when the typed field is sent with the course empty. */
export const COURSE_REQUIRED_MESSAGE = 'Indicá el curso del panel.';

/** Under the typed field: there is no button, so it says how the panel opens. */
export const COURSE_TYPED_HINT = 'El panel se abre al completar el identificador, o con Enter.';

/** Under the list: a course chosen opens its panel by itself, so it says so (WCAG 3.2.2). */
export const COURSE_PICKED_HINT = 'El panel se abre al elegir el curso.';

/**
 * Pause after the last key, or the last change of the list, before a course opens its panel. The
 * closed select of the browser fires a change for every arrow key, and a panel opened for each step
 * of the way would be a change of context the user did not ask for (WCAG 3.2.2).
 */
export const COURSE_APPLY_DELAY_MS = 500;

/**
 * A course is identified by a UUID (T02). Only a complete one is worth asking the panel for: one
 * that is still being typed would answer 404.
 */
const COURSE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How the course is given: picked from the user's courses, or typed by its identifier. */
export type CourseFormMode = 'list' | 'typed';

/**
 * Course picker of the teacher panel (HU12). With the cohorts T02 lists for the user (their own,
 * or every one for an ADMIN) it offers them in a list; without them (the user has none, or the list
 * could not be read) the course is typed by its identifier, as before. Typing stays one click away
 * from the list, because it is one page of cohorts: one beyond it can only be asked for by its
 * identifier.
 *
 * There is no button to confirm: a course picked from the list opens its panel when the picks
 * pause, and a typed identifier opens it when it is complete and the typing pauses, or at once with
 * Enter.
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
   * that is not in the list (beyond its first page, or typed by hand), keeps the typed field so it
   * stays visible.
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

  protected readonly typedHint = COURSE_TYPED_HINT;

  protected readonly pickedHint = COURSE_PICKED_HINT;

  /**
   * Last course sent. A pause that ends after Enter already sent the same identifier does not send
   * it twice. It starts again when the route moves to another course.
   */
  private readonly sent = linkedSignal<string | undefined, string>({
    source: () => this.courseId(),
    computation: () => '',
  });

  /**
   * Course picked in the list that has not opened its panel yet. It starts again when the route
   * moves to another course, so a pick that was overtaken is not opened.
   */
  private readonly pending = linkedSignal<string | undefined, string>({
    source: () => this.courseId(),
    computation: () => '',
  });

  /**
   * Opens the course picked in the list once the picks have stopped. Picking another one restarts
   * the wait, and closing the form, moving to the typed field or to another course cancels it. The
   * course already on screen is not asked for again, as with the typed identifier.
   */
  private readonly openPickedCourse = effect(onCleanup => {
    const course = this.pending();
    if (course === '' || course === this.courseId()) {
      return;
    }
    const timer = setTimeout(() => this.send(course), COURSE_APPLY_DELAY_MS);
    onCleanup(() => clearTimeout(timer));
  });

  /**
   * Opens the panel by itself once a complete identifier has stopped changing. Typing again, or
   * closing the form, cancels the wait; the course already on screen or already sent is not asked
   * for again.
   */
  private readonly openTypedCourse = effect(onCleanup => {
    const typed = this.draft().trim();
    const alreadyThere = typed === this.courseId() || typed === this.sent();
    if (this.mode() !== 'typed' || !COURSE_ID_PATTERN.test(typed) || alreadyThere) {
      return;
    }
    const timer = setTimeout(() => this.send(typed), COURSE_APPLY_DELAY_MS);
    onCleanup(() => clearTimeout(timer));
  });

  /** Moves between the list and the typed identifier; only offered when there is a list. */
  switchMode(): void {
    this.mode.set(this.mode() === 'list' ? 'typed' : 'list');
    this.pending.set('');
    this.error.set('');
  }

  /** A course chosen in the list opens its panel once the picks pause. */
  pick(course: string): void {
    this.picked.set(course);
    this.pending.set(course.trim());
  }

  /** Typing takes back the message of an empty field. */
  type(value: string): void {
    this.draft.set(value);
    this.error.set('');
  }

  /** Enter in the typed field: opens the panel of what was typed without waiting for the pause. */
  submit(event: Event): void {
    event.preventDefault();
    const course = this.draft().trim();
    if (course === '') {
      this.error.set(COURSE_REQUIRED_MESSAGE);
      return;
    }
    this.send(course);
  }

  private send(course: string): void {
    this.pending.set('');
    this.sent.set(course);
    this.error.set('');
    this.courseSelected.emit(course);
  }
}
