import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericCard } from '@2026-p4-fe/ui';

import { StudentCourse } from '../../data-access/student-courses.models';

/** Minimal student course card with a single link to the course. */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [GenericCard],
  templateUrl: './student-course-card.component.html',
  styleUrl: './student-course-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly opened = output<string>();

  protected openCourse(event: MouseEvent): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    this.opened.emit(this.course().id);
  }
}
