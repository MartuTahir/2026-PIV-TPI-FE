import { ChangeDetectionStrategy, Component, Injector, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseStatsService } from '../../../accounting/data-access/course-stats.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { TimelineActivity, toRecentCourseCard } from '../../data-access/dashboard-home.models';
import { DashboardService } from '../../data-access/dashboard.service';
import { HomeTimelineComponent } from '../../ui/home-timeline/home-timeline.component';
import { RecentCoursesComponent } from '../../ui/recent-courses/recent-courses.component';

/**
 * Home (`/dashboard`), the landing page of every role.
 *
 * Students get the `screen-dashboard-alumno` redesign: their active cohorts
 * (GET /course/course-cohorts/me) and the deadline timeline, which stays
 * empty until its backend contract exists. Professors, gestors and admins
 * have no home summary yet, so they only get the greeting and a way into
 * their courses; the student content (and its request) is never used for them.
 */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericText,
    GenericTitle,
    HomeTimelineComponent,
    RecentCoursesComponent,
    TPipe,
  ],
  template: `
    <div class="home">
      <header class="home-head">
        <div class="home-titles">
          <generic-title [level]="1">{{ greeting() }}</generic-title>
          <generic-text [muted]="true">
            @if (isStudent()) {
              {{ 'dashboard.subtitleStudent' | t }}
            } @else {
              {{ 'dashboard.subtitle' | t }}
            }
          </generic-text>
        </div>
        <div class="home-actions">
          <generic-button variant="ghost" size="sm" routerLink="/courses">
            {{ 'dashboard.viewCourses' | t }}
          </generic-button>
        </div>
      </header>

      @if (isStudent()) {
        @if (cohortsResource.isLoading()) {
          <generic-spinner [label]="'dashboard.loadingCourses' | t" />
        } @else if (cohortsResource.error()) {
          <generic-callout tone="danger" [title]="'dashboard.loadErrorTitle' | t">
            <p>{{ 'dashboard.loadErrorHint' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="cohortsResource.reload()">
              {{ 'dashboard.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else {
          <app-recent-courses
            [courses]="recentCourses()"
            (opened)="openCourse($event)"
            (openRoadmap)="openRoadmap($event)"
          />
        }

        <app-home-timeline [activities]="timeline" />
      } @else {
        <generic-empty-state
          [title]="'dashboard.emptyTitle' | t"
          [description]="'dashboard.emptyDescription' | t"
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .home {
      display: grid;
      gap: var(--page-gap);
    }

    .home-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5rem;
      flex-wrap: wrap;
      padding-bottom: 0.75rem;
      border-bottom: var(--border-width) solid var(--tpi-border);
    }

    .home-titles {
      display: grid;
      gap: 0.35rem;
    }

    .home-actions {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPageComponent {
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nPort);

  /** Session claims (`STUDENT`), not the legacy `AuthService.roles()` names. */
  readonly isStudent = computed(() => this.tokenStore.hasAnyRole(['STUDENT']));

  readonly cohortsResource = inject(DashboardService).activeCohorts(this.isStudent);

  readonly recentCourses = computed(() => {
    const cohorts = this.cohortsResource.value()?.content ?? [];
    // Read lazily so only students trigger the accounting load.
    const stats = this.isStudent() ? this.injector.get(CourseStatsService).statsByCourse() : null;
    return cohorts.map(c => toRecentCourseCard(c, stats?.get(c.id) ?? null));
  });

  /** No deadlines contract yet: the timeline renders its empty state. */
  readonly timeline: readonly TimelineActivity[] = [];

  readonly greeting = computed(() => {
    this.i18n.lang();
    const user = this.auth.currentUser();
    if (!user) return this.i18n.t('dashboard.greeting');
    return this.i18n.t('dashboard.greetingNamed', { name: `${user.firstName} ${user.lastName}` });
  });

  openCourse(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId, 'general']);
  }

  /** Opens the course in Adventure Mode (the 3D roadmap) straight from its card. */
  openRoadmap(cohortId: string): void {
    void this.router.navigate(['/roadmap/play', cohortId]);
  }
}
