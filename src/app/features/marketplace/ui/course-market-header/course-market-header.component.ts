import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

/** A section of the course market, under `/marketplace/course/:courseId`. */
export interface CourseMarketSection {
  readonly path: '' | 'auctions' | 'goals' | 'inventory' | 'orders';
  readonly label: string;
}

export const COURSE_MARKET_SECTIONS: readonly CourseMarketSection[] = [
  { path: '', label: 'Vitrina' },
  { path: 'auctions', label: 'Subastas' },
  { path: 'goals', label: 'Metas colaborativas' },
  { path: 'inventory', label: 'Mi inventario' },
  { path: 'orders', label: 'Mis compras' },
];

/**
 * Header of the course market hub: which course the user is in, a way back to
 * the course picker, and the navigation between the market sections of that
 * course. Every section page renders it, so the course stays in sight.
 */
@Component({
  selector: 'app-course-market-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, GenericButton],
  template: `
    <header class="course-market-header">
      <div class="identity">
        <p class="kicker">Mercado del curso</p>
        <p class="course-name">{{ displayName() }}</p>
      </div>
      <generic-button variant="ghost" size="sm" routerLink="/marketplace">
        Cambiar curso
      </generic-button>

      <nav class="sections" aria-label="Secciones del mercado del curso">
        @for (section of visibleSections(); track section.path) {
          <a
            class="section-link"
            [routerLink]="links()[section.path]"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
          >
            {{ section.label }}
          </a>
        }
      </nav>
    </header>
  `,
  styles: `
    :host {
      display: block;
    }

    .course-market-header {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 0.75rem 1rem;
      padding: 1rem 1.25rem 0;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
    }

    .kicker {
      margin: 0;
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--accent-gold);
    }

    .course-name {
      margin: 0.15rem 0 0;
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--text-primary);
    }

    .sections {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      border-top: 1px solid var(--border-subtle);
    }

    .section-link {
      padding: 0.65rem 0.9rem;
      border-bottom: 2px solid transparent;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--text-muted);
      text-decoration: none;
    }

    .section-link:hover {
      color: var(--text-primary);
    }

    .section-link:focus-visible {
      outline: 2px solid var(--border-highlight);
      outline-offset: -2px;
    }

    .section-link.active {
      color: var(--text-primary);
      border-bottom-color: var(--accent-gold);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseMarketHeaderComponent {
  readonly courseId = input.required<string>();

  /** Display name of the course; `null` while unknown (loading or failed). */
  readonly courseName = input<string | null>(null);

  /** Whether to offer "Mi inventario"; only students have an own inventory. */
  readonly showInventory = input(true);

  readonly sections = COURSE_MARKET_SECTIONS;

  readonly visibleSections = computed(() =>
    this.sections.filter(
      section =>
        (section.path !== 'inventory' && section.path !== 'orders') || this.showInventory(),
    ),
  );

  readonly displayName = computed(() => {
    const name = this.courseName();
    return name !== null && name !== '' ? name : 'Curso';
  });

  /** Link of every section, rebuilt only when the course changes. */
  readonly links = computed(() => {
    const base = ['/marketplace/course', this.courseId()];
    return Object.fromEntries(
      this.sections.map(section => [section.path, section.path ? [...base, section.path] : base]),
    ) as Record<CourseMarketSection['path'], string[]>;
  });
}
