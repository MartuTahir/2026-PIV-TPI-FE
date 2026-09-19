import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CoursesService } from '../../data-access/courses.service';
import { Course } from '../../data-access/courses.models';

/**
 * Smart component for listing courses.
 */
@Component({
  selector: 'app-course-list-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="course-list">
      <h2>Courses</h2>
      @if (courses().length === 0) {
        <p>No courses found.</p>
      } @else {
        <ul>
          @for (course of courses(); track course.id) {
            <li>{{ course.name }} - {{ course.status }}</li>
          }
        </ul>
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
export class CourseListPageComponent implements OnInit {
  private readonly coursesService = inject(CoursesService);

  /** Signal holding the list of courses. */
  readonly courses = signal<Course[]>([]);

  ngOnInit(): void {
    this.coursesService.getAll().subscribe(data => this.courses.set(data));
  }
}
