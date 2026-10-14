import { Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterOutlet } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapCourseStatusComponent } from '../../embeds/course-status/roadmap-course-status.component';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';

/**
 * Map of a course roadmap for the teacher (`teacher/course/:id/map`). The nodes of each unit are
 * edited inside its section, in the course content of Courses; this page draws the whole roadmap
 * as a tree and is reached from there («Ver mapa»). It opens the course and syncs it with Courses
 * like the course content does (`RoadmapCourseStatusComponent`), and leads back to the course.
 */
@Component({
  selector: 'app-course-editor-page',
  standalone: true,
  imports: [
    RouterLink,
    RouterOutlet,
    RoadmapCourseStatusComponent,
    RoleSwitchComponent,
    GenericBadge,
    GenericButton,
    TPipe,
  ],
  template: `
    <div class="rm-page">
      <div class="rm-bar">
        <generic-button variant="ghost" size="sm" [routerLink]="courseLink()">
          {{ 'courseEditor.backToCourse' | t }}
        </generic-button>
        <div class="rm-bar-actions">
          <app-role-switch />
        </div>
      </div>

      <header class="editor-head">
        <h1 class="editor-title title-font">
          🗺️ {{ courseName() || store.roadmap()?.name || ('courseEditor.newCourse' | t) }}
        </h1>
        <div class="editor-counts">
          <generic-badge tone="cyan">
            {{ 'courseEditor.unitsBadge' | t: { n: counts().sections } }}
          </generic-badge>
          <generic-badge tone="cyan">
            {{ 'courseEditor.nodesBadge' | t: { n: counts().nodes } }}
          </generic-badge>
          <generic-badge tone="cyan">
            {{ 'courseEditor.prereqBadge' | t: { n: counts().prerequisites } }}
          </generic-badge>
        </div>
        <a class="manage-units" [routerLink]="courseLink()">
          {{ 'courseEditor.editInCourse' | t }}
        </a>
      </header>

      <app-roadmap-course-status [courseCohortId]="courseCohortId()" />

      <div class="editor-view">
        <router-outlet />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .editor-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .editor-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--accent-primary);
    }
    .editor-counts {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .manage-units {
      margin-left: auto;
      font-size: 0.875rem;
      color: var(--accent-primary);
    }
    .editor-view {
      margin-top: 1rem;
    }
  `,
})
export class CourseEditorPageComponent {
  readonly store = inject(RoadmapStore);
  private readonly route = inject(ActivatedRoute);
  private readonly coursesService = inject(CoursesService);

  /** Course of the route; reading it as a signal keeps the page right if only `:id` changes. */
  readonly courseCohortId = toSignal(
    this.route.paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  /**
   * Course name from Courses (Topic 02), which is where the display name lives: the roadmap
   * contract carries none, so `store.roadmap()?.name` is only the course id. Empty until it
   * arrives (or when Courses does not answer), so the header falls back to the id.
   */
  readonly courseName = toSignal(
    toObservable(this.courseCohortId).pipe(
      switchMap(id =>
        id
          ? this.coursesService.getCohortById(id).pipe(
              map(cohort => cohortDisplayName(cohort)),
              catchError(() => of('')),
            )
          : of(''),
      ),
    ),
    { initialValue: '' },
  );

  readonly counts = computed(() => {
    const sections = this.store.sections();
    return {
      sections: sections.length,
      nodes: sections.reduce((n, s) => n + s.activities.length, 0),
      prerequisites: this.store.connections().length,
    };
  });

  /** Course content in Courses, where the nodes of each unit are edited and the map is opened from. */
  courseLink(): string[] {
    return ['/courses', this.courseCohortId(), 'general'];
  }
}
