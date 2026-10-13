import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap, type Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';

import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { CourseOverview } from '../../data-access/roadmap/roadmap.models';
import { BIOME_LABEL } from '../../ui/labels';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';

/**
 * Student entry point: My Courses (phase 4a of the move to nodes), the courses of the
 * `RoadmapStore` with their sections and nodes. Choosing one leads to the worlds hub
 * `/roadmap/play/:id` with the `courseCohortId` (one card per section with its biome) and from
 * there to the hexagonal world of each section (`/roadmap/play/:id/:sectionId`).
 */
@Component({
  selector: 'app-my-courses-page',
  standalone: true,
  imports: [
    TPipe,
    RouterLink,
    RoleSwitchComponent,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
  ],
  template: `
    <div class="rm-page">
      <div class="rm-bar">
        <h2 class="rm-bar-title title-font">{{ 'myCourses.bar' | t }}</h2>
        <div class="rm-bar-actions">
          <generic-button
            routerLink="/roadmap/student/avatar"
            variant="gold"
            size="sm"
            [title]="'myCourses.avatarTitle' | t"
          >
            {{ 'myCourses.avatar' | t }}
          </generic-button>
          <app-role-switch />
        </div>
      </div>

      <h1 class="rm-heading title-font">{{ 'myCourses.heading' | t }}</h1>
      <p class="rm-lead">{{ 'myCourses.lead' | t }}</p>

      <div class="rm-list" aria-live="polite">
        @if (loadState() === 'loading') {
          <div class="rm-state" aria-busy="true">
            <generic-spinner [label]="'myCourses.loading' | t" />
          </div>
        } @else if (loadState() === 'error') {
          <generic-empty-state
            [title]="'myCourses.errorTitle' | t"
            [description]="'myCourses.errorBody' | t"
          >
            <generic-button action variant="ghost" size="sm" (click)="load()">
              {{ 'myCourses.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else {
          @for (c of courses(); track c.courseCohortId) {
            <generic-card>
              <div class="course-card">
                <a class="course-link" [routerLink]="['/roadmap/play', c.courseCohortId]">
                  <div class="course-row">
                    <span class="course-cover" aria-hidden="true">{{ coverEmoji(c) }}</span>
                    <div class="course-info">
                      <p class="course-name">{{ c.name }}</p>
                      <p class="course-meta">
                        {{
                          (c.nodes === 1 ? 'myCourses.nodeOne' : 'myCourses.nodeMany')
                            | t: { n: c.nodes }
                        }}
                      </p>
                    </div>
                    <generic-badge tone="cyan">
                      {{
                        (c.sections === 1 ? 'myCourses.unitOne' : 'myCourses.unitMany')
                          | t: { n: c.sections }
                      }}
                    </generic-badge>
                  </div>
                </a>
                <generic-button
                  [routerLink]="['/ranking', c.courseCohortId]"
                  variant="secondary"
                  size="sm"
                >
                  {{ 'myCourses.ranking' | t }}
                </generic-button>
                <generic-button
                  [routerLink]="['/marketplace/course', c.courseCohortId]"
                  variant="gold"
                  size="sm"
                >
                  {{ 'myCourses.shop' | t }}
                </generic-button>
              </div>
            </generic-card>
          } @empty {
            <generic-empty-state
              [title]="'myCourses.emptyTitle' | t"
              [description]="'myCourses.emptyBody' | t"
            />
          }
        }
      </div>
    </div>
  `,
  styles: `
    .rm-state {
      display: flex;
      justify-content: center;
      padding: 3rem 1rem;
    }
    .course-link {
      display: block;
      flex: 1;
      min-width: 0;
      color: inherit;
      text-decoration: none;
    }
    .course-card {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .course-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .course-cover {
      font-size: 1.875rem;
    }
    .course-info {
      flex: 1;
      min-width: 0;
    }
    .course-name {
      overflow: hidden;
      font-weight: 600;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .course-link:hover .course-name {
      text-decoration: underline;
    }
    .course-meta {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
    .temp-demo-link {
      margin-top: 0.75rem;
      font-size: 0.8rem;
      text-align: center;
      opacity: 0.8;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyCoursesPageComponent {
  private readonly coursesService = inject(CoursesService);
  private readonly port = inject(RoadmapDataPort);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * The roadmap port's listCourses() answers 501 on purpose (listing courses is not
   * Roadmap's job). The student's courses come from Cursos (Tema 02):
   * GET /course/course-cohorts/me returns the active cohorts of the authenticated user for
   * every role, students included. Each course is completed with the real size of its
   * roadmap (one getRoadmap call per course).
   */
  readonly courses = signal<CourseOverview[]>([]);

  /** Whether the course list is loading, loaded, or failed to load. */
  readonly loadState = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    this.load();
  }

  /** (Re)loads the student's courses; a failure shows an error state, never "no courses". */
  load(): void {
    this.loadState.set('loading');
    this.coursesService
      .getMyCohorts('ACTIVE')
      .pipe(
        switchMap(cohorts =>
          cohorts.length === 0 ? of([]) : forkJoin(cohorts.map(cohort => this.overviewOf(cohort))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: courses => {
          this.courses.set(courses);
          this.loadState.set('ready');
        },
        error: (error: unknown) => {
          this.logger.error('My courses: failed to load the student cohorts', {
            status: httpStatusOf(error),
            slug: error instanceof ApiError ? error.slug : undefined,
            error,
          });
          this.courses.set([]);
          this.loadState.set('error');
        },
      });
  }

  private overviewOf(cohort: MyCohortSummary): Observable<CourseOverview> {
    const base = { courseCohortId: cohort.id, name: cohortDisplayName(cohort) };
    return this.port.getRoadmap(cohort.id).pipe(
      map(roadmap => ({
        ...base,
        sections: roadmap.sections.length,
        nodes: roadmap.sections.reduce((n, s) => n + s.activities.length, 0),
        firstBiome: roadmap.sections[0]?.biome,
      })),
      catchError(() => of({ ...base, sections: 0, nodes: 0 })),
    );
  }

  protected coverEmoji(c: CourseOverview): string {
    return BIOME_LABEL[c.firstBiome ?? 'Forest'].icon;
  }
}

/**
 * HTTP status of a failed request. The auth interceptor turns ProblemDetails
 * errors into `ApiError`, which carries the status in `problem.status`.
 */
function httpStatusOf(error: unknown): number | undefined {
  if (error instanceof ApiError) {
    return error.problem.status;
  }
  return error instanceof HttpErrorResponse ? error.status : undefined;
}
