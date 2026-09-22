import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoreService } from '../../data-access/educa/store.service';
import type { Subject, Biome } from '../../data-access/educa/models';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';

import { GenericBadge, GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

/**
 * Student entry point: My Courses (list of subjects from the `StoreService`, the
 * ones created by the teacher in /profesor). Choosing one leads to the worlds hub
 * `/roadmap/play/:id` (one card per section with its biome) and from there to the hexagonal
 * world of each section (`/roadmap/play/:id/:sectionId`).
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
        @for (c of courses(); track c.id) {
          <a class="course-link" [routerLink]="['/roadmap/play', c.id]">
            <generic-card>
              <div class="course-row">
                <span class="course-cover">{{ coverEmoji(c) }}</span>
                <div class="course-info">
                  <p class="course-name">{{ c.name }}</p>
                  <p class="course-desc">
                    {{ c.description || 'Sin descripción' }}
                  </p>
                  <p class="course-meta">{{ summary(c) }}</p>
                </div>
                <generic-badge tone="cyan">
                  {{ c.sections.length }} {{ c.sections.length === 1 ? 'unidad' : 'unidades' }}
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
    .course-desc {
      overflow: hidden;
      font-size: 0.875rem;
      color: var(--text-muted);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .course-meta {
      font-size: 0.875rem;
      color: var(--text-muted);
    }
  `,
})
export class MyCoursesPageComponent {
  private readonly store = inject(StoreService);

  // Snapshot on entering: the teacher writes to the same localStorage, so when
  // navigating here the component is created anew and sees what was last saved.
  protected readonly courses = signal<Subject[]>(this.store.listAll());

  protected summary(c: Subject): string {
    const modules = c.sections.reduce((n, u) => n + u.modules.length, 0);
    const chests = c.sections.reduce(
      (n, u) => n + u.modules.reduce((m, x) => m + x.attachments.length, 0),
      0,
    );
    return `${modules} ${modules === 1 ? 'torre' : 'torres'} · ${chests} ${chests === 1 ? 'cofre' : 'cofres'}`;
  }

  protected coverEmoji(c: Subject): string {
    return this.biomeEmoji(c.sections[0]?.biome);
  }

  protected biomeEmoji(biome: Biome | undefined): string {
    if (biome === 'desert') return '🏜️';
    if (biome === 'snow') return '❄️';
    if (biome === 'lava') return '🌋';
    return '🌿';
  }
}
