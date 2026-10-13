import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { catchError, forkJoin, map, of, switchMap, type Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortStatus, MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import type { CourseOverview } from '../../data-access/roadmap/roadmap.models';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';

/** Statuses the teacher list reads, in the order they are shown. */
const COHORT_STATUS_ORDER: readonly CohortStatus[] = ['ACTIVE', 'DRAFT', 'ARCHIVED'];

/** A course of the teacher with the size of its roadmap and its Courses lifecycle status. */
interface TeacherCourse extends CourseOverview {
  status: CohortStatus;
}

/**
 * Teacher home: the teacher's courses with the size of their roadmap, taken from Courses
 * (Topic 02) — active, draft and archived. An active or draft course links to its roadmap map
 * (`/roadmap/teacher/course/:id`); an archived one is listed read-only. Courses are created in
 * Courses, so this screen never creates nor removes them.
 */
@Component({
  selector: 'app-teacher-home-page',
  standalone: true,
  imports: [
    RouterLink,
    RoleSwitchComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rm-page">
      <!-- Top bar with role and shortcuts -->
      <div class="rm-bar">
        <h2 class="rm-bar-title title-font">{{ 'teacherHome.bar' | t }}</h2>
        <div class="rm-bar-actions">
          <app-role-switch />
        </div>
      </div>

      <!-- Main title -->
      <h1 class="rm-heading title-font">{{ 'teacherHome.heading' | t }}</h1>
      <p class="rm-lead">{{ 'teacherHome.lead' | t }}</p>

      @switch (loadState()) {
        @case ('loading') {
          <div
            class="state-container"
            [attr.aria-label]="'teacherHome.loading' | t"
            aria-busy="true"
          >
            <generic-spinner [label]="'teacherHome.loading' | t" />
          </div>
        }
        @case ('error') {
          <generic-callout tone="danger" [title]="'teacherHome.errorTitle' | t">
            <p>{{ 'teacherHome.errorBody' | t }}</p>
            <generic-button action variant="ghost" size="sm" (click)="load()">
              {{ 'teacherHome.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        @default {
          <!-- Subject list -->
          <div class="rm-list">
            @for (a of courses(); track a.courseCohortId) {
              <generic-card>
                <div class="subject-row">
                  <div class="subject-info">
                    @if (isArchived(a)) {
                      <span class="subject-name subject-name--plain">{{ a.name }}</span>
                    } @else {
                      <a
                        [routerLink]="['/roadmap/teacher/course', a.courseCohortId]"
                        class="subject-name"
                      >
                        {{ a.name }}
                      </a>
                    }
                    <p class="subject-desc">
                      {{
                        (a.sections === 1 ? 'teacherHome.unitOne' : 'teacherHome.unitMany')
                          | t: { n: a.sections }
                      }}
                      ·
                      {{
                        (a.nodes === 1 ? 'teacherHome.nodeOne' : 'teacherHome.nodeMany')
                          | t: { n: a.nodes }
                      }}
                    </p>
                  </div>

                  <div class="rm-bar-actions">
                    <generic-badge [tone]="statusTone(a.status)" appearance="solid" size="sm">
                      {{ statusLabel(a.status) | t }}
                    </generic-badge>

                    @if (!isArchived(a)) {
                      <generic-button
                        size="sm"
                        [routerLink]="['/roadmap/teacher/course', a.courseCohortId]"
                      >
                        {{ 'teacherHome.edit' | t }}
                      </generic-button>
                      <generic-button
                        size="sm"
                        variant="gold"
                        [routerLink]="['/roadmap/badges', a.courseCohortId]"
                      >
                        {{ 'teacherHome.badges' | t }}
                      </generic-button>
                      <generic-button
                        size="sm"
                        variant="secondary"
                        [routerLink]="['/roadmap/teacher/progress', a.courseCohortId]"
                      >
                        {{ 'groupProgress.openFromCourse' | t }}
                      </generic-button>
                    }
                  </div>
                </div>
              </generic-card>
            } @empty {
              <generic-empty-state
                [title]="'teacherHome.emptyTitle' | t"
                [description]="'teacherHome.emptyBody' | t"
              />
            }
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .state-container {
      display: flex;
      justify-content: center;
      padding: 2rem;
    }
    .subject-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .subject-info {
      flex: 1;
      min-width: 0;
    }
    .subject-name {
      display: block;
      overflow: hidden;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--accent-primary);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .subject-name:hover {
      text-decoration: underline;
    }
    .subject-name--plain {
      color: var(--tpi-text);
    }
    .subject-desc {
      margin-top: 0.125rem;
      font-size: 0.75rem;
      opacity: 0.7;
    }
  `,
})
export class TeacherHomePageComponent {
  private readonly coursesService = inject(CoursesService);
  private readonly port = inject(RoadmapDataPort);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  /** Teacher's courses with the real size of their roadmap. */
  readonly courses = signal<TeacherCourse[]>([]);

  /** Whether the course list is loading, loaded, or failed to load. */
  readonly loadState = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    this.load();
  }

  /**
   * (Re)loads the teacher's courses. The courses come from Courses (Topic 02): the roadmap
   * port's `listCourses()` answers 501 on purpose, so the list is read from `/course` instead.
   * Active, draft and archived cohorts are merged and each one is completed with the real size
   * of its roadmap (one `getRoadmap` call per course — a course without roadmap shows 0).
   */
  load(): void {
    this.loadState.set('loading');
    forkJoin(COHORT_STATUS_ORDER.map(status => this.coursesService.getMyCohorts(status)))
      .pipe(
        map(groups => dedupeById(groups.flat())),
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
        error: () => {
          this.courses.set([]);
          this.loadState.set('error');
        },
      });
  }

  private overviewOf(cohort: MyCohortSummary): Observable<TeacherCourse> {
    const base = {
      courseCohortId: cohort.id,
      name: cohortDisplayName(cohort),
      status: cohort.status,
    };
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

  protected isArchived(course: TeacherCourse): boolean {
    return course.status === 'ARCHIVED';
  }

  protected statusLabel(status: CohortStatus): string {
    const key = `courses.status.${status}`;
    return this.i18n.has(key) ? key : status;
  }

  protected statusTone(status: CohortStatus): 'green' | 'gold' | 'neutral' {
    switch (status) {
      case 'ACTIVE':
        return 'green';
      case 'DRAFT':
        return 'gold';
      default:
        return 'neutral';
    }
  }
}

/** Keeps the first occurrence of every cohort, preserving the status order. */
function dedupeById(cohorts: MyCohortSummary[]): MyCohortSummary[] {
  const seen = new Map<string, MyCohortSummary>();
  for (const cohort of cohorts) {
    if (!seen.has(cohort.id)) {
      seen.set(cohort.id, cohort);
    }
  }
  return [...seen.values()];
}
