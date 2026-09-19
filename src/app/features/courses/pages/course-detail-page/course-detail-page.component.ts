import { Component, ChangeDetectionStrategy, inject, signal, input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CoursesService } from '../../data-access/courses.service';
import { Course } from '../../data-access/courses.models';

/**
 * Smart component for course details.
 */
@Component({
  selector: 'app-course-detail-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="course-detail">
      @if (course()) {
        <h2>{{ course()?.name }}</h2>
        <p>{{ course()?.description }}</p>
      } @else {
        <p>Loading course details...</p>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseDetailPageComponent implements OnInit {
  private readonly coursesService = inject(CoursesService);

  /** The course ID input from the router. */
  readonly courseId = input<string>();

  /** Signal holding the course data. */
  readonly course = signal<Course | null>(null);

  ngOnInit(): void {
    const id = this.courseId();
    if (id) {
      this.coursesService.getById(id).subscribe(data => this.course.set(data));
    }
  }
}
