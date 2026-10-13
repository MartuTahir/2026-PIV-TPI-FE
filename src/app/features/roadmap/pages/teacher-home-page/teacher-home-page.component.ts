import { TPipe } from '../../../../core/i18n';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { CourseOverview } from '../../data-access/roadmap/roadmap.models';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';
import { CohortFacade } from '../../../courses/data-access/cohort.facade';

import { GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

/**
 * Teacher home (phase 4a of the move to nodes): the courses with the size of their roadmap, from
 * the `RoadmapStore`. Links pass the `courseCohortId`. Creating and removing courses only works
 * with the mock: in production the courses come from Courses (Topic 02).
 */
@Component({
  selector: 'app-teacher-home-page',
  standalone: true,
  imports: [RouterLink, RoleSwitchComponent, GenericButton, GenericCard, GenericEmptyState, TPipe],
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

      <!-- Quick subject creation form -->
      <div class="rm-section">
        <generic-card>
          <div class="create-form">
            <input
              #n
              [placeholder]="'teacherHome.placeholder' | t"
              [attr.aria-label]="'teacherHome.nameAria' | t"
              class="create-input"
              (keydown.enter)="create(n.value); n.value = ''"
            />
            <generic-button size="sm" (click)="create(n.value); n.value = ''">
              {{ 'teacherHome.new' | t }}
            </generic-button>
          </div>
        </generic-card>
      </div>

      <!-- Subject list -->
      <div class="rm-list">
        @for (a of courses(); track a.courseCohortId) {
          <generic-card>
            <div class="subject-row">
              <div class="subject-info">
                <a [routerLink]="['/roadmap/teacher/build', a.courseCohortId]" class="subject-name">
                  {{ a.name }}
                </a>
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
                <generic-button
                  size="sm"
                  [routerLink]="['/roadmap/teacher/build', a.courseCohortId]"
                >
                  {{ 'teacherHome.edit' | t }}
                </generic-button>
                <generic-button
                  size="sm"
                  variant="green"
                  [routerLink]="['/roadmap/teacher/map', a.courseCohortId]"
                >
                  {{ 'teacherHome.map' | t }}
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
                  variant="magenta"
                  [attr.aria-label]="'teacherHome.removeAria' | t: { name: a.name }"
                  (click)="store.removeCourse(a.courseCohortId)"
                >
                  {{ 'teacherHome.remove' | t }}
                </generic-button>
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
    </div>
  `,
  styles: `
    .rm-section {
      margin-top: 1.5rem;
    }
    .create-form {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: stretch;
    }
    .create-input {
      flex: 1;
      padding: 0.375rem 0.625rem;
      border-radius: 0.25rem;
      font-size: 0.875rem;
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
    .subject-desc {
      margin-top: 0.125rem;
      font-size: 0.75rem;
      opacity: 0.7;
    }
    .temp-demo-link {
      margin-top: 0.75rem;
      font-size: 0.8rem;
      text-align: center;
      opacity: 0.8;
    }
    @media (min-width: 640px) {
      .create-form {
        flex-direction: row;
      }
    }
  `,
})
export class TeacherHomePageComponent {
  readonly store = inject(RoadmapStore);
  readonly cohortFacade = inject(CohortFacade);
  private readonly router = inject(Router);

  /**
   * listCourses() del port de Roadmap siempre da 501 a propósito
   * (courses.not-owned-by-roadmap: listar cursos no es responsabilidad de Roadmap).
   * La lista real de cohortes viene de Cursos/Tema 02; se completa con el tamaño
   * del roadmap (secciones/nodos) cuando Roadmap ya lo conoce.
   */
  readonly courses = computed<CourseOverview[]>(() => {
    const known = new Map(this.store.courses().map(c => [c.courseCohortId, c]));
    return this.cohortFacade.cohorts().map(
      cohort =>
        known.get(cohort.id) ?? {
          courseCohortId: cohort.id,
          name: cohort.courseBaseName,
          sections: 0,
          nodes: 0,
        },
    );
  });

  constructor() {
    this.store.loadCourses();
  }

  create(name: string): void {
    if (!name.trim()) return;
    this.store.createCourse(name, course => {
      void this.router.navigate(['/roadmap/teacher/build', course.courseCohortId]);
    });
  }
}
