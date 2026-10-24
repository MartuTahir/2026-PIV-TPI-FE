import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import {
  MANAGE_MARKET_SECTION_PATHS,
  ManageMarketHeaderComponent,
  ManageMarketSection,
} from '../../ui/manage-market-header/manage-market-header.component';

/**
 * Data boundary of the professor market header: the course name from the cohort context, the
 * professor's courses from Courses, and the navigation when another course is picked. Switching
 * course keeps the section in view, as the student market does.
 */
@Component({
  selector: 'app-manage-market-nav',
  imports: [ManageMarketHeaderComponent],
  template: `
    <app-manage-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [section]="section()"
      [courses]="data.courses()"
      [coursesLoading]="data.assigned.isLoading()"
      (courseChange)="changeCourse($event)"
    />
  `,
  styles: ':host { display: block; min-width: 0; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageMarketNavComponent {
  private readonly router = inject(Router);
  protected readonly data = inject(MarketHeaderDataService);

  readonly courseId = input.required<string>();
  readonly section = input.required<ManageMarketSection>();

  protected readonly courseName = inject(CourseMarketContextService).courseName(() =>
    this.courseId(),
  );

  protected changeCourse(id: string): void {
    const path = MANAGE_MARKET_SECTION_PATHS[this.section()];
    void this.router.navigate(['/marketplace/manage', id, ...(path ? [path] : [])]);
  }
}
