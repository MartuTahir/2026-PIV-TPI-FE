import { ChangeDetectionStrategy } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap, type Observable } from 'rxjs';

import { GenericBadge, GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { CourseOverview } from '../../data-access/roadmap/roadmap.models';
import { BIOME_LABEL } from '../../ui/labels';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';
import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from '../../../accounting/data-access/course-http/course-enrollments-api.service';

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
    RouterLink,
    RoleSwitchComponent,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
  ],
  template: `
    <div class="rm-page">
      <div class="rm-bar">
        <h2 class="rm-bar-title title-font">MIS CLASES</h2>
        <div class="rm-bar-actions">
          <generic-button
            routerLink="/roadmap/student/avatar"
            variant="gold"
            size="sm"
            title="Personalizar tu avatar"
          >
            🧍 Mi avatar
          </generic-button>
          <app-role-switch />
        </div>
      </div>

      <h1 class="rm-heading title-font">🎓 Mis clases</h1>
      <p class="rm-lead">Elegí una clase para ver sus mundos y entrar a sus unidades.</p>

      <div class="rm-list">
        @for (c of courses(); track c.courseCohortId) {
          <generic-card>
            <div class="course-card">
              <a class="course-link" [routerLink]="['/roadmap/play', c.courseCohortId]">
                <div class="course-row">
                  <span class="course-cover" aria-hidden="true">{{ coverEmoji(c) }}</span>
                  <div class="course-info">
                    <p class="course-name">{{ c.name }}</p>
                    <p class="course-meta">{{ c.nodes }} {{ c.nodes === 1 ? 'nodo' : 'nodos' }}</p>
                  </div>
                  <generic-badge tone="cyan">
                    {{ c.sections }} {{ c.sections === 1 ? 'unidad' : 'unidades' }}
                  </generic-badge>
                </div>
              </a>
              <generic-button
                [routerLink]="['/marketplace/course', c.courseCohortId]"
                variant="gold"
                size="sm"
              >
                Abrir vitrina
              </generic-button>
            </div>
          </generic-card>
        } @empty {
          <generic-empty-state
            title="Aún no hay clases disponibles"
            description="Pedile a tu profesor que cree la primera 👆"
          />
        }
      </div>
    </div>
  `,
  styles: `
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
  private readonly enrollmentsApi = inject(CourseEnrollmentsApiService);
  private readonly port = inject(RoadmapDataPort);

  /**
   * listCourses() del port de Roadmap siempre da 501 a propósito
   * (courses.not-owned-by-roadmap: listar cursos no es responsabilidad de Roadmap).
   * Cursos/Tema 02 no tiene un endpoint de cohortes "mías" para STUDENT (course-cohorts/me
   * es solo GESTOR/PROFESSOR) — la lista real del alumno sale de sus inscripciones
   * (GET /course/enrollments/me), completada con el tamaño real del roadmap de cada una
   * (una llamada a getRoadmap por curso, no el listCourses() bloqueado).
   */
  readonly courses = signal<CourseOverview[]>([]);

  constructor() {
    this.enrollmentsApi
      .getMyEnrollments()
      .pipe(
        switchMap(enrollments =>
          enrollments.length === 0
            ? of([])
            : forkJoin(enrollments.map(enrollment => this.overviewOf(enrollment))),
        ),
        catchError(() => of([])),
      )
      .subscribe(courses => this.courses.set(courses));
  }

  private overviewOf(enrollment: BackendCourseEnrollment): Observable<CourseOverview> {
    const base = { courseCohortId: enrollment.cohortId, name: enrollment.courseBaseName };
    return this.port.getRoadmap(enrollment.cohortId).pipe(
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
