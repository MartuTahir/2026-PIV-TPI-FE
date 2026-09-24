import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { CourseOverview } from '../../data-access/roadmap/roadmap.models';
import { BIOME_LABEL } from '../../ui/labels';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';

import { GenericBadge, GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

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
        @for (c of store.courses(); track c.courseCohortId) {
          <a class="course-link" [routerLink]="['/roadmap/play', c.courseCohortId]">
            <generic-card>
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
            </generic-card>
          </a>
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
      color: inherit;
      text-decoration: none;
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
  `,
})
export class MyCoursesPageComponent {
  readonly store = inject(RoadmapStore);

  constructor() {
    // Loaded on entering: the teacher writes to the same store, so each visit sees the last save.
    this.store.loadCourses();
  }

  protected coverEmoji(c: CourseOverview): string {
    return BIOME_LABEL[c.firstBiome ?? 'Forest'].icon;
  }
}
