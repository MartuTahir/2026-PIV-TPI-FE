import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCard } from '@2026-p4-fe/ui';

import { StudentCourse } from '../../data-access/student-courses.models';

/**
 * Minimal student course card with a single link to the course. The link opens the
 * mode the student chose: the course detail, or Adventure Mode (the 3D roadmap).
 */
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
  readonly opensAdventure = input(false);
  readonly opened = output<string>();
  /** The student opens this course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  /** Real destination, so a new tab or a copied link opens the same mode. */
  protected readonly courseHref = computed(() =>
    this.opensAdventure() ? `/roadmap/play/${this.course().id}` : `/courses/${this.course().id}`,
  );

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
    const id = this.course().id;
    if (this.opensAdventure()) {
      this.openRoadmap.emit(id);
    } else {
      this.opened.emit(id);
    }
  }
}
