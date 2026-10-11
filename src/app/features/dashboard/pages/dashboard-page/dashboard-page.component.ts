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
  ],
  template: `
    <div class="home">
      <header class="home-head">
        <div class="home-titles">
          <generic-title [level]="1">{{ greeting() }}</generic-title>
          <generic-text [muted]="true">
            @if (isStudent()) {
              Área personal · Resumen de cursada y actividades pendientes.
            } @else {
              Área personal
            }
          </generic-text>
        </div>
        <div class="home-actions">
          <generic-button variant="ghost" size="sm" routerLink="/courses">
            Ver Mis Cursos
          </generic-button>
          @if (isStudent()) {
            <generic-button variant="primary" size="sm" routerLink="/challenges">
              Ir a Desafíos
            </generic-button>
          }
        </div>
      </header>

      @if (isStudent()) {
        @if (cohortsResource.isLoading()) {
          <generic-spinner label="Cargando tus cursos..." />
        } @else if (cohortsResource.error()) {
          <generic-callout tone="danger" title="No pudimos cargar tus cursos">
            <p>Probá de nuevo en unos segundos.</p>
            <generic-button variant="ghost" size="sm" (click)="cohortsResource.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else {
          <app-recent-courses [courses]="recentCourses()" (opened)="openCourse($event)" />
        }

        <app-home-timeline [activities]="timeline" />
      } @else {
        <generic-empty-state
          title="Tu inicio todavía no tiene resumen"
          description="Gestioná tus cursos desde Mis Cursos."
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
      gap: 1.5rem;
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
    const user = this.auth.currentUser();
    if (!user) return '¡Bienvenido!';
    return `¡Bienvenido, ${user.firstName} ${user.lastName}!`;
  });

  openCourse(cohortId: string): void {
    void this.router.navigate(['/roadmap/play', cohortId]);
  }
}
