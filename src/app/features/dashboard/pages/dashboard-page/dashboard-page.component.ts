import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericButton, GenericText, GenericTitle } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { EXAMPLE_RECENT_COURSES, EXAMPLE_TIMELINE } from '../../data-access/dashboard-home.example';
import { HomeTimelineComponent } from '../../ui/home-timeline/home-timeline.component';
import { RecentCoursesComponent } from '../../ui/recent-courses/recent-courses.component';

/**
 * Student home (`screen-dashboard-alumno` redesign mock).
 *
 * Container: greets the authenticated student, links to My Courses and
 * Challenges, and passes the home snapshot down to the presentational
 * sections. The snapshot is example data until the dashboard backend
 * contract exists (see `dashboard-home.example.ts`).
 */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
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
            Área personal · Resumen de cursada y actividades pendientes.
          </generic-text>
        </div>
        <div class="home-actions">
          <generic-button variant="ghost" size="sm" routerLink="/courses">
            Ver Mis Cursos
          </generic-button>
          <generic-button variant="primary" size="sm" routerLink="/challenges">
            Ir a Desafíos
          </generic-button>
        </div>
      </header>

      <app-recent-courses [courses]="recentCourses" (opened)="openCourses()" />

      <app-home-timeline [activities]="timeline" />
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .home {
      display: grid;
      gap: 2rem;
      max-width: 78rem;
      margin: 0 auto;
    }

    .home-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      flex-wrap: wrap;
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
  private readonly router = inject(Router);

  readonly recentCourses = EXAMPLE_RECENT_COURSES;
  readonly timeline = EXAMPLE_TIMELINE;

  readonly greeting = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return '¡Bienvenido!';
    return `¡Bienvenido, ${user.firstName} ${user.lastName}!`;
  });

  openCourses(): void {
    void this.router.navigate(['/courses']);
  }
}
